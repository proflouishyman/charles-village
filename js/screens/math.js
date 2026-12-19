// Minecart Math: the 0-20 number line and adding past ten by "breaking it apart" (14 + 2 = 10 + 6 = 16).
// One problem = the steps from mathlogic.js mathSteps, each one a single tap: swap (big number first), station (cart
// rolls to ten), split (break the teen apart), join (the ones get together, cart hops), fill (level 4), then land:
// Charles taps the answer on the rail. A wrong tap on the track wiggles that number and shows a hint (no sound, nothing
// red). The item is recorded once, when the right number is finally tapped: "correct" on the first try, else "assisted"
// (never a miss), exactly like Mirror Letters. Wrong taps on the earlier steps (swap/split) are guidance only and are
// not logged: the logged result and `chosen` describe the answer tapped on the track.
import { stageLayout } from "../layout.js";
import { rewardForGem } from "../rules.js";
import { GEMS_ROW } from "../constants.js";
import { earnRates, commitUntilSaved } from "../store.js";
import { trackerFor } from "../levels.js";
import { spriteElement } from "../sprites.js";
import { playJingle, playPop, playHop, playRoll, playStation, playSplit, playJoin, playSwap } from "../sounds.js";
import { h, inventoryRow, popReward } from "../ui.js";
import { makeProblem, makeTenLines, mathSteps, mathSentence, mathWords } from "../mathlogic.js";

const ROUNDS = 10;
const TRACK_MAX = 20; // the rail shows 0..20
const HOP_MS = 340; // one tie per hop; an animation beat, never a countdown
const ROLL_MS = 760; // one smooth roll (CSS transition in math.css is slightly shorter)

/**
 * `n` problems for `level`, avoiding repeats. Level 1 has only 9 distinct problems, so a round of 10 must repeat one:
 * after 30 tries for an unseen item the last draw is kept (a deliberate allowance, not an error). `rng` is injectable.
 */
export function pickMathProblems(level, n = ROUNDS, rng = Math.random) {
  const seen = new Set();
  const out = [];
  for (let i = 0; i < n; i++) {
    let p = makeProblem(level, rng);
    for (let tries = 0; seen.has(p.item) && tries < 30; tries++) p = makeProblem(level, rng);
    seen.add(p.item);
    out.push(p);
  }
  return out;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** The Dad "Say:" line for one step. `problem` supplies the answer for the landing step. */
export function sayFor(step, problem) {
  switch (step.kind) {
    case "swap": return `Say: Big number first: start at ${step.to[0]}.`;
    case "station": return `Say: 10 and ${step.ones} more. The station is the ten.`;
    case "split": return `Say: ${step.from} is a ten and ${step.ones} more.`;
    case "join": return `Say: The ones get together: ${step.ones} and ${step.add} make ${step.total}.`;
    case "break": return `Say: Break ${step.b} into ${step.need} and ${step.rest}. The ${step.need} fills ${step.a} up to 10. That is ${step.a} + ${step.need} + ${step.rest}.`;
    case "fill": return `Say: Fill the ten: ${step.start} needs ${step.need} to make 10, and ${step.rest} more are left.`;
    case "land": return `Say: 10 and ${step.answer - 10} more is ${step.answer}. Charles taps ${step.answer}.`;
    // Level 5 (greater or less)
    case "tens": return `Say: Count the tens: ${step.a} has ${step.tensA}, ${step.b} has ${step.tensB}. More tens is bigger.`;
    case "ones": return `Say: Same tens, so look at the ones: ${step.onesA} and ${step.onesB}.`;
    case "carts": return "Say: The bigger number rolls farther down the track.";
    case "sign": return `Say: The open mouth eats the bigger number. ${mathWords(problem)}.`;
    default: throw new Error(`sayFor: unknown step kind ${JSON.stringify(step.kind)} for ${problem.item}`);
  }
}

/** What Charles reads above the track at each step (all small caps via `kid`). */
const PROMPTS = {
  swap: "Big number first! Tap it.",
  station: "Tap the cart!",
  split: "Break it apart! Tap the big number.",
  join: "The ones get together! Tap them.",
  break: "Break the second number apart! Tap it.",
  fill: "Fill the ten! Tap the cart.",
  land: "Where does the cart land? Tap the number.",
  tens: "Look at the tens first! Tap the number with more tens.",
  ones: "Same tens! Look at the ones. Tap the number with more ones.",
  carts: "Tap the cart!",
  sign: "Which way does the mouth open? Tap the sign.",
};

/** Gentle hint shown in the prompt row after a wrong tap on a step (never an error). */
function hintFor(step) {
  if (step.kind === "land") return `Start at 10. Hop ${step.answer - 10} more.`;
  if (step.kind === "swap") return "The big number goes first!";
  if (step.kind === "break") return `Tap the ${step.b} to break it into ${step.need} and ${step.rest}.`;
  if (step.kind === "split") return "Tap the big number to break it apart.";
  if (step.kind === "tens") return `${step.a} has ${step.tensA} tens. ${step.b} has ${step.tensB} tens.`;
  if (step.kind === "ones") return `${step.a} has ${step.onesA} ones. ${step.b} has ${step.onesB} ones.`;
  if (step.kind === "sign") return `The open mouth eats the bigger number: ${Math.max(step.a, step.b)}.`;
  throw new Error(`hintFor: no wrong-tap hint for step ${step.kind}`);
}

/** Block group for a number written as one lump: 10 is a full ten, more than 10 a ten with extras, less loose ones. */
function lump(n) {
  return { kind: n > 10 ? "pile" : n === 10 ? "ten" : "ones", n, ghost: 0 };
}

export async function run(app) {
  const L = stageLayout(app.root, { title: "Minecart Math", dadHint: "Charles taps the cart, the blocks and the number line. A wrong tap is logged quietly — no judging needed.", reserveCue: false });
  L.disableButtons();
  const tracker = await trackerFor(app, "math");
  L.setLevel(...tracker.lines());
  const roundLevel = tracker.level; // fixed for the whole round: a mid-round level-up must not retag the rest of it
  const problems = pickMathProblems(roundLevel);
  let done = 0;
  let streak = 0; // independent-correct problems in a row: climbs the gem ladder; assisted resets it
  let quit = false;
  L.quitted.then(() => { quit = true; });

  // --- static DOM: prompt row, blocks, expression, rail track, tray -------------------------------------------
  const prompt = h("div", { class: "mm-prompt" });
  const blocksEl = h("div", { class: "mm-blocks" });
  const exprEl = h("div", { class: "mm-expr" });
  const tray = h("div", { class: "tray mm-tray" });
  const refreshTray = () => tray.replaceChildren(inventoryRow(app.store.progress.inventory, [...GEMS_ROW, "emerald"]));

  const cart = h("button", { class: "mm-cart", "aria-label": "minecart" }, spriteElement("minecart", 5));
  const stationFlag = h("div", { class: "mm-station-flag", kid: "Station" });
  const rail = h("div", { class: "mm-rail" });
  const lane = h("div", { class: "mm-lane" }, stationFlag, rail, cart);
  const numBtns = Array.from({ length: TRACK_MAX + 1 }, (_, n) =>
    h("button", { class: "mm-n", kid: String(n), "data-n": String(n), "aria-label": String(n) }));
  const cells = h("div", { class: "mm-cells" }, numBtns.map((b, n) =>
    h("div", { class: `mm-cell${n === 10 ? " station" : ""}` }, h("div", { class: "mm-tie" }), b)));
  const track = h("div", { class: "mm-track" }, lane, cells);
  const pct = (n) => `${((n + 0.5) / (TRACK_MAX + 1)) * 100}%`;
  stationFlag.style.left = pct(10);

  // Level 5: a 0..100 rail with a tick label every ten and two carts (one per number), each on its own lane.
  const cart5 = [0, 1].map(() => h("button", { class: "mm-cart mm-cart5", "aria-label": "minecart" }, h("span", { class: "mm-cart-n" }), spriteElement("minecart", 3)));
  const lanes5 = cart5.map((c) => h("div", { class: "mm-lane mm-lane5" }, h("div", { class: "mm-rail" }), c));
  const ticks5 = h("div", { class: "mm-ticks5" }, Array.from({ length: 11 }, (_, i) =>
    h("div", { class: "mm-tick5", style: `left:${i * 10}%` }, h("div", { class: "mm-tick5-mark" }), h("span", { kid: String(i * 10) }))));
  const track5 = h("div", { class: "mm-track mm-track5" }, h("div", { class: "mm-rails5" }, ...lanes5, ticks5));

  let cartAt = 0;
  /** Park the cart on tie `n` with no animation. */
  function parkCart(n) {
    cart.classList.remove("hop");
    cart.style.transition = "none";
    cart.style.left = pct(n);
    cartAt = n;
    void cart.offsetWidth; // flush so the next move animates from here
    cart.style.transition = "";
  }
  /** Roll the cart smoothly to tie `n` in one move. */
  async function rollCart(n) {
    cart.classList.remove("hop");
    playRoll(); // the smooth move (station, split, landing) gets its rumble-glide
    cart.style.left = pct(n);
    cartAt = n;
    await sleep(ROLL_MS);
  }
  /** Hop the cart to tie `n` one tie at a time (used when the move IS the counting: the ones, filling the ten). */
  async function hopCart(n) {
    const dir = n > cartAt ? 1 : -1;
    while (cartAt !== n) {
      if (quit) return;
      cartAt += dir;
      cart.classList.remove("hop");
      void cart.offsetWidth; // restart the hop animation for this tie
      cart.classList.add("hop"); // before moving, so the short hop transition applies to this move
      cart.style.left = pct(cartAt);
      playHop(cartAt); // one rising scale note per tie, in time with this hop
      await sleep(HOP_MS);
    }
    cart.classList.remove("hop");
  }

  // --- blocks and expression ---------------------------------------------------------------------------------
  let groups = [];
  /** Draw `groups` ([{kind: pile|ten|ones|frame, n, ghost}]); returns the group elements in order. */
  function drawBlocks(anim = "") {
    const nodes = groups.map((g) => h("div", { class: `mm-group mm-k-${g.kind}${anim ? ` ${anim}` : ""}`, role: "button", "aria-label": `${g.n} blocks` },
      [...Array.from({ length: g.n }, () => h("span", { class: "mm-block" })), ...Array.from({ length: g.ghost }, () => h("span", { class: "mm-block ghost" }))]));
    blocksEl.replaceChildren(...nodes);
    return nodes;
  }
  /** Draw "a + b" as two number buttons (armed ones are tappable); returns [aButton, bButton]. */
  function drawExpr(a, b, anim = "") {
    const mk = (n) => h("button", { class: `mm-ex-n${anim ? ` ${anim}` : ""}`, kid: String(n), "data-n": String(n) });
    const [ea, eb] = [mk(a), mk(b)];
    exprEl.className = "mm-expr";
    exprEl.replaceChildren(ea, h("span", { class: "mm-plus", kid: "+" }), eb);
    return [ea, eb];
  }

  /** Level 4: show one written make-a-ten line (e.g. "8 + 2 + 6") big in the expression box, popping in. */
  function drawLine(text, anim = "swapped") {
    exprEl.className = "mm-expr";
    exprEl.replaceChildren(h("span", { class: `mm-seg mm-line ${anim}`, kid: text }));
  }

  // --- tap helpers -------------------------------------------------------------------------------------------
  const wiggle = (el) => {
    el.classList.remove("wiggle");
    void el.offsetWidth;
    el.classList.add("wiggle");
    setTimeout(() => el.classList.remove("wiggle"), 500);
  };
  /**
   * Arm `options` ([{el, right, value}]) and wait for a right tap. A wrong tap wiggles that element, marks it tried and
   * calls onWrong(option). Resolves {first} (the value of the very first element tapped, right or wrong) or null if Dad
   * quit. Elements are disarmed again on resolve.
   */
  function waitTap(options, onWrong) {
    return new Promise((resolve) => {
      if (quit) { resolve(null); return; }
      let first = null;
      const offs = [];
      const finish = (v) => { offs.forEach((f) => f()); resolve(v); };
      for (const o of options) {
        o.el.classList.add("armed");
        const fn = () => {
          first ??= o.value;
          if (o.right) { finish({ first }); return; }
          o.el.classList.add("tried");
          wiggle(o.el);
          onWrong(o);
        };
        o.el.addEventListener("click", fn);
        offs.push(() => { o.el.removeEventListener("click", fn); o.el.classList.remove("armed"); });
      }
      L.quitted.then(() => finish(null));
    });
  }
  const clearTried = () => numBtns.forEach((b) => b.classList.remove("tried"));

  // --- level 5 (greater or less): base-ten rods, "a [?] b", two carts, then the sign ----------------------------
  /** One number as base-ten blocks: a compact vertical rod per ten (100 = ten rods) plus loose ones. */
  function numberBlocks(n) {
    const rods = Array.from({ length: Math.floor(n / 10) }, () => h("span", { class: "mm-rod" }));
    const ones = Array.from({ length: n % 10 }, () => h("span", { class: "mm-block mm-one" }));
    return h("div", { class: "mm-group mm-k-compare", role: "button", "aria-label": `${n} as blocks` },
      h("div", { class: "mm-rods" }, rods), h("div", { class: "mm-ones" }, ones));
  }

  /** Park both carts at 0 with no animation. */
  function parkCarts5() {
    for (const c of cart5) {
      c.style.transition = "none";
      c.style.left = "0%";
      void c.offsetWidth;
      c.style.transition = "";
    }
  }

  /** Play one level-5 problem; same contract as round(). Levels 1-4 never reach this. */
  async function round5(problem) {
    const steps = mathSteps(problem);
    const { a, b } = problem;
    refreshTray();
    L.setProgress(done, problems.length);
    cart5.forEach((c, i) => { c.querySelector(".mm-cart-n").textContent = String(i ? b : a); });
    parkCarts5();
    const blockEls = [numberBlocks(a), numberBlocks(b)];
    blocksEl.replaceChildren(...blockEls);
    // The expression: "a [?] b". The sign slot is empty until the sign step arms the two sign buttons inside it.
    const mk = (n) => h("button", { class: "mm-ex-n", kid: String(n), "data-n": String(n) });
    const [ea, eb] = [mk(a), mk(b)];
    const slot = h("span", { class: "mm-sign-slot", kid: "?" });
    exprEl.className = "mm-expr";
    exprEl.replaceChildren(ea, slot, eb);
    L.play.replaceChildren(prompt, blocksEl, exprEl, track5, tray);

    let missed = false; // any wrong tap on the sign makes the item "assisted"
    let firstSign = null; // the first sign tapped is what gets logged as `chosen`
    for (const step of steps) {
      if (quit) return "quit";
      prompt.replaceChildren(h("span", { kid: PROMPTS[step.kind] }));
      L.setHint(sayFor(step, problem));
      const onWrong = () => prompt.replaceChildren(h("span", { kid: hintFor(step) }));

      if (step.kind === "tens" || step.kind === "ones") {
        // Right = the number (or its blocks) that is bigger; the other one wiggles with a hint. Not logged.
        const bigIdx = step.bigger === a ? 0 : 1;
        const els = [ea, eb];
        const r = await waitTap([
          { el: els[bigIdx], right: true, value: step.bigger }, { el: blockEls[bigIdx], right: true, value: step.bigger },
          { el: els[1 - bigIdx], right: false, value: -1 }, { el: blockEls[1 - bigIdx], right: false, value: -1 },
        ], onWrong);
        if (!r) return "quit";
        playSplit();
        blockEls[bigIdx].classList.add("swapped"); // a little pop on the bigger number
      } else if (step.kind === "carts") {
        if (!(await waitTap(cart5.map((c) => ({ el: c, right: true, value: 0 })), onWrong))) return "quit";
        // Either cart rolls both to their numbers; the bigger one ends farther right.
        playRoll();
        cart5[0].style.left = `${a}%`;
        cart5[1].style.left = `${b}%`;
        await sleep(ROLL_MS);
      } else if (step.kind === "sign") {
        const btns = ["<", ">"].map((sg) => h("button", { class: "mm-sign", kid: sg, "data-sign": sg, "aria-label": sg === "<" ? "less than" : "greater than" }));
        slot.className = "mm-sign-slot open";
        slot.replaceChildren(...btns);
        const r = await waitTap(btns.map((el) => ({ el, right: el.dataset.sign === step.answer, value: el.dataset.sign })), (o) => {
          missed = true;
          onWrong(o);
        });
        if (!r) return "quit";
        firstSign = r.first;
        const result = missed ? "assisted" : "correct";
        streak = result === "correct" ? streak + 1 : 0;
        const gem = rewardForGem(result, streak); // never null: correct or assisted, never a miss
        const emeralds = earnRates().math_emerald;
        if (!Number.isInteger(emeralds)) throw new Error(`math: config earn.math_emerald must be an integer, got ${emeralds}`);
        await commitUntilSaved({ type: "math", item: problem.item, answer: problem.answer, chosen: firstSign, result, level: roundLevel }, (p) => {
          p.inventory[gem] += 1;
          p.inventory.emerald += emeralds;
        });
        if (quit) return "quit";
        refreshTray();
        playPop();
        tracker.record(result, roundLevel);
        L.setLevel(...tracker.lines());
        showSentence5(problem, gem);
        playJingle();
        L.setHint(`Say: Read it together: ${mathWords(problem)}.`);
        const next = h("button", { class: "btn big mm-next", kid: "Next" });
        prompt.replaceChildren(next);
        const nr = await new Promise((resolve) => {
          next.addEventListener("click", () => resolve("next"));
          L.quitted.then(() => resolve("quit"));
        });
        if (nr === "quit") return "quit";
        return result;
      } else {
        throw new Error(`math: unexpected level-5 step ${JSON.stringify(step.kind)} for ${problem.item}`);
      }
    }
    throw new Error(`math: problem ${problem.item} ended without a sign step`);
  }

  /** Level-5 ending: "a < b" big, the words line under it, and the reward popping out. */
  function showSentence5(problem, gem) {
    exprEl.className = "mm-expr sentence shine";
    exprEl.replaceChildren(h("span", { class: "mm-seg", kid: mathSentence(problem) }), h("div", { class: "mm-words", kid: mathWords(problem) }));
    popReward(exprEl, gem);
  }

  /** Play one problem; resolves "correct"/"assisted" after the sentence is shown and Next is tapped, or "quit". */
  async function round(problem) {
    if (roundLevel === 5) return round5(problem);
    const steps = mathSteps(problem);
    clearTried();
    refreshTray();
    L.setProgress(done, problems.length);
    exprEl.classList.remove("sentence");
    parkCart(roundLevel === 4 ? problem.a : 0);
    groups = roundLevel === 4
      ? [{ kind: "frame", n: problem.a, ghost: 10 - problem.a }, lump(problem.b)]
      : [lump(problem.a), lump(problem.b)];
    let blockEls = drawBlocks();
    let [ea, eb] = drawExpr(problem.a, problem.b);
    L.play.replaceChildren(prompt, blocksEl, exprEl, track, tray);

    for (const step of steps) {
      if (quit) return "quit";
      prompt.replaceChildren(h("span", { kid: PROMPTS[step.kind] }));
      L.setHint(sayFor(step, problem));
      const onWrong = () => prompt.replaceChildren(h("span", { kid: hintFor(step) }));

      if (step.kind === "swap") {
        const [small, big] = step.from; // written order: small number first
        const smallIdx = problem.a === small ? 0 : 1;
        const els = [ea, eb];
        const bigIdx = 1 - smallIdx;
        const r = await waitTap([
          { el: els[bigIdx], right: true, value: big }, { el: blockEls[bigIdx], right: true, value: big },
          { el: els[smallIdx], right: false, value: small }, { el: blockEls[smallIdx], right: false, value: small },
        ], onWrong);
        if (!r) return "quit";
        playSwap();
        groups = [groups[bigIdx], groups[smallIdx]];
        blockEls = drawBlocks("swapped");
        [ea, eb] = drawExpr(step.to[0], step.to[1], "swapped");
      } else if (step.kind === "station") {
        if (!(await waitTap([{ el: cart, right: true, value: step.ten }], onWrong))) return "quit";
        await rollCart(step.ten);
        playStation(); // the bell rings on arrival at 10
      } else if (step.kind === "split") {
        const bigEl = blockEls[0]; // the teen is always written first by now (level 3 swapped it in the step before)
        const r = await waitTap([
          { el: bigEl, right: true, value: step.from }, { el: ea, right: true, value: step.from },
          { el: blockEls[1], right: false, value: -1 },
        ], onWrong);
        if (!r) return "quit";
        playSplit();
        groups = [{ kind: "ten", n: step.ten, ghost: 0 }, { kind: "ones", n: step.ones, ghost: 0 }, groups[1]];
        blockEls = drawBlocks("split");
        rollCart(step.ten); // rolls while the blocks split; the next step waits for a tap anyway
      } else if (step.kind === "join") {
        const r = await waitTap([
          { el: blockEls[1], right: true, value: step.ones }, { el: blockEls[2], right: true, value: step.add },
        ], onWrong);
        if (!r) return "quit";
        playJoin();
        groups = [groups[0], { kind: "ones", n: step.total, ghost: 0 }];
        blockEls = drawBlocks("joined");
        await sleep(550); // let the join chord (~0.55 s) finish so the first hop notes are not muddied under it
        await hopCart(10 + step.ones); // the cart hops one tie for each one: first group, then the other
        await hopCart(10 + step.total);
      } else if (step.kind === "break") {
        // The second number splits into the part that fills the ten and the rest: "8 + 8" becomes "8 + 2 + 6".
        const lines = makeTenLines(step.a, step.b);
        const r = await waitTap([
          { el: eb, right: true, value: step.b }, { el: blockEls[1], right: true, value: step.b },
          { el: ea, right: false, value: step.a }, { el: blockEls[0], right: false, value: step.a },
        ], onWrong);
        if (!r) return "quit";
        playSplit();
        groups = [groups[0], { kind: "ones", n: step.need, ghost: 0 }, { kind: "ones", n: step.rest, ghost: 0 }];
        blockEls = drawBlocks("split");
        drawLine(lines[1]);
      } else if (step.kind === "fill") {
        if (!(await waitTap([{ el: cart, right: true, value: step.need }], onWrong))) return "quit";
        await hopCart(10);
        groups = [{ kind: "ten", n: 10, ghost: 0 }, { kind: "ones", n: step.rest, ghost: 0 }];
        blockEls = drawBlocks("joined");
        drawLine(makeTenLines(problem.a, problem.b)[2]); // "10 + 6": the first two numbers made the ten
      } else if (step.kind === "land") {
        const options = numBtns.map((b, n) => ({ el: b, right: n === step.answer, value: n }));
        let missed = false;
        const r = await waitTap(options, (o) => { missed = true; onWrong(o); });
        if (!r) return "quit";
        const result = missed ? "assisted" : "correct";
        streak = result === "correct" ? streak + 1 : 0;
        const gem = rewardForGem(result, streak); // never null: a math problem is correct or assisted, never a miss
        const emeralds = earnRates().math_emerald;
        if (!Number.isInteger(emeralds)) throw new Error(`math: config earn.math_emerald must be an integer, got ${emeralds}`);
        await commitUntilSaved({ type: "math", item: problem.item, answer: problem.answer, chosen: r.first, result, level: roundLevel }, (p) => {
          p.inventory[gem] += 1;
          p.inventory.emerald += emeralds;
        });
        if (quit) return "quit";
        refreshTray();
        playPop();
        tracker.record(result, roundLevel);
        L.setLevel(...tracker.lines());
        await rollCart(problem.answer);
        showSentence(problem, gem);
        playJingle();
        L.setHint(`Say: Read it together: ${mathSentence(problem)}.`);
        const next = h("button", { class: "btn big mm-next", kid: "Next" });
        prompt.replaceChildren(next);
        const nr = await new Promise((resolve) => {
          next.addEventListener("click", () => resolve("next"));
          L.quitted.then(() => resolve("quit"));
        });
        if (nr === "quit") return "quit";
        return result;
      }
    }
    throw new Error(`math: problem ${problem.item} ended without a land step`);
  }

  /** Replace the expression with the full written sentence in big small caps, with the reward popping out of it. */
  function showSentence(problem, gem) {
    const parts = mathSentence(problem).split(" = ");
    const kids = parts.flatMap((p, i) => [...(i ? [h("span", { class: "mm-eq", kid: "=" })] : []), h("span", { class: "mm-seg", kid: p })]);
    exprEl.className = "mm-expr sentence shine";
    exprEl.replaceChildren(...kids);
    popReward(exprEl, gem);
  }

  for (const problem of problems) {
    if ((await round(problem)) === "quit") return "quit";
    done += 1;
  }
  L.setProgress(problems.length, problems.length);
  return "done";
}

// Hidden Zeros: place value with arrow-card signs. Each sign shows one place's full value (100, 10, 8); the signs stand
// right-aligned in front of each other, biggest at the back, so the front sign covers the zeros behind it: 100, 10, 8
// reads 118. Tapping the stack "peeks behind" (fans the signs apart) and shows the zeros are still there.
// Rounds alternate "build" (odd problems: tap the signs biggest first) and "read" (even: pick the number the closed
// stack makes). Wrong taps wiggle with a hint (no sound, nothing red). The item is recorded once, when it is finally
// right: "correct" on the first try, else "assisted" (never a miss), like Minecart Math. Peek is never logged.
// In build mode `chosen` is the value of the first wrong sign tapped (item when none); in read mode the first number tapped.
import { stageLayout } from "../layout.js";
import { rewardForGem } from "../rules.js";
import { GEMS_ROW } from "../constants.js";
import { earnRates, commitUntilSaved } from "../store.js";
import { trackerFor } from "../levels.js";
import { playJingle, playPop, playClunk, playFanOut, playFanIn } from "../sounds.js";
import { h, inventoryRow, popReward } from "../ui.js";
import { makeNumber, cardsFor, expanded, trayCards, readChoices, parsePlaceItem } from "../placelogic.js";

const ROUNDS = 10;
const ROW_H = 88; // one fanned row: sign height 80 + 8 gap (matches place.css)
const SLIDE_MS = 520; // sign slide-in animation length (an animation beat, never a countdown)

/** Which place a sign value belongs to: drives the sign colour (hundreds purple, tens blue, ones orange). */
function placeOf(v) {
  if (!Number.isInteger(v) || v < 1 || v > 900) throw new Error(`place: sign value must be an integer 1..900, got ${v}`);
  return v >= 100 ? "h" : v >= 10 ? "t" : "o";
}

/** "a hundred, a ten and 8 more" style words for n (Dad's Say line). Zero places are simply left out. */
export function wordsFor(n) {
  parsePlaceItem(n);
  const [hu, te, on] = [Math.floor(n / 100), Math.floor(n / 10) % 10, n % 10];
  const parts = [];
  if (hu) parts.push(hu === 1 ? "a hundred" : `${hu} hundreds`);
  if (te) parts.push(te === 1 ? "a ten" : `${te} tens`);
  if (on) parts.push(`${on} more`);
  return parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}` : parts[0];
}

/** Dad's Say lines for finished number n at `level`: the words, plus the hiding-zeros or holds-the-spot remark. */
export function sayAfter(n, level) {
  const cards = cardsFor(n);
  const lines = [`${n} is ${wordsFor(n)}.`];
  const [te, on] = [Math.floor(n / 10) % 10, n % 10];
  if (level === 4) {
    if (!te && !on) lines.push("There are no tens and no ones, so the zeros hold the spots.");
    else if (!te) lines.push("There are no tens, so the zero holds the spot.");
    else if (!on) lines.push("There are no ones, so the zero holds the spot.");
  } else if (cards.length > 1) {
    lines.push(`The zeros are hiding behind the ${cards[cards.length - 1]}.`);
  }
  return `Say: ${lines.join(" ")}`;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const wiggle = (el) => {
  el.classList.remove("wiggle");
  void el.offsetWidth;
  el.classList.add("wiggle");
  setTimeout(() => el.classList.remove("wiggle"), 500);
};

/** One sign board: big digits in fixed-width cells so signs line up column for column when right-aligned. */
function signEl(v, tag = "div", extra = {}) {
  const s = String(v);
  const el = h(tag, { class: `pl-sign pl-${placeOf(v)}`, "aria-label": s, "data-v": s, ...extra },
    ...[...s].map((d) => h("span", { class: "pl-d", kid: d })));
  el.style.setProperty("--n", String(s.length));
  return el;
}

/** The amounts under the signs for value v: 60px slab per hundred, a blue row of 10 per ten, loose orange ones. */
function amountsEl(v) {
  const [hu, te, on] = [Math.floor(v / 100), Math.floor(v / 10) % 10, v % 10];
  return h("div", { class: "pl-amounts" },
    h("div", { class: "pl-am pl-am-h" }, Array.from({ length: hu }, () => h("span", { class: "pl-slab" }))),
    h("div", { class: "pl-am pl-am-t" }, Array.from({ length: te }, () => h("span", { class: "pl-rowten" }, ...Array.from({ length: 10 }, () => h("span", { class: "pl-b pl-b-t" }))))),
    h("div", { class: "pl-am pl-am-o" }, Array.from({ length: on }, () => h("span", { class: "pl-b pl-b-o" }))));
}

export async function run(app) {
  const L = stageLayout(app.root, { title: "Hidden Zeros", dadHint: "Charles stacks or reads number signs. The zeros hide behind the front signs; tapping the stack peeks behind. A wrong tap is logged quietly — no judging needed.", reserveCue: false });
  L.disableButtons();
  const tracker = await trackerFor(app, "place");
  L.setLevel(...tracker.lines());
  const roundLevel = tracker.level; // fixed for the whole round: a mid-round level-up must not retag the rest of it
  let done = 0;
  let streak = 0; // independent-correct numbers in a row: climbs the gem ladder; assisted resets it
  let quit = false;
  L.quitted.then(() => { quit = true; });

  const prompt = h("div", { class: "pl-prompt" });
  const hintEl = h("div", { class: "pl-hint" });
  const stack = h("button", { class: "pl-stack", "aria-label": "the signs: tap to peek behind" });
  const amountsHost = h("div", { class: "pl-amounts-host" });
  const actHost = h("div", { class: "pl-act" });
  const board = h("div", { class: "pl-board" }, stack, h("div", { class: "pl-right" }, amountsHost, actHost));
  const exprEl = h("div", { class: "pl-expr" });
  const tray = h("div", { class: "tray pl-tray" });
  const refreshTray = () => tray.replaceChildren(inventoryRow(app.store.progress.inventory, [...GEMS_ROW, "emerald"]));

  // --- the stack: signs placed back to front, closed (all overlapping) or fanned (one per row) ---------------
  const LIFT = 5; // px each sign further back is raised in the closed stack; kept small (<= 10px for the hundreds) so no zero peeks out above the front sign (digit tops sit ~13px below the sign top)
  let signs = []; // elements currently on the stack, back to front
  let rows = 1; // rows the fanned stack needs (cards in this number)
  let fanned = false;
  let peekable = false;
  let peekText = ""; // the expanded sum shown while fanned
  /** Position each sign: closed = all on the middle row, fanned = sign i on row i. z-index grows toward the front. */
  function layoutStack() {
    stack.style.height = `${rows * ROW_H}px`;
    const mid = ((rows - 1) * ROW_H) / 2;
    signs.forEach((s, i) => {
      s.style.zIndex = String(i + 1);
      // Closed: each sign further back sits LIFT px higher, so its top edge peeks out above the sign in front. That
      // makes "standing behind" visible while the front sign still covers the zeros (the digits stay on one line).
      s.style.top = `${fanned ? i * ROW_H : mid - LIFT * (signs.length - 1 - i)}px`;
      s.classList.toggle("pl-front", !fanned && i > 0);
    });
  }
  /** Add sign `v` at the front of the stack with a slide-in. */
  function pushSign(v) {
    const s = signEl(v);
    s.classList.add("enter");
    stack.append(s);
    signs.push(s);
    layoutStack();
    setTimeout(() => s.classList.remove("enter"), SLIDE_MS);
    return s;
  }
  stack.addEventListener("click", () => {
    if (!peekable || quit) return;
    fanned = !fanned;
    stack.classList.remove("invite");
    stack.classList.toggle("fanned", fanned);
    layoutStack();
    (fanned ? playFanOut : playFanIn)();
    if (exprEl.classList.contains("sentence")) return; // the finished sentence already shows the sum; leave it
    if (fanned) exprEl.replaceChildren(h("span", { class: "pl-seg", kid: peekText }));
    else exprEl.replaceChildren();
    exprEl.classList.toggle("peek", fanned);
  });

  /** Wait for a tap on one of `els` ([{el, value}]); resolves the tapped option, or null if Dad quit. */
  function waitTap(opts) {
    return new Promise((resolve) => {
      if (quit) { resolve(null); return; }
      const offs = [];
      const finish = (v) => { offs.forEach((f) => f()); resolve(v); };
      for (const o of opts) {
        o.el.classList.add("armed");
        const fn = () => finish(o);
        o.el.addEventListener("click", fn);
        offs.push(() => { o.el.removeEventListener("click", fn); o.el.classList.remove("armed"); });
      }
      L.quitted.then(() => finish(null));
    });
  }

  /** Hint under the prompt (small caps); "" clears it. */
  const setHint = (text) => hintEl.replaceChildren(text ? h("span", { kid: text }) : "");

  /** Play one number; resolves "correct"/"assisted" after the sentence is shown and Next is tapped, or "quit". */
  async function round(num, mode) {
    const item = parsePlaceItem(num.n);
    const cards = cardsFor(item);
    let missed = false;
    let chosen = item;
    refreshTray();
    L.setProgress(done, ROUNDS);
    signs = [];
    stack.replaceChildren();
    fanned = false;
    peekable = false;
    stack.classList.remove("fanned", "invite");
    rows = cards.length;
    stack.style.setProperty("--cols", String(String(item).length));
    exprEl.className = "pl-expr";
    exprEl.replaceChildren();
    peekText = expanded(item);
    setHint("");
    amountsHost.replaceChildren();
    actHost.replaceChildren();
    L.play.replaceChildren(prompt, hintEl, board, exprEl, tray);
    layoutStack();

    if (mode === "build") {
      prompt.replaceChildren(h("span", { kid: `Build ${item}!` }));
      L.setHint(`Say: Build ${item}. Biggest sign first: it stands at the back.`);
      const traySigns = trayCards(item).map((v) => ({ v, el: signEl(v, "button"), used: false }));
      actHost.replaceChildren(h("div", { class: "pl-trayrow" }, traySigns.map((t) => t.el)));
      let placedSum = 0;
      for (let i = 0; i < cards.length; i++) {
        const want = cards[i];
        for (;;) {
          const r = await waitTap(traySigns.filter((t) => !t.used).map((t) => ({ el: t.el, value: t.v, t })));
          if (!r) return "quit";
          if (r.value === want) {
            r.t.used = true;
            r.t.el.classList.add("used");
            pushSign(want);
            playClunk();
            placedSum += want;
            amountsHost.replaceChildren(amountsEl(placedSum));
            setHint("");
            break;
          }
          if (!missed) chosen = r.value; // the first wrong sign tapped
          missed = true;
          wiggle(r.el);
          if (cards.includes(r.value)) setHint(i === 0 ? `Biggest first: the ${want} stands at the back.` : `Biggest first: find the ${want} next.`);
          else setHint(r.value < want ? `${r.value} is just ${r.value}. Find the ${want}!` : `${r.value} is too big here. Find the ${want}!`);
        }
      }
      peekable = true;
      stack.classList.add("armed");
      prompt.replaceChildren(h("span", { kid: `${item}!` }));
    } else {
      prompt.replaceChildren(h("span", { kid: "What number do the signs make?" }));
      L.setHint("Say: Which number do the signs make? The zeros are hiding. Tap the stack to peek behind.");
      cards.forEach((v) => pushSign(v));
      amountsHost.replaceChildren(amountsEl(item));
      peekable = true;
      stack.classList.add("armed");
      const choices = readChoices(item).map((v) => ({ v, el: h("button", { class: "pl-choice", kid: String(v), "data-v": String(v), "aria-label": String(v) }) }));
      actHost.replaceChildren(h("div", { class: "pl-choicerow" }, choices.map((c) => c.el)));
      let first = null;
      for (;;) {
        const r = await waitTap(choices.filter((c) => !c.dead).map((c) => ({ el: c.el, value: c.v, c })));
        if (!r) return "quit";
        first ??= r.value;
        if (r.value === item) break;
        missed = true;
        r.c.dead = true;
        r.el.classList.add("tried");
        wiggle(r.el);
        setHint("Peek behind the signs!");
        if (!fanned) stack.classList.add("invite");
      }
      chosen = first;
    }

    // --- success: record, reward, sentence, Next ------------------------------------------------------------
    setHint("");
    stack.classList.remove("invite");
    const result = missed ? "assisted" : "correct";
    streak = result === "correct" ? streak + 1 : 0;
    const gem = rewardForGem(result, streak); // never null: a number is correct or assisted, never a miss
    const emeralds = earnRates().place_emerald;
    if (!Number.isInteger(emeralds)) throw new Error(`place: config earn.place_emerald must be an integer, got ${emeralds}`);
    await commitUntilSaved({ type: "place", item, mode, chosen, result, level: roundLevel }, (p) => {
      p.inventory[gem] += 1;
      p.inventory.emerald += emeralds;
    });
    if (quit) return "quit";
    refreshTray();
    playPop();
    tracker.record(result, roundLevel);
    L.setLevel(...tracker.lines());
    amountsHost.replaceChildren(amountsEl(item));
    if (mode === "read") prompt.replaceChildren(h("span", { kid: `${item}!` }));
    showSentence(item, gem);
    playJingle();
    L.setHint(sayAfter(item, roundLevel));
    const next = h("button", { class: "btn big pl-next", kid: "Next" });
    actHost.replaceChildren(next);
    const nr = await new Promise((resolve) => {
      next.addEventListener("click", () => resolve("next"));
      L.quitted.then(() => resolve("quit"));
    });
    if (nr === "quit") return "quit";
    return result;
  }

  /** Show "100 + 10 + 8 = 118" in big small caps with the reward popping out of it. A peek sum gives way to it. */
  function showSentence(item, gem) {
    exprEl.className = "pl-expr sentence shine";
    // One sign (600): "600 = 600" says nothing, so show the number alone.
    exprEl.replaceChildren(h("span", { class: "pl-seg", kid: cardsFor(item).length > 1 ? `${expanded(item)} = ${item}` : String(item) }));
    popReward(exprEl, gem);
  }

  const seen = new Set();
  for (let i = 1; i <= ROUNDS; i++) {
    let num = makeNumber(roundLevel);
    for (let tries = 0; seen.has(num.n) && tries < 30; tries++) num = makeNumber(roundLevel); // avoid repeats within a round
    seen.add(num.n);
    if ((await round(num, i % 2 === 1 ? "build" : "read")) === "quit") return "quit";
    done += 1;
    await sleep(0);
  }
  L.setProgress(ROUNDS, ROUNDS);
  return "done";
}

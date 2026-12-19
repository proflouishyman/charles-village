// Magic E: short vs long vowels (Fundations Unit 11, vowel-consonant-e). Dad says one word of a pair (CAP or CAPE);
// Charles taps the right word (levels 1-4), then the magic E moves: tap E and it lands on the end, the vowel turns from its
// short colour (orange, breve) to its long colour (blue, macron); if Dad said the long word the E pops off instead.
// Level 5 ("build"): no picking. Charles sees only one word and, from what Dad says, adds or takes off the e himself.
// A wrong tap wiggles with a gentle hint (no sound, nothing red). The item is recorded once, when the e has moved:
// "correct" on the first try, else "assisted" (never a miss), like Minecart Math. `chosen` = the first word tapped (pick)
// or the word the first add/take-off attempt produced (build): always the item or its partner word (checkChoice).
// Letters are kept UPPERCASE and drawn through lettercase.js render() in the case showing (Dad's switch flips them live).
import { stageLayout } from "../layout.js";
import { rewardForGem } from "../rules.js";
import { GEMS_ROW } from "../constants.js";
import { earnRates, commitUntilSaved } from "../store.js";
import { trackerFor } from "../levels.js";
import { playJingle, playPop, playMagicE, playPopE } from "../sounds.js";
import { h, setKid, inventoryRow, popReward } from "../ui.js";
import { createCaseState, render } from "../lettercase.js";
import { validateMagicE, pickItems, vowelIndex, sayLine, afterLine, MAGICE_ROUNDS, checkChoice } from "../magicelogic.js";
import { resolveSprite } from "../villagelogic.js";
import { spriteElement } from "../sprites.js";

const FILE = "data/magic_e.json";

async function loadPairs() {
  let res;
  try { res = await fetch(FILE, { cache: "no-store" }); } catch (e) { throw new Error(`${FILE}: could not fetch (${e.message})`); }
  if (!res.ok) throw new Error(`${FILE}: HTTP ${res.status}`);
  let obj;
  try { obj = await res.json(); } catch (e) { throw new Error(`${FILE}: not valid JSON (${e.message})`); }
  return validateMagicE(obj);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const wiggle = (el) => {
  el.classList.remove("wiggle");
  void el.offsetWidth;
  el.classList.add("wiggle");
  setTimeout(() => el.classList.remove("wiggle"), 500);
};

export async function run(app, opts = {}) {
  const pairs = await loadPairs();
  const cs = createCaseState(app, "magice", { override: opts.case, locked: opts.lockCase });
  const tracker = await trackerFor(app, "magice");
  const roundLevel = tracker.level; // fixed for the whole round: a mid-round level-up must not retag the rest of it
  const L = stageLayout(app.root, { caseState: cs, title: "Magic E", dadHint: "Say the word. Charles taps it, then moves the magic E and watches the vowel change. A wrong tap is logged quietly — no judging needed." });
  L.disableButtons();
  L.setLevel(...tracker.lines());
  // The lowercase confusable gate is decided by the STARTING case only (as in Crafting); a later flip never re-gates.
  const { items, short } = pickItems(pairs, roundLevel, MAGICE_ROUNDS, { caseName: cs.current(), active: app.store.progress.active_letters });
  const fewNote = short ? "(Few words fit the letters learned so far, so some vowels repeat.) " : "";
  let done = 0;
  let streak = 0; // independent-correct items in a row: climbs the gem ladder; assisted resets it
  let quit = false;
  L.quitted.then(() => { quit = true; });

  const prompt = h("div", { class: "me-prompt" });
  const hintEl = h("div", { class: "me-hint" });
  const board = h("div", { class: "me-board" });
  const exprEl = h("div", { class: "me-expr" });
  const actHost = h("div", { class: "me-act" });
  const tray = h("div", { class: "tray me-tray" });
  const refreshTray = () => tray.replaceChildren(inventoryRow(app.store.progress.inventory, [...GEMS_ROW, "emerald"]));
  const setPrompt = (t) => setKid(prompt, t);
  const setHint = (t) => (t ? setKid(hintEl, t) : hintEl.replaceChildren());

  // --- words drawn through the case layer; every painted word is re-rendered when Dad flips the case ----------------
  let painters = [];
  cs.onChange(() => painters.forEach((p) => p()));
  /**
   * A word as one span of letter cells. `view()` -> {word, vowelAt, mark} is read at paint time: `mark` "short"/"long" colours
   * and marks the vowel (breve / macron), null leaves the word plain (the two choice cards before the answer is known).
   */
  function wordEl(view, extra = "") {
    const el = h("span", { class: `me-word reading ${extra}` });
    const paint = () => {
      const { word, vowelAt, mark } = view();
      el.className = `me-word reading ${cs.current()} ${extra}`;
      el.innerHTML = [...word].map((ch, i) => {
        const cls = i === vowelAt && mark ? `me-l me-v me-${mark}` : i === word.length - 1 && ch === "E" && mark === "long" ? "me-l me-e" : "me-l";
        return `<span class="${cls}">${render(ch, cs)}</span>`;
      }).join("");
    };
    paint();
    painters.push(paint);
    return el;
  }
  const waitTap = (opts2) => new Promise((resolve) => {
    if (quit) { resolve(null); return; }
    const offs = [];
    const finish = (v) => { offs.forEach((f) => f()); resolve(v); };
    for (const o of opts2) {
      o.el.classList.add("armed");
      const fn = () => finish(o);
      o.el.addEventListener("click", fn);
      offs.push(() => { o.el.removeEventListener("click", fn); o.el.classList.remove("armed"); });
    }
    L.quitted.then(() => finish(null));
  });

  /** One item. Returns "ok" or "quit". */
  async function round(it) {
    const { pair, kind, mode } = it;
    const item = it.word;
    const vowelAt = vowelIndex(pair.short);
    let missed = false;
    let chosen = item;
    painters = [];
    refreshTray();
    L.setProgress(done, MAGICE_ROUNDS);
    exprEl.className = "me-expr";
    exprEl.replaceChildren();
    actHost.replaceChildren();
    board.replaceChildren();
    setHint("");
    L.play.replaceChildren(prompt, hintEl, board, exprEl, actHost, tray);

    // `cur` is the word now on the stage: "short" or "long".
    let curKind = kind;
    if (mode === "pick") {
      setPrompt("Which word did Dad say?");
      L.setHint(`${fewNote}${sayLine(pair, kind)}`);
      // Which side the long word sits on varies per item, so the answer is not always left or right.
      const cards = ((done + pair.short.length) % 2 === 1 ? ["long", "short"] : ["short", "long"]).map((k) => ({
        k, el: h("button", { class: "me-card", "data-word": pair[k], "aria-label": pair[k] },
          pair[`${k}_sprite`] === null ? null : spriteElement(resolveSprite(pair[`${k}_sprite`]), 8)),
      }));
      // Both cards stay plain until the answer is known: the marks would give the word away.
      cards.forEach((c) => c.el.append(wordEl(() => ({ word: pair[c.k], vowelAt, mark: null }))));
      board.replaceChildren(h("div", { class: "me-cards" }, cards.map((c) => c.el)));
      let first = null;
      for (;;) {
        const r = await waitTap(cards.filter((c) => !c.dead).map((c) => ({ el: c.el, c })));
        if (!r) return "quit";
        first ??= pair[r.c.k];
        if (r.c.k === kind) break;
        missed = true;
        r.c.dead = true;
        r.c.el.classList.add("tried");
        wiggle(r.c.el);
        setHint("Listen to the vowel. Does it say its name?");
      }
      chosen = first;
      setHint("");
    } else {
      // Level 5: the word on the stage is the partner of the word Dad says; Charles chooses add or take off.
      curKind = kind === "short" ? "long" : "short";
      setPrompt("Make the word Dad says!");
      L.setHint(`${fewNote}${sayLine(pair, kind, true)}`);
    }

    // --- the magic E step ----------------------------------------------------------------------------------------
    const view = { word: pair[curKind], mark: curKind };
    const stageWord = wordEl(() => ({ word: view.word, vowelAt, mark: view.mark }), "me-big");
    const tagEl = h("div", { class: "me-tag" });
    const tag = () => setKid(tagEl, `${view.mark} ${pair.vowel}`);
    tag();
    const plus = h("button", { class: "btn me-eblock", "aria-label": "add the magic E", "data-act": "add" });
    plus.append(h("span", { class: "me-sign", text: "+" }), h("span", { class: "me-eletter" }));
    const minus = h("button", { class: "btn me-eblock", "aria-label": "take the magic E off", "data-act": "remove" });
    minus.append(h("span", { class: "me-sign", text: "−" }), h("span", { class: "me-eletter" }));
    const paintE = () => [plus, minus].forEach((b) => { b.querySelector(".me-eletter").innerHTML = `<span class="me-l me-e">${render("E", cs)}</span>`; });
    paintE();
    painters.push(paintE);
    const controls = h("div", { class: "me-controls" });
    if (mode === "pick") {
      setPrompt(curKind === "short" ? "Tap the magic E!" : "Tap the E to take it off!");
      controls.append(curKind === "short" ? plus : minus);
    } else controls.append(plus, minus);
    board.replaceChildren(h("div", { class: "me-stage" }, h("div", { class: "me-line" }, stageWord), tagEl, controls));
    stageWord.parentElement.classList.add("me-glow");

    // The action that turns the word on the stage into `item` (pick: whichever way the step runs; build: the one that reaches Dad's word).
    const needed = mode === "pick" ? (curKind === "short" ? "add" : "remove") : (kind === "long" ? "add" : "remove");
    let act;
    for (;;) {
      const r = await waitTap([...controls.children].map((b) => ({ el: b, act: b.dataset.act, b })));
      if (!r) return "quit";
      act = r.act;
      const ok = act === needed;
      // Build mode only: the first attempt tells which word Charles was making (the partner when he chose the wrong way).
      if (mode === "build" && !missed && !ok) chosen = pair[curKind];
      if (ok) break;
      missed = true;
      wiggle(r.b);
      setHint(act === "add" ? "Is there already a magic E on the word?" : "There is no magic E to take off. Listen to Dad's word!");
    }
    setHint("");
    const becomes = needed === "add" ? "long" : "short";
    // The vowel changes colour and mark; the E slides on (or pops off).
    view.word = pair[becomes];
    view.mark = becomes;
    stageWord.parentElement.classList.remove("me-glow");
    painters.forEach((p) => p());
    stageWord.classList.add(needed === "add" ? "me-added" : "me-removed");
    stageWord.classList.add("me-magic");
    (needed === "add" ? playMagicE : playPopE)();
    controls.replaceChildren();
    tag();

    // --- success: record, reward, sentence, Next -------------------------------------------------------------------
    const result = missed ? "assisted" : "correct";
    checkChoice(item, chosen, result);
    streak = result === "correct" ? streak + 1 : 0;
    const gem = rewardForGem(result, streak); // never null: an item is correct or assisted, never a miss
    const emeralds = earnRates().magice_emerald;
    if (!Number.isInteger(emeralds)) throw new Error(`magice: config earn.magice_emerald must be an integer, got ${emeralds}`);
    await commitUntilSaved({ type: "magice", track: cs.track(), item, mode, chosen, result, level: roundLevel }, (p) => {
      p.inventory[gem] += 1;
      p.inventory.emerald += emeralds;
    });
    if (quit) return "quit";
    refreshTray();
    playPop();
    tracker.record(result, roundLevel);
    L.setLevel(...tracker.lines());
    setPrompt(needed === "add" ? `Magic E! The ${pair.vowel} says its name.` : `No E. The ${pair.vowel} is short again.`);
    const sentence = () => {
      const w = (word) => `<span class="me-word reading ${cs.current()}">${[...word].map((ch) => `<span class="me-l">${render(ch, cs)}</span>`).join("")}</span>`;
      const [from, to] = needed === "add" ? [pair.short, pair.long] : [pair.long, pair.short];
      exprEl.innerHTML = `${w(from)}<span class="me-op">${needed === "add" ? "+" : "−"}</span>${w("E")}<span class="me-op">=</span>${w(to)}`;
    };
    sentence();
    painters.push(sentence);
    exprEl.className = "me-expr sentence shine";
    popReward(exprEl, gem);
    playJingle();
    L.setHint(afterLine(pair, needed === "add" ? "long" : "short"));
    const next = h("button", { class: "btn big me-next", kid: "Next" });
    actHost.replaceChildren(next);
    const nr = await new Promise((resolve) => {
      next.addEventListener("click", () => resolve("next"));
      L.quitted.then(() => resolve("quit"));
    });
    return nr === "quit" ? "quit" : "ok";
  }

  for (const it of items) {
    if ((await round(it)) === "quit") return "quit";
    done += 1;
    await sleep(0);
  }
  L.setProgress(MAGICE_ROUNDS, MAGICE_ROUNDS);
  return "done";
}

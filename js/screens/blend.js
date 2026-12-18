// Blend Builder: consonant blends (Fundations Unit 8). A picture (or, for a word-only item, just Dad's voice) and the word with
// its blend missing: "_ _ OG". Charles picks the right blend block from three; it snaps into the blank and the whole word shows.
// Exactly one choice makes the word (blends.json is validated for that). A wrong block wiggles and dims with a gentle hint
// (no sound, nothing red). The item is recorded once, when the right block is finally tapped: "correct" on the first try, else
// "assisted" (never a miss); `chosen` = the first block tapped. Letters are kept in capitals and drawn through lettercase.js
// render() in the case showing (Dad's switch flips them live).
import { stageLayout } from "../layout.js";
import { rewardForGem } from "../rules.js";
import { GEMS_ROW } from "../constants.js";
import { earnRates, commitUntilSaved } from "../store.js";
import { trackerFor } from "../levels.js";
import { playJingle, playPop, playSnap } from "../sounds.js";
import { h, setKid, inventoryRow, popReward } from "../ui.js";
import { createCaseState, render } from "../lettercase.js";
import { validateBlends, pickItems, restOf, sayLine, afterLine, checkChoice, BLEND_ROUNDS } from "../blendlogic.js";
import { resolveSprite } from "../villagelogic.js";
import { spriteElement } from "../sprites.js";

const FILE = "data/blends.json";

async function loadItems() {
  let res;
  try { res = await fetch(FILE, { cache: "no-store" }); } catch (e) { throw new Error(`${FILE}: could not fetch (${e.message})`); }
  if (!res.ok) throw new Error(`${FILE}: HTTP ${res.status}`);
  let obj;
  try { obj = await res.json(); } catch (e) { throw new Error(`${FILE}: not valid JSON (${e.message})`); }
  return validateBlends(obj);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const wiggle = (el) => {
  el.classList.remove("wiggle");
  void el.offsetWidth;
  el.classList.add("wiggle");
  setTimeout(() => el.classList.remove("wiggle"), 500);
};

export async function run(app, opts = {}) {
  const items = await loadItems();
  const cs = createCaseState(app, "blend", { override: opts.case, locked: opts.lockCase });
  const tracker = await trackerFor(app, "blend");
  const roundLevel = tracker.level; // fixed for the whole round: a mid-round level-up must not retag the rest of it
  const L = stageLayout(app.root, { caseState: cs, title: "Blend Builder", dadHint: "Say the word. Charles picks the blend that is missing. A wrong tap is logged quietly — no judging needed." });
  L.disableButtons();
  L.setLevel(...tracker.lines());
  // The lowercase confusable gate is decided by the STARTING case only (as in Crafting); a later flip never re-gates.
  const { items: round, short } = pickItems(items, roundLevel, BLEND_ROUNDS, { caseName: cs.current(), active: app.store.progress.active_letters });
  const fewNote = short ? "(Few items fit the letters learned so far, so some repeat.) " : "";
  let done = 0;
  let streak = 0; // independent-correct items in a row: climbs the gem ladder; assisted resets it
  let quit = false;
  L.quitted.then(() => { quit = true; });

  const prompt = h("div", { class: "bb-prompt" });
  const hintEl = h("div", { class: "bb-hint" });
  const board = h("div", { class: "bb-board" });
  const choiceRow = h("div", { class: "bb-choices" });
  const exprEl = h("div", { class: "bb-expr" });
  const actHost = h("div", { class: "bb-act" });
  const tray = h("div", { class: "tray bb-tray" });
  const refreshTray = () => tray.replaceChildren(inventoryRow(app.store.progress.inventory, [...GEMS_ROW, "emerald"]));
  const setPrompt = (t) => setKid(prompt, t);
  const setHint = (t) => (t ? setKid(hintEl, t) : hintEl.replaceChildren());

  let painters = [];
  cs.onChange(() => painters.forEach((p) => p()));
  /** A run of letter cells: `text()` is read at paint time (blanks are "_" cells), drawn through the case layer. */
  function lettersEl(text, cls = "") {
    const el = h("span", { class: `bb-word reading ${cls}` });
    const paint = () => {
      el.className = `bb-word reading ${cs.current()} ${cls}`;
      el.innerHTML = [...text()].map((ch) => (ch === "_" ? '<span class="bb-l bb-blank"></span>' : `<span class="bb-l">${render(ch, cs)}</span>`)).join("");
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
  async function itemRound(it) {
    const b = it.blend.toUpperCase();
    const rest = restOf(it);
    const blanks = "_".repeat(b.length);
    let filled = false;
    let missed = false;
    let first = null;
    painters = [];
    refreshTray();
    L.setProgress(done, BLEND_ROUNDS);
    exprEl.className = "bb-expr";
    exprEl.replaceChildren();
    actHost.replaceChildren();
    setHint("");
    setPrompt("Which blend is missing?");
    L.setHint(`${fewNote}${sayLine(it)}`);
    const card = it.sprite === null ? null : h("div", { class: "card bb-pic" }, spriteElement(resolveSprite(it.sprite), 7));
    // The word: blanks (one per blend letter) on the blend's side, the rest of the word beside them.
    const wordEl = lettersEl(() => (filled ? it.word : it.where === "start" ? blanks + rest : rest + blanks), "bb-big");
    board.replaceChildren(...(card ? [card] : []), h("div", { class: "bb-line" }, wordEl));
    const blocks = it.shownChoices.map((c) => {
      const el = h("button", { class: "btn bb-block", "data-blend": c, "aria-label": c });
      const paint = () => { el.innerHTML = `<span class="bb-bl ${cs.current()}">${[...c.toUpperCase()].map((ch) => `<span class="bb-l">${render(ch, cs)}</span>`).join("")}</span>`; };
      paint();
      painters.push(paint);
      return { c, el };
    });
    choiceRow.replaceChildren(...blocks.map((x) => x.el));
    L.play.replaceChildren(prompt, hintEl, board, choiceRow, exprEl, actHost, tray);

    for (;;) {
      const r = await waitTap(blocks.filter((x) => !x.dead).map((x) => ({ el: x.el, x })));
      if (!r) return "quit";
      first ??= r.x.c.toUpperCase();
      if (r.x.c === it.blend) { r.x.el.classList.add("snapped"); break; }
      missed = true;
      r.x.dead = true;
      r.x.el.classList.add("tried");
      wiggle(r.x.el);
      setHint(it.where === "start" ? "Listen to the very beginning of the word." : "Listen to the very end of the word.");
    }
    setHint("");
    filled = true;
    painters.forEach((p) => p());
    wordEl.classList.add("bb-snap");
    playSnap();
    choiceRow.replaceChildren();

    const result = missed ? "assisted" : "correct";
    checkChoice(it.word, b, first, result);
    streak = result === "correct" ? streak + 1 : 0;
    const gem = rewardForGem(result, streak); // never null: an item is correct or assisted, never a miss
    const emeralds = earnRates().blend_emerald;
    if (!Number.isInteger(emeralds)) throw new Error(`blend: config earn.blend_emerald must be an integer, got ${emeralds}`);
    await commitUntilSaved({ type: "blend", track: cs.track(), item: it.word, blend: b, chosen: first, result, level: roundLevel }, (p) => {
      p.inventory[gem] += 1;
      p.inventory.emerald += emeralds;
    });
    if (quit) return "quit";
    refreshTray();
    playPop();
    tracker.record(result, roundLevel);
    L.setLevel(...tracker.lines());
    setPrompt(`${it.word}!`);
    const sentence = () => {
      const w = (word, cls = "") => `<span class="bb-word reading ${cs.current()} ${cls}">${[...word].map((ch) => `<span class="bb-l">${render(ch, cs)}</span>`).join("")}</span>`;
      exprEl.innerHTML = it.where === "start"
        ? `${w(b, "bb-hi")}<span class="bb-op">+</span>${w(rest)}<span class="bb-op">=</span>${w(it.word)}`
        : `${w(rest)}<span class="bb-op">+</span>${w(b, "bb-hi")}<span class="bb-op">=</span>${w(it.word)}`;
    };
    sentence();
    painters.push(sentence);
    exprEl.className = "bb-expr sentence shine";
    popReward(exprEl, gem);
    playJingle();
    L.setHint(afterLine(it));
    const next = h("button", { class: "btn big bb-next", kid: "Next" });
    actHost.replaceChildren(next);
    const nr = await new Promise((resolve) => {
      next.addEventListener("click", () => resolve("next"));
      L.quitted.then(() => resolve("quit"));
    });
    return nr === "quit" ? "quit" : "ok";
  }

  for (const it of round) {
    if ((await itemRound(it)) === "quit") return "quit";
    done += 1;
    await sleep(0);
  }
  L.setProgress(BLEND_ROUNDS, BLEND_ROUNDS);
  return "done";
}

// Vowel Swap: telling short a, o and u apart (Fundations keywords apple /ă/, octopus /ŏ/, up /ŭ/).
// Levels 1-4 "build": a picture (or, for a clue-only item, Dad's voice) and the word with its vowel blank ("C _ P"); Charles taps
// a vowel block, it snaps in and the whole word shows. Level 5 "Dad says": the written words of one family (HAT HOT HUT) as
// cards; Dad's bar shows the word to say aloud and Charles taps the word he heard.
// A wrong tap wiggles and dims that block/card (no sound, nothing red) and shows the keyword cue for the vowel he TAPPED
// (picture + "O says /ŏ/ like octopus"); the right one stays. The item is recorded once, when the right one is finally tapped:
// "correct" on the first tap, else "assisted" (never a miss); `chosen` = the word the FIRST tap made. Letters are kept in
// capitals and drawn through lettercase.js render() in the case showing (Dad's switch flips them live).
import { stageLayout } from "../layout.js";
import { rewardForGem } from "../rules.js";
import { GEMS_ROW } from "../constants.js";
import { earnRates, commitUntilSaved } from "../store.js";
import { trackerFor } from "../levels.js";
import { playJingle, playPop, playSnap } from "../sounds.js";
import { h, setKid, inventoryRow, popReward } from "../ui.js";
import { createCaseState, render } from "../lettercase.js";
import { validateVowels, pickItems, blankOf, madeWord, sayLine, afterLine, dadSaysLine, keywordLine, checkChoice, checkHeard, KEYWORDS, VOWEL_ROUNDS, BUILD_LEVELS } from "../vowellogic.js";
import { resolveSprite } from "../villagelogic.js";
import { spriteElement } from "../sprites.js";

const FILE = "data/vowels.json";

async function loadData() {
  let res;
  try { res = await fetch(FILE, { cache: "no-store" }); } catch (e) { throw new Error(`${FILE}: could not fetch (${e.message})`); }
  if (!res.ok) throw new Error(`${FILE}: HTTP ${res.status}`);
  let obj;
  try { obj = await res.json(); } catch (e) { throw new Error(`${FILE}: not valid JSON (${e.message})`); }
  return validateVowels(obj);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const wiggle = (el) => {
  el.classList.remove("wiggle");
  void el.offsetWidth;
  el.classList.add("wiggle");
  setTimeout(() => el.classList.remove("wiggle"), 500);
};

export async function run(app, opts = {}) {
  const data = await loadData();
  const cs = createCaseState(app, "vowels", { override: opts.case, locked: opts.lockCase });
  const tracker = await trackerFor(app, "vowels");
  const roundLevel = tracker.level; // fixed for the whole round: a mid-round level-up must not retag the rest of it
  const saysRound = roundLevel > BUILD_LEVELS;
  const L = stageLayout(app.root, { caseState: cs, title: "Vowel Swap", dadHint: saysRound
    ? "Say the word shown here, out loud. Charles taps the word he heard. A wrong tap is logged quietly — no judging needed."
    : "Say the word. Charles picks the vowel that is missing. A wrong tap is logged quietly — no judging needed." });
  L.disableButtons();
  L.setLevel(...tracker.lines());
  // The lowercase confusable gate is decided by the STARTING case only (as in Crafting); a later flip never re-gates.
  const { items: round, short } = pickItems(data, roundLevel, VOWEL_ROUNDS, { caseName: cs.current(), active: app.store.progress.active_letters });
  const fewNote = short ? "(Few items fit the letters learned so far, so some repeat.) " : "";
  let done = 0;
  let streak = 0; // independent-correct items in a row: climbs the gem ladder; assisted resets it
  let quit = false;
  L.quitted.then(() => { quit = true; });

  const prompt = h("div", { class: "vs-prompt" });
  const board = h("div", { class: "vs-board" });
  const choiceRow = h("div", { class: "vs-choices" });
  const cueEl = h("div", { class: "vs-cue" });
  const actHost = h("div", { class: "vs-act" });
  const tray = h("div", { class: "tray vs-tray" });
  const refreshTray = () => tray.replaceChildren(inventoryRow(app.store.progress.inventory, [...GEMS_ROW, "emerald"]));
  const setPrompt = (t) => setKid(prompt, t);

  let painters = [];
  cs.onChange(() => painters.forEach((p) => p()));
  /** Letters as cells, drawn through the case layer at paint time; "_" is a blank cell. `text()` is read on every repaint. */
  function lettersEl(text, cls = "") {
    const el = h("span", { class: `vs-word reading ${cls}` });
    const paint = () => {
      el.className = `vs-word reading ${cs.current()} ${cls}`;
      el.innerHTML = [...text()].map((ch) => (ch === "_" ? '<span class="vs-l vs-blank"></span>' : `<span class="vs-l">${render(ch, cs)}</span>`)).join("");
    };
    paint();
    painters.push(paint);
    return el;
  }
  /** The keyword cue for `vowel`: its picture and "O says /ŏ/ like octopus", drawn in the case showing. */
  function showCue(vowel) {
    const line = h("span", { class: "vs-cue-line reading" });
    const paint = () => { line.className = `vs-cue-line reading ${cs.current()}`; line.innerHTML = render(keywordLine(vowel), cs); };
    paint();
    painters.push(paint);
    cueEl.dataset.vowel = vowel;
    cueEl.replaceChildren(h("div", { class: "card vs-cue-pic" }, spriteElement(resolveSprite(KEYWORDS[vowel].sprite), 5)), line);
  }
  const clearCue = () => { cueEl.replaceChildren(); delete cueEl.dataset.vowel; };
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

  /**
   * The tap loop shared by both modes: `targets` = [{el, vowel, w, right}]. A wrong tap dims it, wiggles it and shows the keyword
   * cue of the tapped vowel; loops until the right one is tapped. Returns {first, missed} (first = the first target tapped) or null on quit.
   */
  async function tapUntilRight(targets) {
    let first = null;
    let missed = false;
    for (;;) {
      const r = await waitTap(targets.filter((x) => !x.dead).map((x) => ({ el: x.el, x })));
      if (!r) return null;
      first ??= r.x;
      if (r.x.right) { r.x.el.classList.add("snapped"); return { first, missed }; }
      missed = true;
      r.x.dead = true;
      r.x.el.classList.add("tried");
      wiggle(r.x.el);
      showCue(r.x.vowel);
    }
  }

  /** One item (build or says). Returns "ok" or "quit". */
  async function itemRound(it) {
    painters = [];
    refreshTray();
    L.setProgress(done, VOWEL_ROUNDS);
    clearCue();
    actHost.replaceChildren();
    board.classList.remove("shine");
    let targets;
    let word; // the item in the event and in Charles's celebration line
    let family = null;
    if (saysRound) {
      word = it.target;
      family = [...it.words].sort().join("/");
      setPrompt("Which word did you hear?");
      L.setHint(`${fewNote}${dadSaysLine(it)}`);
      targets = it.shownWords.map((w) => {
        const el = h("button", { class: "btn vs-card", "data-word": w, "aria-label": w });
        const paint = () => { el.innerHTML = `<span class="vs-word reading ${cs.current()}">${[...w].map((ch) => `<span class="vs-l">${render(ch, cs)}</span>`).join("")}</span>`; };
        paint();
        painters.push(paint);
        return { el, w, vowel: blankOf(w).vowel, right: w === it.target };
      });
      board.replaceChildren();
      choiceRow.className = "vs-choices vs-cards";
    } else {
      word = it.word;
      const b = blankOf(word);
      let filled = false;
      setPrompt("Which vowel is missing?");
      L.setHint(`${fewNote}${sayLine(it)}`);
      const card = it.sprite === null ? null : h("div", { class: "card vs-pic" }, spriteElement(resolveSprite(it.sprite), 7));
      // The word: its one vowel is a blank until the right block snaps in.
      const wordEl = lettersEl(() => (filled ? word : `${b.before}_${b.after}`), "vs-big");
      board.replaceChildren(...(card ? [card] : []), h("div", { class: "vs-line" }, wordEl));
      choiceRow.className = "vs-choices";
      targets = it.shownChoices.map((v) => {
        const el = h("button", { class: "btn vs-block", "data-vowel": v, "aria-label": v });
        const paint = () => { el.innerHTML = `<span class="vs-bl ${cs.current()}"><span class="vs-l">${render(v.toUpperCase(), cs)}</span></span>`; };
        paint();
        painters.push(paint);
        return { el, vowel: v, w: madeWord(word, v), right: v === b.vowel, fill: () => { filled = true; painters.forEach((p) => p()); wordEl.classList.add("vs-snap"); } };
      });
    }
    choiceRow.replaceChildren(...targets.map((x) => x.el));
    L.play.replaceChildren(prompt, board, choiceRow, cueEl, actHost, tray);

    const res = await tapUntilRight(targets);
    if (!res) return "quit";
    const { first, missed } = res;
    const right = targets.find((x) => x.right);
    right.fill?.();
    clearCue();
    playSnap();
    if (!saysRound) choiceRow.replaceChildren();

    const result = missed ? "assisted" : "correct";
    if (saysRound) checkHeard(it.target, first.w, result);
    else checkChoice(it.word, blankOf(it.word).vowel, first.vowel, result);
    streak = result === "correct" ? streak + 1 : 0;
    const gem = rewardForGem(result, streak); // never null: an item is correct or assisted, never a miss
    const emeralds = earnRates().vowels_emerald;
    if (!Number.isInteger(emeralds)) throw new Error(`vowels: config earn.vowels_emerald must be an integer, got ${emeralds}`);
    const ev = { type: "vowels", track: cs.track(), item: word, mode: saysRound ? "says" : "build", chosen: first.w, result, level: roundLevel };
    if (saysRound) ev.family = family;
    await commitUntilSaved(ev, (p) => {
      p.inventory[gem] += 1;
      p.inventory.emerald += emeralds;
    });
    if (quit) return "quit";
    refreshTray();
    playPop();
    tracker.record(result, roundLevel);
    L.setLevel(...tracker.lines());
    setPrompt(`${word}!`);
    const anchor = saysRound ? right.el : board;
    anchor.classList.add("shine");
    popReward(anchor, gem);
    playJingle();
    L.setHint(afterLine({ word }));
    const next = h("button", { class: "btn big vs-next", kid: "Next" });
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
  L.setProgress(VOWEL_ROUNDS, VOWEL_ROUNDS);
  return "done";
}

// Blend Builder (consonant blends): pure logic, no DOM. Item data validation, round picking, Dad's "Say:" lines and the
// event-field helpers shared with server.py / offline.js (keep the three in sync).
// Fundations Unit 8 (consonant blends, up to 4 sounds). Levels: 1 l-blends at the start (bl cl fl gl pl sl), 2 r-blends
// (br cr dr fr gr pr tr), 3 s-blends (sk sl sm sn sp st sw), 4 end blends (st nd mp nk lt ft sk), 5 three-letter blends
// (str spl spr scr squ) mixed with all the others.
import { SPRITE_NAMES } from "./sprites.js";
import { resolveSprite } from "./villagelogic.js";
import { gateWords } from "./lettercase.js";

export const BLEND_LEVELS = 5;
export const BLEND_LEVEL_NAMES = ["l blends", "r blends", "s blends", "blends at the end", "three-letter blends"];
export const BLEND_ROUNDS = 10;
/** The blend family of each level (index = level - 1): an item's answer and both distractors come from its level's family. */
export const BLEND_FAMILIES = [
  ["bl", "cl", "fl", "gl", "pl", "sl"],
  ["br", "cr", "dr", "fr", "gr", "pr", "tr"],
  ["sk", "sl", "sm", "sn", "sp", "st", "sw"],
  ["st", "nd", "mp", "nk", "lt", "ft", "sk"],
  ["str", "spl", "spr", "scr", "squ"],
];
/** Every blend that can appear in an event (capitals), for server.py / offline.js. */
export const ALL_BLENDS = [...new Set(BLEND_FAMILIES.flat().map((b) => b.toUpperCase()))].sort();
export const WORD_RE = /^[A-Z]{3,8}$/;
const MIN_PER_LEVEL = 5;
/** Level 5 rounds: this many items are three-letter blends, the rest are review from levels 1-4. */
const L5_FOCUS = 5;

function checkLevel(level) {
  if (!Number.isInteger(level) || level < 1 || level > BLEND_LEVELS) throw new Error(`level must be an integer 1..${BLEND_LEVELS}, got ${level}`);
}

/** The word split around its blend: {rest, where} -> letters before/after the blank. CAPITALS in and out. */
export function restOf(item) {
  const b = item.blend.toUpperCase();
  return item.where === "start" ? item.word.slice(b.length) : item.word.slice(0, item.word.length - b.length);
}

/** The word made by putting blend `b` (lowercase) in the blank of `item`, lowercase. */
export const madeWord = (item, b) => (item.where === "start" ? `${b}${restOf(item).toLowerCase()}` : `${restOf(item).toLowerCase()}${b}`);

/**
 * Validate blends.json ({v:1, items:[{word, level, blend, where, sprite, clue, choices}]}). `word` 3 to 8 capitals, unique;
 * `level` 1..5; `where` "start" or "end" and the word must start/end with `blend` (lowercase, in the level's family) with at
 * least one letter left over; `choices` = exactly 3 distinct blends of the same family, including `blend` (the screen shuffles
 * them); `sprite` = a drawn name or an EXPLICIT null (word-only, chosen per item); `clue` 1 to 8 words, never containing the
 * word. Exactly one choice must make the pictured word: no wrong choice may spell any other word in this file (the
 * dictionary check is tests/test_word_levels.py). Each level needs at least 5 items. Throws naming the file and entry.
 */
export function validateBlends(obj, file = "data/blends.json", known = SPRITE_NAMES) {
  if (!obj || obj.v !== 1 || !Array.isArray(obj.items)) throw new Error(`${file}: must be {"v":1,"items":[...]}`);
  const keys = ["word", "level", "blend", "where", "sprite", "clue", "choices"];
  const seen = new Set();
  obj.items.forEach((it, i) => {
    const at = `${file}: items[${i}]`;
    if (!it || typeof it !== "object") throw new Error(`${at} must be an object`);
    for (const k of Object.keys(it)) if (!keys.includes(k)) throw new Error(`${at}: unknown field "${k}"`);
    for (const k of keys) if (!(k in it)) throw new Error(`${at}: missing field "${k}" (sprite must be a name or an explicit null)`);
    if (typeof it.word !== "string" || !WORD_RE.test(it.word)) throw new Error(`${at}: word must be 3 to 8 capital letters (got ${JSON.stringify(it.word)})`);
    if (seen.has(it.word)) throw new Error(`${at}: duplicate word "${it.word}"`);
    seen.add(it.word);
    if (!Number.isInteger(it.level) || it.level < 1 || it.level > BLEND_LEVELS) throw new Error(`${at}: ${it.word} level must be 1..${BLEND_LEVELS}`);
    const fam = BLEND_FAMILIES[it.level - 1];
    if (it.where !== "start" && it.where !== "end") throw new Error(`${at}: ${it.word} where must be "start" or "end"`);
    if (it.level === 4 ? it.where !== "end" : it.where !== "start") throw new Error(`${at}: ${it.word} level ${it.level} blends go at the ${it.level === 4 ? "end" : "start"}`);
    if (!fam.includes(it.blend)) throw new Error(`${at}: ${it.word} blend ${JSON.stringify(it.blend)} is not in the level ${it.level} family (${fam.join(" ")})`);
    const b = it.blend.toUpperCase();
    if (!(it.where === "start" ? it.word.startsWith(b) : it.word.endsWith(b)) || it.word.length <= b.length) throw new Error(`${at}: ${it.word} does not ${it.where === "start" ? "start" : "end"} with ${b} plus at least one more letter`);
    if (!Array.isArray(it.choices) || it.choices.length !== 3 || new Set(it.choices).size !== 3) throw new Error(`${at}: ${it.word} choices must be 3 different blends`);
    if (!it.choices.every((c) => fam.includes(c)) || !it.choices.includes(it.blend)) throw new Error(`${at}: ${it.word} choices must be from the level ${it.level} family (${fam.join(" ")}) and include ${it.blend}`);
    if (typeof it.clue !== "string" || !it.clue.trim()) throw new Error(`${at}: ${it.word} needs a clue for Dad`);
    if (it.clue.trim().split(/\s+/).length > 8) throw new Error(`${at}: ${it.word} clue is longer than 8 words`);
    if (it.clue.toUpperCase().includes(it.word)) throw new Error(`${at}: ${it.word} clue must not contain the word itself`);
    if (it.sprite !== null) {
      try { resolveSprite(it.sprite, known); } catch { throw new Error(`${at}: ${it.word} sprite ${JSON.stringify(it.sprite)} is not drawn (use a sprites.js name, or null for word-only)`); }
    }
  });
  const words = new Set(obj.items.map((it) => it.word.toLowerCase()));
  obj.items.forEach((it, i) => {
    for (const c of it.choices) {
      if (c !== it.blend && words.has(madeWord(it, c))) throw new Error(`${file}: items[${i}] ${it.word}: wrong choice "${c}" also spells the word ${madeWord(it, c).toUpperCase()}; exactly one choice must work`);
    }
  });
  for (let l = 1; l <= BLEND_LEVELS; l++) if (obj.items.filter((it) => it.level === l).length < MIN_PER_LEVEL) throw new Error(`${file}: level ${l} needs at least ${MIN_PER_LEVEL} items`);
  return obj.items;
}

// Shuffle with an injectable rng in [0,1); an rng outside that range throws.
export function shuffled(arr, rng = Math.random) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const r = rng();
    if (typeof r !== "number" || !(r >= 0 && r < 1)) throw new Error(`rng must return a number in [0,1), got ${r}`);
    const j = Math.floor(r * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Items usable at `level` after the lowercase confusable gate (applied only when the STARTING case is lowercase): an item is
 * usable when every letter of its word AND of its choices has been introduced, since all of them show on screen.
 */
export function usableItems(items, level, caseName = "smallcaps", active = []) {
  checkLevel(level);
  const key = (it) => `${it.word}|${it.choices.join(",")}`;
  const ok = new Set(gateWords(items.map((it) => ({ word: `${it.word}${it.choices.join("")}`.toLowerCase(), k: key(it) })), caseName, active).map((w) => w.k));
  return items.filter((it) => (level === 5 ? it.level <= 5 : it.level === level) && ok.has(key(it)));
}

/**
 * One round of `n` items for `level`: levels 1-4 draw from their own level; level 5 takes 5 three-letter items and the rest
 * from levels 1-4 (review mix). No word twice while the pool has enough distinct items; if it has fewer than `n` the round
 * repeats some (a deliberate, shown allowance: `short` is true). Nothing usable at all throws. Returns {items, short} with
 * each item {...entry, shownChoices: shuffled choices}.
 */
export function pickItems(items, level, n = BLEND_ROUNDS, { rng = Math.random, caseName = "smallcaps", active = [] } = {}) {
  checkLevel(level);
  const pool = usableItems(items, level, caseName, active);
  if (pool.length === 0) throw new Error(`Blend Builder level ${level}: no items use only the letters introduced so far in ${caseName}`);
  let chosen;
  let short = false;
  const draw = (list, k) => {
    const s = shuffled(list, rng);
    const out = [];
    for (let i = 0; i < k; i++) out.push(s[i % s.length]);
    if (s.length < k) short = true;
    return out;
  };
  if (level === 5) {
    const focus = pool.filter((it) => it.level === 5);
    const review = pool.filter((it) => it.level < 5);
    if (focus.length === 0) throw new Error("Blend Builder level 5: no three-letter blend items usable");
    chosen = [...draw(focus, Math.min(L5_FOCUS, n)), ...(review.length ? draw(review, n - Math.min(L5_FOCUS, n)) : draw(focus, n - Math.min(L5_FOCUS, n)))];
  } else chosen = draw(pool, n);
  chosen = shuffled(chosen, rng);
  return { items: chosen.map((it) => ({ ...it, shownChoices: shuffled(it.choices, rng) })), short };
}

/** Dad's "Say:" line before Charles chooses. */
export function sayLine(item) {
  return `Say: ${item.word}. Clue: ${item.clue}.`;
}

/** Dad's line after the blend snaps in: blend and the rest of the word, then the whole word. */
export function afterLine(item) {
  const b = item.blend.toUpperCase();
  const rest = restOf(item);
  return item.where === "start"
    ? `Say: ${b} (two or three sounds that stay separate, the blend) plus ${rest}: ${b}-${rest}, ${item.word}.`
    : `Say: ${rest} plus ${b} (the blend at the end): ${rest}-${b}, ${item.word}.`;
}

/** Event-field rule shared with the server: correct means chosen is the blend; assisted means it is another blend. */
export function checkChoice(item, blend, chosen, result) {
  if (!WORD_RE.test(item)) throw new Error("blend item must be 3 to 8 capital letters");
  if (!ALL_BLENDS.includes(blend) || !ALL_BLENDS.includes(chosen)) throw new Error("blend and chosen must be known blends");
  if (!(item.startsWith(blend) || item.endsWith(blend)) || item.length <= blend.length) throw new Error("blend must start or end the item with at least one letter left over");
  if ((result === "correct") !== (chosen === blend)) throw new Error("blend: correct means chosen is the blend; assisted means it is a different blend");
  return true;
}

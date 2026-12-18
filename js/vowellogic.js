// Vowel Swap (short a / o / u): pure logic, no DOM. Data validation, round picking, Dad's lines and the keyword cues.
// Levels 1-4 are Build rounds (a picture or Dad's clue plus the word with its vowel blank; Charles taps a vowel block):
// 1 a vs o, 2 a vs u, 3 o vs u, 4 all three. Level 5 is "Dad says": written words of one family (HAT HOT HUT), Dad says one
// aloud and Charles taps the word he heard. Fundations keywords: a apple /ă/, o octopus /ŏ/, u up /ŭ/.
import { SPRITE_NAMES } from "./sprites.js";
import { resolveSprite } from "./villagelogic.js";
import { gateWords } from "./lettercase.js";

export const VOWEL_LEVELS = 5;
/** Levels 1-4 build a word; level 5 is Dad says. */
export const BUILD_LEVELS = 4;
export const VOWEL_LEVEL_NAMES = ["a or o", "a or u", "o or u", "a, o or u", "Dad says"];
/** The vowel blocks offered at each build level (index = level - 1). Level 5 has no blocks. */
export const VOWEL_CHOICES = [["a", "o"], ["a", "u"], ["o", "u"], ["a", "o", "u"]];
export const ALL_VOWELS = ["a", "o", "u"];
/** Fundations keyword per vowel: the sprite to show, the keyword and the short sound (for the cue line). */
export const KEYWORDS = {
  a: { sprite: "kw_apple", word: "apple", sound: "ă" },
  o: { sprite: "kw_octopus", word: "octopus", sound: "ŏ" },
  u: { sprite: "kw_up", word: "up", sound: "ŭ" },
};
export const VOWEL_ROUNDS = 10;
export const WORD_RE = /^[A-Z]{2,5}$/;
const MIN_BUILD_PER_LEVEL = 5;
const MIN_L4 = 12;
/** A family has 2 or 3 words; each is shown as a card. */
const FAMILY_SIZES = [2, 3];

function checkLevel(level) {
  if (!Number.isInteger(level) || level < 1 || level > VOWEL_LEVELS) throw new Error(`level must be an integer 1..${VOWEL_LEVELS}, got ${level}`);
}

/**
 * Split a word around its one vowel: {before, vowel, after} (before/after capitals, vowel lowercase). The word must have
 * exactly one of the letters A E I O U and it must be A, O or U; anything else throws.
 */
export function blankOf(word) {
  if (typeof word !== "string" || !WORD_RE.test(word)) throw new Error(`vowel word must be 2 to 5 capital letters (got ${JSON.stringify(word)})`);
  const at = [...word].flatMap((c, i) => ("AEIOU".includes(c) ? [i] : []));
  if (at.length !== 1) throw new Error(`${word}: must have exactly one vowel letter (found ${at.length})`);
  const v = word[at[0]].toLowerCase();
  if (!ALL_VOWELS.includes(v)) throw new Error(`${word}: the vowel must be a, o or u (got ${v})`);
  return { before: word.slice(0, at[0]), vowel: v, after: word.slice(at[0] + 1) };
}

/** The word (capitals) made by putting vowel `v` into the blank of `word`. */
export function madeWord(word, v) {
  const b = blankOf(word);
  return `${b.before}${v.toUpperCase()}${b.after}`;
}

/** Vowel blocks shown for a build level (copy). Throws for level 5, which has none. */
export function choicesFor(level) {
  checkLevel(level);
  if (level > BUILD_LEVELS) throw new Error("level 5 (Dad says) has no vowel blocks");
  return VOWEL_CHOICES[level - 1].slice();
}

/**
 * Validate vowels.json ({v:1, items:[{word, level, vowel, sprite, clue}], families:[{words, level}]}). Items: `word` capitals
 * with exactly one vowel (a, o or u) = `vowel`; `level` 1..4 and the vowel is one of that level's blocks; each word in exactly
 * one build level; `sprite` a drawn name or an EXPLICIT null; `clue` non-empty, never containing the word (Dad reads it when
 * there is no picture). Families: level 5, 2 or 3 distinct words that differ only in the vowel (different vowel each), no
 * family repeated. Levels 1-3 need >= 5 items, level 4 >= 12. Throws naming the file and entry.
 */
export function validateVowels(obj, file = "data/vowels.json", known = SPRITE_NAMES) {
  if (!obj || obj.v !== 1 || !Array.isArray(obj.items) || !Array.isArray(obj.families)) throw new Error(`${file}: must be {"v":1,"items":[...],"families":[...]}`);
  for (const k of Object.keys(obj)) if (!["v", "items", "families"].includes(k)) throw new Error(`${file}: unknown top-level field "${k}"`);
  const keys = ["word", "level", "vowel", "sprite", "clue"];
  const seen = new Set();
  obj.items.forEach((it, i) => {
    const at = `${file}: items[${i}]`;
    if (!it || typeof it !== "object") throw new Error(`${at} must be an object`);
    for (const k of Object.keys(it)) if (!keys.includes(k)) throw new Error(`${at}: unknown field "${k}"`);
    for (const k of keys) if (!(k in it)) throw new Error(`${at}: missing field "${k}" (sprite must be a name or an explicit null)`);
    let b;
    try { b = blankOf(it.word); } catch (e) { throw new Error(`${at}: ${e.message}`); }
    if (seen.has(it.word)) throw new Error(`${at}: duplicate word "${it.word}" (each word is in exactly one build level)`);
    seen.add(it.word);
    if (!Number.isInteger(it.level) || it.level < 1 || it.level > BUILD_LEVELS) throw new Error(`${at}: ${it.word} level must be 1..${BUILD_LEVELS}`);
    if (it.vowel !== b.vowel) throw new Error(`${at}: ${it.word} vowel ${JSON.stringify(it.vowel)} does not match the word's vowel "${b.vowel}"`);
    if (!VOWEL_CHOICES[it.level - 1].includes(it.vowel)) throw new Error(`${at}: ${it.word} vowel "${it.vowel}" is not one of the level ${it.level} blocks (${VOWEL_CHOICES[it.level - 1].join(" ")})`);
    if (typeof it.clue !== "string" || !it.clue.trim()) throw new Error(`${at}: ${it.word} needs a clue for Dad`);
    if (it.clue.toUpperCase().includes(it.word)) throw new Error(`${at}: ${it.word} clue must not contain the word itself`);
    if (it.sprite !== null) {
      try { resolveSprite(it.sprite, known); } catch { throw new Error(`${at}: ${it.word} sprite ${JSON.stringify(it.sprite)} is not drawn (use a sprites.js name, or null for clue-only)`); }
    }
  });
  const fseen = new Set();
  obj.families.forEach((f, i) => {
    const at = `${file}: families[${i}]`;
    if (!f || typeof f !== "object") throw new Error(`${at} must be an object`);
    for (const k of Object.keys(f)) if (!["words", "level"].includes(k)) throw new Error(`${at}: unknown field "${k}"`);
    if (f.level !== 5) throw new Error(`${at}: level must be 5`);
    if (!Array.isArray(f.words) || !FAMILY_SIZES.includes(f.words.length) || new Set(f.words).size !== f.words.length) throw new Error(`${at}: words must be 2 or 3 different words`);
    const bs = f.words.map((w) => { try { return blankOf(w); } catch (e) { throw new Error(`${at}: ${e.message}`); } });
    if (new Set(bs.map((b) => `${b.before}_${b.after}`)).size !== 1) throw new Error(`${at}: ${f.words.join(" ")} must differ only in the vowel`);
    if (new Set(bs.map((b) => b.vowel)).size !== bs.length) throw new Error(`${at}: each word needs a different vowel`);
    const key = [...f.words].sort().join("/");
    if (fseen.has(key)) throw new Error(`${at}: duplicate family ${key}`);
    fseen.add(key);
  });
  for (let l = 1; l <= BUILD_LEVELS; l++) {
    const need = l === 4 ? MIN_L4 : MIN_BUILD_PER_LEVEL;
    if (obj.items.filter((it) => it.level === l).length < need) throw new Error(`${file}: level ${l} needs at least ${need} items`);
  }
  if (obj.families.length < 5) throw new Error(`${file}: level 5 needs at least 5 families`);
  return { items: obj.items, families: obj.families };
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
 * Build items usable at `level` (1-4) after the lowercase confusable gate (applied only when the starting case is
 * lowercase): every letter of the word and of the vowel blocks shows on screen, so all must be introduced.
 */
export function usableItems(items, level, caseName = "smallcaps", active = []) {
  checkLevel(level);
  if (level > BUILD_LEVELS) throw new Error("usableItems is for build levels 1-4; use usableFamilies for level 5");
  const blocks = VOWEL_CHOICES[level - 1].join("");
  const ok = new Set(gateWords(items.map((it) => ({ word: `${it.word}${blocks}`.toLowerCase(), k: it.word })), caseName, active).map((w) => w.k));
  return items.filter((it) => it.level === level && ok.has(it.word));
}

/** Families whose every word passes the lowercase confusable gate (all the cards show on screen). */
export function usableFamilies(families, caseName = "smallcaps", active = []) {
  const ok = new Set(gateWords(families.map((f) => ({ word: f.words.join("").toLowerCase(), k: f.words.join("/") })), caseName, active).map((w) => w.k));
  return families.filter((f) => ok.has(f.words.join("/")));
}

/**
 * One round of `n` for `level`. `data` = the validated {items, families}. Levels 1-4 return {items:[{...entry, shownChoices}],
 * short}; level 5 returns {items:[{words, shownWords: shuffled, target}], short} where target is one word of the family (Dad
 * says it). No repeats while the pool is big enough; a smaller pool repeats and sets `short` (a shown allowance). An empty
 * pool throws.
 */
export function pickItems(data, level, n = VOWEL_ROUNDS, { rng = Math.random, caseName = "smallcaps", active = [] } = {}) {
  checkLevel(level);
  const pool = level === 5 ? usableFamilies(data.families, caseName, active) : usableItems(data.items, level, caseName, active);
  if (pool.length === 0) throw new Error(`Vowel Swap level ${level}: nothing uses only the letters introduced so far in ${caseName}`);
  const s = shuffled(pool, rng);
  const chosen = [];
  for (let i = 0; i < n; i++) chosen.push(s[i % s.length]);
  const short = s.length < n;
  if (level === 5) {
    return { items: chosen.map((f) => ({ words: f.words.slice(), shownWords: shuffled(f.words, rng), target: f.words[Math.floor(rng() * f.words.length)] })), short };
  }
  return { items: chosen.map((it) => ({ ...it, shownChoices: shuffled(VOWEL_CHOICES[level - 1], rng) })), short };
}

/** Dad's line before a build tap: the word and the clue. */
export function sayLine(item) {
  return `Say: ${item.word}. Clue: ${item.clue}.`;
}

/** Dad's line after the right vowel snaps in: the sounds one by one, then the word. */
export function afterLine(item) {
  const b = blankOf(item.word);
  return `Say: ${[...b.before, b.vowel.toUpperCase(), ...b.after].join("-")}, ${item.word}.`;
}

/** Dad's line for a Dad-says round: the target word to say aloud. */
export function dadSaysLine(round) {
  return `Say: ${round.target}. Charles taps the word he heard.`;
}

/** The cue text shown for a vowel after a wrong tap, e.g. "O says /ŏ/ like octopus". */
export function keywordLine(vowel) {
  const k = KEYWORDS[vowel];
  if (!k) throw new Error(`no keyword for vowel ${JSON.stringify(vowel)}`);
  return `${vowel.toUpperCase()} says /${k.sound}/ like ${k.word}`;
}

/** Event-field rule: in a build item correct means chosen is the item's vowel; assisted means it is another vowel. */
export function checkChoice(word, vowel, chosen, result) {
  const b = blankOf(word);
  if (b.vowel !== vowel) throw new Error("vowel must be the word's vowel");
  if (!ALL_VOWELS.includes(chosen)) throw new Error("chosen must be a, o or u");
  if ((result === "correct") !== (chosen === vowel)) throw new Error("vowel swap: correct means chosen is the vowel; assisted means it is a different vowel");
  return true;
}

/** Event-field rule for a Dad-says round: chosen and target are words of one family (differ only in the vowel). */
export function checkHeard(target, chosen, result) {
  const a = blankOf(target);
  const c = blankOf(chosen);
  if (a.before !== c.before || a.after !== c.after) throw new Error("target and chosen must differ only in the vowel");
  if ((result === "correct") !== (target === chosen)) throw new Error("vowel swap: correct means chosen is the target word; assisted means it is a different word");
  return true;
}

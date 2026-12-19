// Magic E (short vs long vowels): pure logic, no DOM. Pair data validation, round picking, Dad's "Say:" line and the
// event-field helpers shared with server.py / offline.js (keep the three in sync).
// A pair is a short word and the long word made by one silent e on the end (CAP / CAPE). Fundations Unit 11
// (vowel-consonant-e) is the match; e_e is skipped because no real decodable e_e pair exists (docs/design.md "Magic E").
// Levels: 1 a_e and i_e, 2 adds o_e, 3 adds u_e, 4 all vowels mixed, 5 build it yourself (no picking: Charles adds or
// takes off the e without seeing the word Dad said).
import { SPRITE_NAMES } from "./sprites.js";
import { resolveSprite } from "./villagelogic.js";
import { gateWords } from "./lettercase.js";

export const MAGICE_LEVELS = 5;
export const MAGICE_LEVEL_NAMES = ["a and i", "adds o", "adds u", "all vowels mixed", "build it yourself"];
export const MAGICE_VOWELS = ["A", "I", "O", "U"];
export const MAGICE_ROUNDS = 10;
/** Vowels in play at each level (index = level - 1). */
const LEVEL_VOWELS = [["A", "I"], ["A", "I", "O"], MAGICE_VOWELS, MAGICE_VOWELS, MAGICE_VOWELS];
/** How many of the 10 items each level draws per vowel (sums to 10): the newest vowel gets the most practice. */
const PLAN = [{ A: 5, I: 5 }, { O: 4, A: 3, I: 3 }, { U: 4, A: 2, I: 2, O: 2 }, { A: 3, I: 3, O: 2, U: 2 }, { A: 3, I: 3, O: 2, U: 2 }];
/** Short-vowel keyword (the Orton-Gillingham keyword words) for Dad's line. */
export const VOWEL_KEYWORD = { A: "apple", I: "itch", O: "octopus", U: "up" };
export const WORD_RE = /^[A-Z]{3,6}$/;

function checkLevel(level) {
  if (!Number.isInteger(level) || level < 1 || level > MAGICE_LEVELS) throw new Error(`level must be an integer 1..${MAGICE_LEVELS}, got ${level}`);
}

/** "pick" for levels 1-4 (tap the word Dad said, then add or pop the e); "build" for level 5. */
export function modeFor(level) {
  checkLevel(level);
  return level === 5 ? "build" : "pick";
}

/**
 * Validate magic_e.json ({v:1, pairs:[{vowel, short, long, short_clue, long_clue, short_sprite, long_sprite}]}). `short` has exactly
 * one vowel (= `vowel`, one of A I O U) and ends in a consonant; `long` is `short` + "E"; clues are 1 to 8 words and must not
 * contain their own word; a sprite is a drawn name or an EXPLICIT null (word-only, chosen per word), and a pair is
 * all-pictures or all-words so a picture can never give the answer away. Every vowel needs at least 2 pairs. Throws naming file and entry.
 */
export function validateMagicE(obj, file = "data/magic_e.json", known = SPRITE_NAMES) {
  if (!obj || obj.v !== 1 || !Array.isArray(obj.pairs)) throw new Error(`${file}: must be {"v":1,"pairs":[...]}`);
  const seen = new Set();
  obj.pairs.forEach((p, i) => {
    const at = `${file}: pairs[${i}]`;
    if (!p || typeof p !== "object") throw new Error(`${at} must be an object`);
    const keys = ["vowel", "short", "long", "short_clue", "long_clue", "short_sprite", "long_sprite"];
    for (const k of Object.keys(p)) if (!keys.includes(k)) throw new Error(`${at}: unknown field "${k}"`);
    for (const k of keys) if (!(k in p)) throw new Error(`${at}: missing field "${k}" (sprites must be a name or an explicit null)`);
    if (!MAGICE_VOWELS.includes(p.vowel)) throw new Error(`${at}: vowel must be one of ${MAGICE_VOWELS.join(", ")} (got ${JSON.stringify(p.vowel)})`);
    for (const k of ["short", "long"]) {
      if (typeof p[k] !== "string" || !WORD_RE.test(p[k])) throw new Error(`${at}: "${k}" must be 3 to 6 capital letters (got ${JSON.stringify(p[k])})`);
      if (seen.has(p[k])) throw new Error(`${at}: duplicate word "${p[k]}"`);
      seen.add(p[k]);
      const clue = p[`${k}_clue`];
      if (typeof clue !== "string" || !clue.trim()) throw new Error(`${at}: ${k}_clue needs a short hint for Dad`);
      if (clue.trim().split(/\s+/).length > 8) throw new Error(`${at}: ${k}_clue is longer than 8 words (${JSON.stringify(clue)})`);
      if (clue.toUpperCase().includes(p[k])) throw new Error(`${at}: ${k}_clue must not contain the word ${p[k]}`);
      const sp = p[`${k}_sprite`];
      if (sp !== null) {
        try { resolveSprite(sp, known); } catch { throw new Error(`${at}: ${k}_sprite ${JSON.stringify(sp)} is not drawn (use a sprites.js name, or null for word-only)`); }
      }
    }
    if (p.long !== `${p.short}E`) throw new Error(`${at}: long "${p.long}" must be short "${p.short}" plus one E`);
    const vowels = [...p.short].filter((c) => "AEIOU".includes(c));
    if (vowels.length !== 1 || vowels[0] !== p.vowel || "AEIOU".includes(p.short.at(-1))) throw new Error(`${at}: "${p.short}" must have exactly one vowel, ${p.vowel}, and end in a consonant`);
    if ((p.short_sprite === null) !== (p.long_sprite === null)) throw new Error(`${at}: ${p.short}/${p.long} must both have a picture or both be word-only`);
  });
  for (const v of MAGICE_VOWELS) if (obj.pairs.filter((p) => p.vowel === v).length < 2) throw new Error(`${file}: needs at least 2 pairs for vowel ${v}`);
  return obj.pairs;
}

/** Index of the vowel letter in a short word (its only vowel). */
export const vowelIndex = (short) => [...short].findIndex((c) => "AEIOU".includes(c));

/** The other word of a pair given either word (CAP <-> CAPE). Pure string rule shared with server.py and offline.js. */
export function partnerOf(word) {
  if (typeof word !== "string" || !WORD_RE.test(word)) throw new Error(`partnerOf: not a Magic E word: ${JSON.stringify(word)}`);
  return word.endsWith("E") && word.length >= 4 ? word.slice(0, -1) : `${word}E`;
}

/** Dad's "Say:" line for the word Charles hears. `kind` is "short" or "long"; `build` adds the level-5 instruction. */
export function sayLine(pair, kind, build = false) {
  if (kind !== "short" && kind !== "long") throw new Error(`sayLine: kind must be short or long, got ${JSON.stringify(kind)}`);
  const word = pair[kind];
  const how = kind === "short" ? `short ${pair.vowel}, as in ${VOWEL_KEYWORD[pair.vowel]}` : `long ${pair.vowel}, it says its name`;
  const tail = build
    ? ` The word on screen is ${pair[kind === "short" ? "long" : "short"]}: Charles adds or takes off the magic E himself.`
    : "";
  return `Say: ${word} (${how}). Clue: ${pair[`${kind}_clue`]}.${tail}`;
}

/** Dad's line after the e moves: what just happened to the vowel. */
export function afterLine(pair, kind) {
  return kind === "long"
    ? `Say: The magic E on the end makes the ${pair.vowel} say its name: ${pair.short}, ${pair.long}.`
    : `Say: Take the magic E off and the ${pair.vowel} goes back to its short sound: ${pair.long}, ${pair.short}.`;
}

// Shuffle with an injectable rng in [0,1). Throws on an rng outside that range.
function shuffled(arr, rng) {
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
 * The vowel plan as a list in random order with no two neighbours equal whenever that is possible: each step takes a vowel
 * (random among ties) with the most slots left that is not the previous one. A leftover repeat can only happen when one vowel
 * has more than half the slots.
 */
function orderPlan(counts, rng) {
  const left = { ...counts };
  const out = [];
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  for (let i = 0; i < total; i++) {
    const open = Object.keys(left).filter((v) => left[v] > 0);
    const allowed = open.filter((v) => v !== out[out.length - 1]);
    const choices = allowed.length ? allowed : open;
    const most = Math.max(...choices.map((v) => left[v]));
    const top = shuffled(choices.filter((v) => left[v] === most), rng);
    out.push(top[0]);
    left[top[0]] -= 1;
  }
  return out;
}

/**
 * The pairs usable at `level` (vowels in play), after the lowercase confusable gate: `caseName` and `active` (the letters
 * introduced so far) apply lettercase.js gateWords to BOTH words of a pair (a pair is usable only when every word is).
 */
export function usablePairs(pairs, level, caseName = "smallcaps", active = []) {
  checkLevel(level);
  const lowerOk = new Set(gateWords(pairs.flatMap((p) => [p.short, p.long]).map((w) => ({ word: w.toLowerCase() })), caseName, active).map((w) => w.word));
  return pairs.filter((p) => LEVEL_VOWELS[level - 1].includes(p.vowel) && lowerOk.has(p.short.toLowerCase()) && lowerOk.has(p.long.toLowerCase()));
}

/**
 * One round: `n` items {pair, kind ("short"|"long": which word Dad says), word, other, mode, level}. Half are short words, half long.
 * Vowels follow the level's plan (the newest vowel gets the most items) in an order with no vowel twice in a row where avoidable;
 * pairs are drawn without repeats inside a round while the vowel has enough of them. If the gate leaves a planned vowel with no
 * usable pair, its slots go to the other vowels and `short` is true so the screen can tell Dad (a counted, shown fallback); with
 * nothing usable at all this throws. Returns {items, short}.
 */
export function pickItems(pairs, level, n = MAGICE_ROUNDS, { rng = Math.random, caseName = "smallcaps", active = [] } = {}) {
  checkLevel(level);
  const pool = usablePairs(pairs, level, caseName, active);
  if (pool.length === 0) throw new Error(`Magic E level ${level}: no word pairs use only the letters introduced so far in ${caseName}`);
  const plan = { ...PLAN[level - 1] };
  const have = LEVEL_VOWELS[level - 1].filter((v) => pool.some((p) => p.vowel === v));
  let short = false;
  for (const v of Object.keys(plan)) {
    if (have.includes(v)) continue;
    short = true;
    const give = plan[v];
    delete plan[v];
    for (let k = 0; k < give; k++) plan[have[k % have.length]] += 1;
  }
  const total = Object.values(plan).reduce((a, b) => a + b, 0);
  if (total !== n) { // plan is written for 10; scale for other n by trimming/growing the first vowel (only tests use another n)
    const first = Object.keys(plan)[0];
    plan[first] += n - total;
    if (plan[first] < 0) throw new Error(`pickItems: n=${n} is too small for the level ${level} plan`);
  }
  const byVowel = Object.fromEntries(have.map((v) => [v, shuffled(pool.filter((p) => p.vowel === v), rng)]));
  const used = Object.fromEntries(have.map((v) => [v, 0]));
  const vowels = orderPlan(plan, rng);
  const kinds = shuffled(Array.from({ length: n }, (_, i) => (i % 2 ? "long" : "short")), rng);
  const mode = modeFor(level);
  const items = vowels.map((v, i) => {
    const list = byVowel[v];
    const pair = list[used[v]++ % list.length]; // wraps only when the vowel has fewer pairs than slots
    const kind = kinds[i];
    return { pair, kind, word: pair[kind], other: pair[kind === "short" ? "long" : "short"], mode, level };
  });
  return { items, short };
}

/** Validates the event-field shape of a magice event's item/chosen relation (used by tests and offline.js): returns true or throws. */
export function checkChoice(item, chosen, result) {
  if (!WORD_RE.test(item) || !WORD_RE.test(chosen)) throw new Error("magice item and chosen must be 3 to 6 capital letters");
  if (chosen !== item && chosen !== partnerOf(item)) throw new Error("magice chosen must be the item or its partner word");
  if ((result === "correct") !== (chosen === item)) throw new Error("magice: correct means chosen is the item; assisted means it is the partner word");
  return true;
}

// The in-browser backend for the static website copy (docs/moms-house.md §1). api.js routes every call here when
// runmode.js says STATIC. It answers with the same reply shapes as server.py and throws ApiError(message, status) on
// failure. Charles's play lives in localStorage["cv_offline_v1"] (the "local state"); Dad's snapshot.json is read-only.
// Loud failure: nothing here defaults or coerces. A bad snapshot, bad local state, or storage that cannot be written
// stops with a visible error (boot errors are plain Errors -> the "Could not start" screen; write errors are
// ApiErrors -> the PROGRESS NOT SAVED banner).
import { ApiError } from "./apierror.js";
import { deriveLevels, loadLevels, EVENT_GAME } from "./levels.js";
import { KINDS as HISTORY_KINDS } from "./historylogic.js";
import { localIso, localDay } from "./util.js";
import { GEMS } from "./rules.js";
import { validateLetterCase } from "./lettercase.js";
import { UNITS as FUND_UNITS, WORLDS as FUND_WORLDS, GAME_MODES as FUND_GAME_MODES, TRY_KINDS as FUND_KINDS } from "./fundations.js";
import { MOB_IDS } from "./mobsprites.js";

export const STORAGE_KEY = "cv_offline_v1";
export const CLIENT_OWNED = ["inventory", "active_letters", "letter_stats", "house", "stories", "crafted", "settings"];
const SERVER_OWNED = ["village", "treasure"];
// What a missing server-owned key reads as; mirrors server.py DEFAULT_SERVER_OWNED.
const DEFAULT_SERVER_OWNED = { village: { unlocked: [], bells_spent: 0 }, treasure: [] };
const HOUSE = "That happens at Dad's house";

// --- Event validation: a port of server.py validate_event. KEEP IN SYNC with server.py. -------------------------------
// EVENT_FIELDS mirrors server.py EVENT_FIELDS: type -> [required fields, optional fields] beyond v/ts/session_id/type.
export const EVENT_FIELDS = {
  session_start: [[], []],
  session_end: [[], []],
  card: [["track", "item", "result"], ["level"]],
  match: [["item", "result", "chosen"], ["level", "track"]],
  mirror: [["track", "item", "word", "result", "chosen"], ["level"]],
  math: [["item", "answer", "chosen", "result"], ["level"]],
  place: [["item", "mode", "chosen", "result"], ["level"]],
  magice: [["track", "item", "mode", "chosen", "result"], ["level"]],
  blend: [["track", "item", "blend", "chosen", "result"], ["level"]],
  vowels: [["track", "item", "mode", "chosen", "result"], ["level", "family"]],
  word: [["track", "item", "result"], ["level"]],
  story_page: [["track", "story_id", "page"], []],
  story_done: [["track", "story_id"], []],
  tricky_word: [["item", "story_id"], ["track", "percent"]],
  swap_page: [["track", "story_id", "page", "percent"], []],
  swap_done: [["track", "story_id", "percent"], []],
  block_placed: [["cell", "block"], []],
  craft: [["track", "item", "result"], ["level"]],
  adventure_done: [["adventure"], []],
  // Fundations path (docs/fundations.md "Events"); mirrors server.py. Constants come from fundations.js / mobsprites.js.
  fund_try: [["unit", "world", "game", "mode", "item", "kind", "mob", "result"], []],
  fund_boss_won: [["unit", "world", "boss"], []],
};
const BASE_FIELDS = ["v", "ts", "session_id", "type"];
// Mirror server.py LETTERS, RESULTS, TRACKS, BLOCKS, ADVENTURES, GRID_W/GRID_H, LEVEL_FIELD_MAX, MAX_PERCENT.
const LETTERS = ["b", "d", "p", "q", "m", "w", "n", "u"];
const RESULTS = ["correct", "assisted", "miss"];
const TRACKS = ["smallcaps", "lowercase"];
const BLOCKS = ["wood", "stone", "door", "torch", "pig", "bed", "chest"];
const ADVENTURES = ["smallcaps", "lowercase"];
const GRID_W = 12, GRID_H = 8;
const LEVEL_FIELD_MAX = 99;
const MAX_PERCENT = 100;
const CRAFT_RESULTS = ["correct", "assisted"];
const MIRROR_RESULTS = ["correct", "assisted"];
const MATH_RESULTS = ["correct", "assisted"];
const MATH_ITEM = /^(\d{1,2})\+(\d{1,2})$/; // "a+b"; mirrors server.py MATH_ITEM and mathlogic.js parseMathItem
const MATH_COMPARE_ITEM = /^([1-9]\d?|100),([1-9]\d?|100)$/; // level 5 "a,b" (ints 1..100, no leading zeros); mirrors server.py MATH_COMPARE_ITEM
const MATH_SIGNS = ["<", ">"]; // level 5 answer/chosen
const MATH_ANSWER_MAX = 20;
const PLACE_RESULTS = ["correct", "assisted"];
const PLACE_MODES = ["build", "read"];
const PLACE_MIN = 11, PLACE_MAX = 999; // mirrors server.py PLACE_MIN/PLACE_MAX and placelogic.js parsePlaceItem
const MAGICE_RESULTS = ["correct", "assisted"];
const MAGICE_MODES = ["pick", "build"];
const MAGICE_WORD = /^[A-Z]{3,6}$/; // mirrors server.py MAGICE_WORD and magicelogic.js WORD_RE
const BLEND_RESULTS = ["correct", "assisted"];
const BLENDS = ["BL", "BR", "CL", "CR", "DR", "FL", "FR", "FT", "GL", "GR", "LT", "MP", "ND", "NK", "PL", "PR", "SCR", "SK", "SL", "SM", "SN", "SP", "SPL", "SPR", "SQU", "ST", "STR", "SW", "TR"]; // mirrors server.py BLENDS and blendlogic.js ALL_BLENDS
const BLEND_WORD = /^[A-Z]{3,8}$/; // mirrors server.py BLEND_WORD
const VOWELS_RESULTS = ["correct", "assisted"];
const VOWELS_MODES = ["build", "says"];
const VOWELS_WORD = /^[A-Z]{2,5}$/; // mirrors server.py VOWELS_WORD and vowellogic.js WORD_RE
const VOWELS_FAMILY = /^[A-Z]{2,5}(\/[A-Z]{2,5}){1,2}$/; // mirrors server.py VOWELS_FAMILY
/** A Vowel Swap word with its one vowel blanked ("CAP" -> "C_P"), or null unless it has exactly one of AEIOU and that is A, O or U. Mirrors server.py _vowels_frame. */
function vowelsFrame(word) {
  if (typeof word !== "string" || !VOWELS_WORD.test(word)) return null;
  const at = [...word].flatMap((c, i) => ("AEIOU".includes(c) ? [i] : []));
  if (at.length !== 1 || !"AOU".includes(word[at[0]])) return null;
  return `${word.slice(0, at[0])}_${word.slice(at[0] + 1)}`;
}
const MIRROR_PARTNER = { b: "d", d: "b", p: "q", q: "p", n: "u", u: "n", m: "w", w: "m" }; // mirrors rules.js PARTNER
const ISO_WITH_OFFSET = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$/;

const isInt = (x) => Number.isInteger(x);
const isStr = (x) => typeof x === "string" && x.length > 0;
const isObj = (x) => x !== null && typeof x === "object" && !Array.isArray(x);
const fail = (status, message) => { throw new ApiError(message, status); };
const bad = (field, message) => fail(400, `${field}: ${message}`);
const clone = (x) => JSON.parse(JSON.stringify(x));
const sameJson = (a, b) => JSON.stringify(a) === JSON.stringify(b);
/** Canonical JSON (object keys sorted at every depth) so equal progress always gives an equal string. */
const canon = (x) => JSON.stringify(x, (_k, v) => (isObj(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, v[k]])) : v));

/** Throws ApiError(400) naming the offending field. Same rules as server.py validate_event. */
export function validateEvent(ev) {
  if (!isObj(ev)) fail(400, "event: must be an object");
  const allFields = new Set(BASE_FIELDS);
  for (const [r, o] of Object.values(EVENT_FIELDS)) for (const k of [...r, ...o]) allFields.add(k);
  for (const k of Object.keys(ev)) if (!allFields.has(k)) bad(k, "unknown field");
  for (const k of BASE_FIELDS) if (!(k in ev)) bad(k, "is required");
  if (ev.v !== 1) bad("v", "must be the integer 1");
  if (typeof ev.type !== "string" || !(ev.type in EVENT_FIELDS)) bad("type", `must be one of ${Object.keys(EVENT_FIELDS).sort().join(", ")}`);
  const [required, optional] = EVENT_FIELDS[ev.type];
  for (const k of Object.keys(ev)) if (!BASE_FIELDS.includes(k) && !required.includes(k) && !optional.includes(k)) bad(k, `not allowed for type ${ev.type}`);
  for (const k of required) if (!(k in ev)) bad(k, `is required for type ${ev.type}`);
  if (!isStr(ev.session_id)) bad("session_id", "must be a non-empty string");
  if (typeof ev.ts !== "string" || !ISO_WITH_OFFSET.test(ev.ts) || Number.isNaN(Date.parse(ev.ts))) bad("ts", "must be an ISO-8601 timestamp with a UTC offset");
  if ("track" in ev && !TRACKS.includes(ev.track)) bad("track", `must be one of ${TRACKS.join(", ")}`);
  for (const k of ["item", "chosen", "story_id", "word"]) if (k in ev && !(k === "chosen" && (ev.type === "math" || ev.type === "place")) && !(k === "item" && ev.type === "place") && !isStr(ev[k])) bad(k, "must be a non-empty string");
  if ("result" in ev && !RESULTS.includes(ev.result)) bad("result", `must be one of ${RESULTS.join(", ")}`);
  if ("level" in ev && !(isInt(ev.level) && ev.level >= 1 && ev.level <= LEVEL_FIELD_MAX)) bad("level", `must be an integer 1..${LEVEL_FIELD_MAX}`);
  if ("page" in ev && !(isInt(ev.page) && ev.page >= 0)) bad("page", "must be an integer >= 0");
  if ("percent" in ev && !(isInt(ev.percent) && ev.percent >= 0 && ev.percent <= MAX_PERCENT)) bad("percent", "must be an integer 0..100");
  if (ev.type === "swap_page" || ev.type === "swap_done") if (ev.track !== "lowercase") bad("track", `must be "lowercase" for ${ev.type}`);
  if (ev.type === "card" || ev.type === "match") if (!LETTERS.includes(ev.item)) bad("item", `must be one of ${LETTERS.join("")} for type ${ev.type}`);
  if (ev.type === "mirror") {
    if (ev.track !== "lowercase") bad("track", 'must be "lowercase" for mirror');
    if (!LETTERS.includes(ev.item)) bad("item", `must be one of ${LETTERS.join("")} for type mirror`);
    if (ev.chosen !== ev.item && ev.chosen !== MIRROR_PARTNER[ev.item]) bad("chosen", "must be the target letter or its mirror partner for type mirror");
    if (!MIRROR_RESULTS.includes(ev.result)) bad("result", `must be one of ${MIRROR_RESULTS.join(", ")} for mirror`);
    if (!/^[a-z]{2,12}$/.test(ev.word) || !ev.word.includes(ev.item)) bad("word", "must be a lowercase word (2 to 12 letters) containing the target letter for mirror");
  }
  if (ev.type === "math") { // Minecart Math: same rules as server.py (item "a+b" -> int answer/chosen; item "a,b" level-5 compare -> "<"|">" answer/chosen)
    if (!isStr(ev.item)) bad("item", "must be a non-empty string");
    if (!MATH_RESULTS.includes(ev.result)) bad("result", `must be one of ${MATH_RESULTS.join(", ")} for math`);
    if (ev.item.includes(",")) {
      const m = MATH_COMPARE_ITEM.exec(ev.item);
      if (!m || m[1] === m[2]) bad("item", 'must be "a,b" with a and b different integers in 1..100 for math compare');
      const truth = Number(m[1]) < Number(m[2]) ? "<" : ">";
      if (ev.answer !== truth) bad("answer", 'must be "<" or ">", the true relation of a ? b, for math compare');
      if (!MATH_SIGNS.includes(ev.chosen)) bad("chosen", 'must be "<" or ">" for math compare');
    } else {
      const m = MATH_ITEM.exec(ev.item);
      const a = m ? Number(m[1]) : 0, b = m ? Number(m[2]) : 0;
      if (!m || a < 1 || a > 19 || b < 1 || b > 19 || a + b < 11 || a + b > MATH_ANSWER_MAX) bad("item", 'must be "a+b" with a and b in 1..19 and a+b in 11..20 for math');
      if (!(isInt(ev.answer) && ev.answer === a + b)) bad("answer", "must be the integer a+b of item for math");
      if (!(isInt(ev.chosen) && ev.chosen >= 0 && ev.chosen <= MATH_ANSWER_MAX)) bad("chosen", `must be an integer 0..${MATH_ANSWER_MAX} for math`);
    }
  }
  if (ev.type === "place") { // Hidden Zeros: same rules as server.py (item = number 11..999, chosen int, mode build|read)
    if (!(isInt(ev.item) && ev.item >= PLACE_MIN && ev.item <= PLACE_MAX)) bad("item", `must be an integer ${PLACE_MIN}..${PLACE_MAX} for place`);
    if (!PLACE_MODES.includes(ev.mode)) bad("mode", `must be one of ${PLACE_MODES.join(", ")} for place`);
    if (!(isInt(ev.chosen) && ev.chosen >= 1 && ev.chosen <= PLACE_MAX)) bad("chosen", `must be an integer 1..${PLACE_MAX} for place`);
    if (!PLACE_RESULTS.includes(ev.result)) bad("result", `must be one of ${PLACE_RESULTS.join(", ")} for place`);
  }
  if (ev.type === "magice") { // Magic E: same rules as server.py (item/chosen = capital words, chosen is the item or its partner)
    if (typeof ev.item !== "string" || !MAGICE_WORD.test(ev.item)) bad("item", "must be a 3 to 6 letter capital word for magice");
    if (!MAGICE_MODES.includes(ev.mode)) bad("mode", `must be one of ${MAGICE_MODES.join(", ")} for magice`);
    if (typeof ev.chosen !== "string" || !MAGICE_WORD.test(ev.chosen)) bad("chosen", "must be a 3 to 6 letter capital word for magice");
    const partner = ev.item.endsWith("E") && ev.item.length >= 4 ? ev.item.slice(0, -1) : `${ev.item}E`;
    if (ev.chosen !== ev.item && ev.chosen !== partner) bad("chosen", "must be the item or its partner word (the item with its final E added or removed) for magice");
    if (!MAGICE_RESULTS.includes(ev.result)) bad("result", `must be one of ${MAGICE_RESULTS.join(", ")} for magice`);
    if ((ev.result === "correct") !== (ev.chosen === ev.item)) bad("result", "correct means chosen is the item; assisted means chosen is the partner word for magice");
  }
  if (ev.type === "blend") { // Blend Builder: same rules as server.py (item = word, blend = the missing blend, chosen = first block tapped)
    if (typeof ev.item !== "string" || !BLEND_WORD.test(ev.item)) bad("item", "must be a 3 to 8 letter capital word for blend");
    if (!BLENDS.includes(ev.blend)) bad("blend", `must be one of ${BLENDS.join(", ")} for blend`);
    if (!BLENDS.includes(ev.chosen)) bad("chosen", `must be one of ${BLENDS.join(", ")} for blend`);
    if (!((ev.item.startsWith(ev.blend) || ev.item.endsWith(ev.blend)) && ev.item.length > ev.blend.length)) bad("blend", "must start or end item, with at least one letter left over, for blend");
    if (!BLEND_RESULTS.includes(ev.result)) bad("result", `must be one of ${BLEND_RESULTS.join(", ")} for blend`);
    if ((ev.result === "correct") !== (ev.chosen === ev.blend)) bad("result", "correct means chosen is the blend; assisted means a different blend for blend");
  }
  if (ev.type === "vowels") { // Vowel Swap: same rules as server.py (item/chosen differ only in the vowel; mode says carries the family)
    if (vowelsFrame(ev.item) === null) bad("item", "must be a 2 to 5 letter capital word with exactly one vowel, A, O or U, for vowels");
    if (vowelsFrame(ev.chosen) !== vowelsFrame(ev.item)) bad("chosen", "must be item or a word differing only in the vowel (A, O or U) for vowels");
    if (!VOWELS_MODES.includes(ev.mode)) bad("mode", `must be one of ${VOWELS_MODES.join(", ")} for vowels`);
    if (!VOWELS_RESULTS.includes(ev.result)) bad("result", `must be one of ${VOWELS_RESULTS.join(", ")} for vowels`);
    if ((ev.result === "correct") !== (ev.chosen === ev.item)) bad("result", "correct means chosen is the item; assisted means a different vowel for vowels");
    if (ev.mode === "says") {
      if (!("family" in ev)) bad("family", "is required for vowels mode says");
      const words = typeof ev.family === "string" && VOWELS_FAMILY.test(ev.family) ? ev.family.split("/") : null;
      const sorted = words !== null && words.every((w, i) => i === 0 || words[i - 1] < w); // sorted ascending and all different
      if (!(words !== null && sorted && words.every((w) => vowelsFrame(w) === vowelsFrame(ev.item)) && words.includes(ev.item) && words.includes(ev.chosen))) bad("family", 'must be 2 or 3 sorted different words joined by "/", differing only in the vowel and including item and chosen, for vowels');
    } else if ("family" in ev) bad("family", "is only allowed for vowels mode says");
  }
  if (ev.type === "craft") { // track may be either case since the letter-case layer; the generic TRACKS check covers it
    if (!CRAFT_RESULTS.includes(ev.result)) bad("result", `must be one of ${CRAFT_RESULTS.join(", ")} for craft`);
    if (!/^[A-Z]{3,10}$/.test(ev.item)) bad("item", "must be a 3 to 10 letter capital word for craft");
  }
  if (ev.type === "fund_try" || ev.type === "fund_boss_won") {
    if (!(isInt(ev.unit) && ev.unit >= 1 && ev.unit <= FUND_UNITS)) bad("unit", `must be an integer 1..${FUND_UNITS}`);
    if (!FUND_WORLDS.includes(ev.world)) bad("world", `must be one of ${FUND_WORLDS.join(", ")}`);
  }
  if (ev.type === "fund_try") {
    if (!(typeof ev.game === "string" && Object.hasOwn(FUND_GAME_MODES, ev.game))) bad("game", `must be one of ${Object.keys(FUND_GAME_MODES).join(", ")}`);
    if (!FUND_GAME_MODES[ev.game].includes(ev.mode)) bad("mode", `must be one of ${FUND_GAME_MODES[ev.game].join(", ")} for game ${ev.game}`);
    if (!FUND_KINDS.includes(ev.kind)) bad("kind", `must be one of ${FUND_KINDS.join(", ")}`);
    if (ev.kind === "sentence" && ev.game !== "boss") bad("kind", "sentence is only for game boss");
    if ((ev.kind === "sound") !== (ev.game === "sounds")) bad("kind", "sound is only for game sounds, and game sounds only takes kind sound");
    if (!MOB_IDS.includes(ev.mob)) bad("mob", `must be one of ${MOB_IDS.join(", ")}`);
  }
  if (ev.type === "fund_boss_won" && !MOB_IDS.includes(ev.boss)) bad("boss", `must be one of ${MOB_IDS.join(", ")}`);
  if ("adventure" in ev && !ADVENTURES.includes(ev.adventure)) bad("adventure", `must be one of ${ADVENTURES.join(", ")}`);
  if ("cell" in ev) {
    const c = ev.cell;
    if (!(Array.isArray(c) && c.length === 2 && c.every(isInt) && c[0] >= 0 && c[0] < GRID_W && c[1] >= 0 && c[1] < GRID_H)) bad("cell", `must be [x, y] integers with 0<=x<${GRID_W}, 0<=y<${GRID_H}`);
  }
  if ("block" in ev && !BLOCKS.includes(ev.block)) bad("block", `must be one of ${BLOCKS.join(", ")}`);
}

// --- Snapshot and local-state shapes (docs/moms-house.md §1.1, §2) --------------------------------------------------
function validateSnapshot(s) {
  const need = (ok, what) => { if (!ok) throw new Error(`snapshot.json: ${what}`); };
  need(isObj(s), "must be a JSON object");
  need(s.format === "charles-village-snapshot", `format must be "charles-village-snapshot" (got ${JSON.stringify(s.format)})`);
  need(s.v === 1, `v must be 1 (got ${JSON.stringify(s.v)})`);
  need(isStr(s.snapshot_id), "snapshot_id must be a non-empty string");
  need(isObj(s.progress) && isInt(s.progress.rev), "progress must be an object with an integer rev");
  need(Array.isArray(s.events), "events must be an array");
  need(isObj(s.village), "village must be an object");
  need(isObj(s.treasure) && Array.isArray(s.treasure.treasure), "treasure must be an object with a treasure array");
  need(isObj(s.history) && Array.isArray(s.history.lines), "history must be an object with a lines array");
  need(isObj(s.imported), "imported must be an object");
  for (const [id, r] of Object.entries(s.imported)) need(isObj(r) && isStr(r.base_snapshot_id) && isInt(r.events) && r.events >= 0, `imported["${id}"] must be {base_snapshot_id, events}`);
  return s;
}

function validateLocal(s) {
  const need = (ok, what) => { if (!ok) throw new Error(`local state ${STORAGE_KEY}: ${what}`); };
  need(isObj(s), "must be an object");
  need(s.v === 1, `v must be 1 (got ${JSON.stringify(s.v)})`);
  need(isStr(s.device_id), "device_id must be a non-empty string");
  need(isObj(s.base) && isStr(s.base.snapshot_id) && isObj(s.base.progress), "base must be {snapshot_id, progress}");
  need(isObj(s.progress) && isInt(s.progress.rev), "progress must be an object with an integer rev");
  need(Array.isArray(s.events), "events must be an array");
  need(Array.isArray(s.celebrated) && s.celebrated.every((c) => isObj(c) && isStr(c.game) && isInt(c.level)), "celebrated must be [{game, level}]");
  need(s.last_export === null || (isObj(s.last_export) && isStr(s.last_export.at) && isInt(s.last_export.events) && isStr(s.last_export.progress_fp)), "last_export must be null or {at, events, progress_fp}");
  return s;
}

/** A fresh local state that adopts `snapshot` as its base (§1.1 "Adopting a snapshot"). */
function adopt(snapshot, deviceId) {
  return {
    v: 1, device_id: deviceId,
    base: { snapshot_id: snapshot.snapshot_id, progress: clone(snapshot.progress) },
    progress: clone(snapshot.progress), events: [], celebrated: [], last_export: null,
  };
}

/** Fingerprint of the client-owned progress (canonical JSON; excludes rev, which a no-op save also bumps). */
export function progressFp(progress) {
  const c = clientOwned(progress);
  // Zero gems are the documented default of a missing gem, so they must not change the fingerprint (a fingerprint
  // recorded before gems existed has none).
  for (const g of GEMS) if (c.inventory[g] === 0) delete c.inventory[g];
  return canon(c);
}

/** Is there play here that Dad has not been sent? events: made since the last export (or base); progress: the
 *  client-owned progress differs from what the last export contained (or from the base when never exported). */
export function unsentParts(local) {
  const le = local.last_export;
  return {
    events: local.events.length - (le ? le.events : 0),
    progress: progressFp(local.progress) !== (le ? le.progress_fp : progressFp(local.base.progress)),
  };
}

/**
 * §1.1: a newer published snapshot replaces the local base only when nothing local would be lost. Never merges two
 * bases in the browser. Adopt when either
 *   (a) nothing was made here: no events and the client-owned progress equals the base's; or
 *   (b) Dad's receipt for this device on this base covers every local event AND the progress is unchanged since the
 *       last export (or since the base, when never exported), so the receipt's export had it all.
 * Residual: the receipt carries only an event count, so two exports with the same count and different progress cannot
 * be told apart; the later one is assumed to be the one that was emailed.
 */
export function shouldAdopt(local, snapshot) {
  if (snapshot.snapshot_id === local.base.snapshot_id) return false;
  if (local.events.length === 0 && progressFp(local.progress) === progressFp(local.base.progress)) return true;
  const r = snapshot.imported[local.device_id];
  return !!r && r.base_snapshot_id === local.base.snapshot_id && r.events >= local.events.length && !unsentParts(local).progress;
}

/** The client-owned slice of a progress, in the export's key order. `crafted` absent reads as {} (the same documented
 *  default as craft.js craftedOf; not imported from there because that module pulls in the DOM). A missing gem in
 *  the inventory reads as 0 (documented default; progress from before gems has none, as server.py read_progress). */
export function clientOwned(progress) {
  const out = {};
  for (const k of CLIENT_OWNED) {
    if (k === "crafted") out.crafted = clone(progress.crafted ?? {});
    else if (k === "inventory" && k in progress) out.inventory = { ...Object.fromEntries(GEMS.map((g) => [g, 0])), ...clone(progress.inventory) };
    else if (k in progress) out[k] = clone(progress[k]);
    else throw new Error(`progress has no "${k}", cannot build the export`);
  }
  return out;
}

/** Local time as YYYY-MM-DD-HHMM, for the export file name. */
export function stamp(d) {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
}

/**
 * Build the backend. Dependencies are injected so node can test it:
 *   fetchJson(url) -> parsed JSON (throws), getStorage() -> a Storage (may throw), loadLevelsCfg() -> levels.json,
 *   now() -> Date, uuid() -> string.
 * Returns {boot()}; boot() resolves to the backend {request, unsentCount, lastExport, makeExport, state}.
 */
export function createOffline({ fetchJson, getStorage, loadLevelsCfg, now = () => new Date(), uuid = () => crypto.randomUUID() }) {
  async function boot() {
    let snapshot;
    try {
      snapshot = await fetchJson("snapshot.json");
    } catch (e) {
      throw new Error(`Could not load Charles's status from the website: ${e.message}`);
    }
    validateSnapshot(snapshot);
    const levelsCfg = await loadLevelsCfg();

    let storage;
    let raw;
    try {
      storage = getStorage();
      if (!storage) throw new Error("no storage in this browser");
      raw = storage.getItem(STORAGE_KEY);
    } catch (e) {
      throw new Error(`This browser cannot keep Charles's progress (${e.message}). Play is not allowed without storage. Try a normal (not private) window.`);
    }
    let local;
    let changed = false; // true when the state must be written back at boot (fresh browser, or a newer snapshot adopted)
    if (raw === null) {
      local = adopt(snapshot, uuid());
      changed = true;
    } else {
      try { local = JSON.parse(raw); } catch (e) { throw new Error(`local state ${STORAGE_KEY} is not valid JSON (${e.message})`); }
      validateLocal(local);
      if (shouldAdopt(local, snapshot)) { local = adopt(snapshot, local.device_id); changed = true; }
    }
    const state = { local };
    // The exact string this tab last read or wrote. Another tab that wrote since makes storage differ from it, and
    // writing over it would silently erase that tab's events: refuse instead (the server mode does this with rev).
    let lastWritten = raw;
    const persist = (next) => {
      if (storage.getItem(STORAGE_KEY) !== lastWritten) {
        fail(409, "opened in another tab: reload this page (this tab's change was NOT saved)");
      }
      const text = JSON.stringify(next);
      storage.setItem(STORAGE_KEY, text);
      lastWritten = text;
    };
    if (changed) {
      try { persist(local); } catch (e) { throw new Error(`This browser cannot keep Charles's progress (${e.message}).`); }
    }

    /** Write `next` to storage, and only then make it the live state: a failed write leaves the old state intact. */
    function commitLocal(next) {
      try { persist(next); } catch (e) { if (e instanceof ApiError) throw e; fail(500, `could not save in this browser (${e.message})`); }
      state.local = next;
    }
    const events = () => state.local.events;

    // --- routes ---
    function putProgress(body) {
      if (!isObj(body)) fail(400, "progress: must be an object");
      const p = clone(body);
      if ("cause" in p) { validateEvent(p.cause); delete p.cause; } // provenance only; never stored (as on the server)
      if (p.v !== 1) bad("v", "must be the integer 1");
      if (isObj(p.settings) && "letter_case" in p.settings) {
        try { validateLetterCase(p.settings.letter_case); } catch (e) { bad("settings.letter_case", e.message); }
      }
      const fsu = isObj(p.settings) ? p.settings.fundations_start_unit : undefined;
      if (fsu !== undefined && !(isInt(fsu) && fsu >= 1 && fsu <= FUND_UNITS)) bad("settings.fundations_start_unit", `must be an integer 1..${FUND_UNITS}`);
      if (!isInt(p.rev) || p.rev < 0) bad("rev", "must be a non-negative integer");
      const cur = state.local.progress;
      if (p.rev !== cur.rev) fail(409, `rev mismatch: saved progress is at rev ${cur.rev}, this save was based on rev ${p.rev}`);
      for (const k of SERVER_OWNED) {
        const have = k in cur ? cur[k] : DEFAULT_SERVER_OWNED[k];
        const sent = k in p ? p[k] : DEFAULT_SERVER_OWNED[k];
        if (!sameJson(have, sent)) bad(k, "is owned by the server and cannot be changed by a save");
      }
      p.rev = cur.rev + 1;
      commitLocal({ ...state.local, progress: p });
      return clone(p);
    }

    function postEvent(body) {
      validateEvent(body);
      const game = EVENT_GAME[body.type];
      if (game && "level" in body && body.level > levelsCfg.games[game].max) bad("level", `${body.level} is above the top level of ${game} (${levelsCfg.games[game].max})`);
      const reply = { ok: true };
      let celebrated = state.local.celebrated;
      if (game) {
        const prior = [...snapshot.events, ...events()];
        const before = deriveLevels(prior, levelsCfg)[game].level;
        const after = deriveLevels([...prior, body], levelsCfg)[game].level;
        const ups = [];
        for (let n = Math.max(before + 1, 2); n <= after; n++) {
          if (!celebrated.some((c) => c.game === game && c.level === n)) ups.push({ game, level: n });
        }
        if (ups.length) { reply.game_level_ups = ups; celebrated = [...celebrated, ...ups]; }
      }
      commitLocal({ ...state.local, events: [...events(), clone(body)], celebrated });
      return reply;
    }

    function village() {
      const v = clone(snapshot.village);
      v.wallet = clientOwned(state.local.progress).inventory; // gems filled with 0 like server.py read_progress
      // The snapshot lists every offer and was frozen on publish day; the shop day is THIS device's local date, so the
      // static site rotates exactly as the server would (villagelogic.js shopOffers). Buying is refused offline anyway.
      if (v.rotation) v.rotation.today = localDay(now());
      return v;
    }

    function history(query) {
      const keys = [...query.keys()];
      const kind = query.get("kind");
      if (keys.some((k) => k !== "kind") || query.getAll("kind").length > 1 || (kind !== null && !HISTORY_KINDS.includes(kind))) {
        bad("query", `only ?kind= is allowed, one of ${JSON.stringify(HISTORY_KINDS)}`);
      }
      const h = clone(snapshot.history);
      const lines = kind === null ? h.lines : h.lines.filter((l) => l.kind === kind);
      return { ...h, kind, count: lines.length, lines };
    }

    function request(method, path, body) {
      const url = new URL(path, "http://offline.invalid");
      const route = `${method} ${url.pathname}`;
      switch (route) {
        case "GET /api/progress": { // a missing gem reads as 0 (as server.py read_progress)
          const p = clone(state.local.progress);
          p.inventory = clientOwned(p).inventory;
          return p;
        }
        case "PUT /api/progress": return putProgress(body);
        case "POST /api/event": return postEvent(body);
        case "GET /api/events": return clone([...snapshot.events, ...events()]);
        case "GET /api/village": return village();
        case "GET /api/treasure": return { ...clone(snapshot.treasure), enabled: false, server_running: false, problem: "Sending happens at Dad's house" };
        case "GET /api/minecraft":
          return { enabled: false, worker_running: false, server_running: false, pending: [], failed: [], recent: [], chests: [], problem: "Minecraft is at Dad's house" };
        case "GET /api/history": return history(url.searchParams);
        case "POST /api/village/unlock": case "POST /api/village/promote": case "POST /api/shop/buy":
        case "POST /api/shop/trade": case "POST /api/treasure/send": case "POST /api/treasure/pack": case "POST /api/reset":
          return fail(409, HOUSE);
        default: return fail(404, `no such API route: ${route}`);
      }
    }

    /** The Home button's "N new things to send": events since the last export, plus 1 when progress changed without
     *  an event (a story page, a new letter, a setting) since the last export. */
    const unsentCount = () => { const u = unsentParts(state.local); return u.events + (u.progress ? 1 : 0); };

    /**
     * The export file (§3): everything made here since `base`, cumulative. Records last_export, then returns
     * {filename, text, count}. A storage failure throws and nothing is recorded (the caller must not claim "sent").
     */
    function makeExport() {
      const d = now();
      const l = state.local;
      const out = {
        format: "charles-reading-export", v: 1, export_id: uuid(), device_id: l.device_id, created: localIso(d),
        base: { snapshot_id: l.base.snapshot_id, progress: clientOwned(l.base.progress) },
        progress: clientOwned(l.progress),
        events: clone(l.events),
      };
      commitLocal({ ...l, last_export: { at: localIso(d), events: l.events.length, progress_fp: progressFp(l.progress) } });
      return { filename: `charles-reading-${stamp(d)}.json`, text: JSON.stringify(out, null, 2), count: out.events.length };
    }

    return { request, unsentCount, makeExport, lastExport: () => state.local.last_export, get state() { return state.local; } };
  }
  return { boot };
}

// --- The real singleton (browser) ---------------------------------------------------------------------------------
let booted = null; // the boot promise; a failed boot stays failed so every later call shows the same loud error
let ready = null; // the backend once boot resolved, for the synchronous Home-screen reads

/** The booted backend (a promise). Same promise on every call. */
export function offlineBackend() {
  if (!booted) {
    booted = createOffline({
      fetchJson: async (url) => {
        const res = await fetch(url, { cache: "no-store" });
        if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
        return res.json();
      },
      getStorage: () => globalThis.localStorage,
      loadLevelsCfg: loadLevels,
    }).boot().then((b) => { ready = b; return b; });
  }
  return booted;
}

/** The backend, synchronously; only valid after the first API call finished (the app loads progress at boot). */
export function offlineNow() {
  if (!ready) throw new Error("offline backend is not booted yet");
  return ready;
}

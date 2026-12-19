// Hidden Zeros: pure logic (no DOM). Place-value numbers, the arrow-card signs that build them, and the decoys.
// Levels: 1 tens and ones (34), 2 a hundred and a teen (118), 3 any three digits (245), 4 zero holds the spot (105, 140).
export const PLACE_LEVELS = 4;
export const PLACE_LEVEL_NAMES = ["tens and ones", "a hundred and a teen", "any three digits", "zero holds the spot"];

// Picks an integer in [lo, hi] from rng() in [0,1). Throws on a bad range or an rng outside [0,1).
function pick(rng, lo, hi) {
  if (!Number.isInteger(lo) || !Number.isInteger(hi) || hi < lo) throw new Error(`pick: bad range ${lo}..${hi}`);
  const r = rng();
  if (typeof r !== "number" || !(r >= 0 && r < 1)) throw new Error(`rng must return a number in [0,1), got ${r}`);
  return lo + Math.floor(r * (hi - lo + 1));
}

// Fisher-Yates shuffle of a copy, driven by rng.
function shuffle(arr, rng) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = pick(rng, 0, i);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function checkLevel(level) {
  if (!Number.isInteger(level) || level < 1 || level > PLACE_LEVELS) {
    throw new Error(`level must be an integer 1..${PLACE_LEVELS}, got ${level}`);
  }
}

/** Validates a place number: an integer 11..999. Returns it; throws otherwise. */
export function parsePlaceItem(n) {
  if (!Number.isInteger(n)) throw new Error(`place item must be an integer, got ${JSON.stringify(n)}`);
  if (n < 11 || n > 999) throw new Error(`place item must be 11..999, got ${n}`);
  return n;
}

// Level 4 pool: 101..999 with at least one zero digit (tens or ones; the hundreds digit is never 0).
const ZERO_POOL = [];
for (let n = 101; n <= 999; n++) if (n % 10 === 0 || Math.floor(n / 10) % 10 === 0) ZERO_POOL.push(n);

/** Builds one number for a level. Returns { level, n }. */
export function makeNumber(level, rng = Math.random) {
  checkLevel(level);
  let n;
  if (level === 1) n = pick(rng, 1, 9) * 10 + pick(rng, 1, 9);
  else if (level === 2) n = 110 + pick(rng, 1, 9);
  else if (level === 3) n = pick(rng, 1, 9) * 100 + pick(rng, 1, 9) * 10 + pick(rng, 1, 9);
  else n = ZERO_POOL[pick(rng, 0, ZERO_POOL.length - 1)];
  return { level, n };
}

/** Sign values back to front (biggest first), zero places omitted: 118 -> [100, 10, 8]; 105 -> [100, 5]. */
export function cardsFor(n) {
  parsePlaceItem(n);
  const out = [];
  for (const p of [100, 10, 1]) {
    const d = Math.floor(n / p) % 10;
    if (d) out.push(d * p);
  }
  return out;
}

/** The expanded form: 118 -> "100 + 10 + 8"; 300 -> "300". */
export function expanded(n) {
  return cardsFor(n).join(" + ");
}

/** Tray for the build mode: the real cards plus 1 or 2 decoys (same digit, wrong place), shuffled. */
export function trayCards(n, rng = Math.random) {
  const real = cardsFor(n);
  const cands = [];
  for (const c of real) {
    // c is d * 10^k; the digit d moved to either other place.
    const place = c >= 100 ? 100 : c >= 10 ? 10 : 1;
    const d = c / place;
    for (const p of [1, 10, 100]) {
      const v = d * p;
      if (p !== place && v >= 1 && v <= 900 && !real.includes(v) && !cands.includes(v)) cands.push(v);
    }
  }
  // Repdigits (111, 222...) have every wrong-place value already on the tray as a real card, so fall back
  // to a different digit in any place. 11 (10 + 1) has just one same-digit decoy (100): count is capped.
  if (cands.length === 0) {
    for (const d of [1, 2, 3, 4, 5, 6, 7, 8, 9]) {
      for (const p of [1, 10, 100]) if (!real.includes(d * p) && String(d) !== String(real[0])[0]) cands.push(d * p);
    }
  }
  if (cands.length < 1) throw new Error(`trayCards(${n}): no decoy candidates`);
  const count = Math.min(pick(rng, 1, 2), cands.length);
  return shuffle([...real, ...shuffle(cands, rng).slice(0, count)], rng);
}

// Place-value confusions of n: digit swaps, a dropped digit, a digit turned to zero, a zero slipped in.
function confusions(n) {
  const s = String(n);
  const out = new Set();
  const add = (str) => {
    const v = Number(str);
    if (/^[1-9]\d*$/.test(str) && Number.isInteger(v) && v >= 11 && v <= 999 && v !== n) out.add(v);
  };
  for (let i = 0; i < s.length; i++) {
    for (let j = i + 1; j < s.length; j++) {
      const a = s.split("");
      [a[i], a[j]] = [a[j], a[i]];
      add(a.join(""));
    }
    add(s.slice(0, i) + s.slice(i + 1)); // dropped digit / dropped zero
    add(s.slice(0, i) + "0" + s.slice(i + 1)); // digit turned to zero
    if (s[i] === "0") add(s.slice(0, i) + "1" + s.slice(i + 1)); // a zero filled in (100 -> 110)
    if (s.length < 3) add(s.slice(0, i + 1) + "0" + s.slice(i + 1)); // zero slipped in after position i
    if (s.length < 3) add(s.slice(0, i + 1) + s[i] + s.slice(i + 1)); // a digit doubled (20 -> 220)
  }
  if (s.length < 3) add(s + "0");
  return [...out];
}

/** Three distinct choices (11..999) including n, shuffled; decoys are place-value confusions of n. */
export function readChoices(n, rng = Math.random) {
  parsePlaceItem(n);
  const cands = confusions(n);
  if (cands.length < 2) throw new Error(`readChoices(${n}): fewer than 2 decoy candidates`);
  return shuffle([n, ...shuffle(cands, rng).slice(0, 2)], rng);
}

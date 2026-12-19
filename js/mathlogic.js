// Minecart Math: pure logic (no DOM). Problems, the step-by-step "break it apart" plan, and the written sentence.
// Levels: 1 ten and some more (10+n), 2 teen plus a little (t+s), 3 big number first (s+t), 4 make a ten (a+b),
// 5 greater or less (compare a and b, both 1..100, with < or >; item "a,b").
export const MATH_LEVELS = 5;
export const MATH_LEVEL_NAMES = ["ten and some more", "teen plus a little", "big number first", "make a ten", "greater or less"];

// Picks an integer in [lo, hi] from rng() in [0,1). Throws on a bad range or an rng outside [0,1).
function pick(rng, lo, hi) {
  if (!Number.isInteger(lo) || !Number.isInteger(hi) || hi < lo) throw new Error(`pick: bad range ${lo}..${hi}`);
  const r = rng();
  if (typeof r !== "number" || !(r >= 0 && r < 1)) throw new Error(`rng must return a number in [0,1), got ${r}`);
  return lo + Math.floor(r * (hi - lo + 1));
}

function checkLevel(level) {
  if (!Number.isInteger(level) || level < 1 || level > MATH_LEVELS) {
    throw new Error(`level must be an integer 1..${MATH_LEVELS}, got ${level}`);
  }
}

// Tens digit used for comparing; 100 counts as tens 10.
const tensOf = (n) => Math.floor(n / 10);

// Level 5 draw: about 40% share a tens digit (the ones decide), the rest differ in tens. Never equal.
function compareNumbers(rng) {
  if (pick(rng, 1, 100) <= 40) {
    const tens = pick(rng, 1, 9); // decades 10..19 .. 90..99 (100 has no decade-mate)
    const a = pick(rng, tens * 10, tens * 10 + 9);
    // Draw from the 9 other numbers in the decade by skipping a, so no retry loop is needed.
    const k = pick(rng, 0, 8);
    return [a, tens * 10 + (k >= a % 10 ? k + 1 : k)];
  }
  // Bounded retries: a stuck rng (e.g. a constant) must fail loudly, not hang.
  for (let tries = 0; tries < 100; tries++) {
    const a = pick(rng, 1, 100);
    const b = pick(rng, 1, 100);
    if (tensOf(a) !== tensOf(b)) return [a, b];
  }
  throw new Error("makeProblem(5): rng never produced two numbers with different tens");
}

/** Builds one problem for a level. Returns { level, a, b, item: "a+b", answer }; level 3 writes the small number first.
 *  Level 5 returns { level, a, b, item: "a,b", answer: "<" | ">" }. */
export function makeProblem(level, rng = Math.random) {
  checkLevel(level);
  let a, b;
  if (level === 5) {
    [a, b] = compareNumbers(rng);
    return { level, a, b, item: `${a},${b}`, answer: a < b ? "<" : ">" };
  }
  if (level === 1) {
    a = 10;
    b = pick(rng, 1, 9);
  } else if (level === 2 || level === 3) {
    const t = pick(rng, 11, 18);
    // Cap s so the ones never cross 20: (t-10)+s <= 9.
    const s = pick(rng, 1, Math.min(8, 19 - t));
    if (level === 2) { a = t; b = s; } else { a = s; b = t; }
  } else {
    a = pick(rng, 6, 9);
    // a+b must land in 11..18, so b >= 11-a (always >= 2) and b <= 18-a (capped at 9).
    b = pick(rng, Math.max(2, 11 - a), Math.min(9, 18 - a));
  }
  return { level, a, b, item: `${a}+${b}`, answer: a + b };
}

/** Parses "<int>+<int>" (no spaces) into { a, b, answer }. Throws unless a,b are 1..19 and the answer is 11..20.
 *  Also parses the compare form "a,b" into { a, b, answer: "<" | ">" }; a,b must be 1..100, a !== b, no leading zeros. */
export function parseMathItem(item) {
  if (typeof item !== "string") throw new Error(`math item must be a string, got ${typeof item}`);
  if (item.includes(",")) {
    const c = /^(0|[1-9]\d{0,2}),(0|[1-9]\d{0,2})$/.exec(item);
    if (!c) throw new Error(`math item must look like "a,b" (no leading zeros), got ${JSON.stringify(item)}`);
    const a = Number(c[1]);
    const b = Number(c[2]);
    if (a < 1 || a > 100) throw new Error(`math item ${item}: a must be 1..100`);
    if (b < 1 || b > 100) throw new Error(`math item ${item}: b must be 1..100`);
    if (a === b) throw new Error(`math item ${item}: a and b must differ`);
    return { a, b, answer: a < b ? "<" : ">" };
  }
  const m = /^(\d{1,2})\+(\d{1,2})$/.exec(item);
  if (!m) throw new Error(`math item must look like "a+b", got ${JSON.stringify(item)}`);
  const a = Number(m[1]);
  const b = Number(m[2]);
  if (a < 1 || a > 19) throw new Error(`math item ${item}: a must be 1..19`);
  if (b < 1 || b > 19) throw new Error(`math item ${item}: b must be 1..19`);
  const answer = a + b;
  if (answer < 11 || answer > 20) throw new Error(`math item ${item}: answer must be 11..20, got ${answer}`);
  return { a, b, answer };
}

// Validates a problem object against its own item and level; returns the parsed numbers.
function checkProblem(problem) {
  if (!problem || typeof problem !== "object") throw new Error("problem must be an object");
  checkLevel(problem.level);
  const p = parseMathItem(problem.item);
  // The two item forms are not interchangeable: level 5 is "a,b", levels 1-4 are "a+b".
  if ((problem.level === 5) !== (typeof p.answer === "string")) {
    throw new Error(`level ${problem.level} problem has wrong item form ${JSON.stringify(problem.item)}`);
  }
  if (problem.a !== p.a || problem.b !== p.b || problem.answer !== p.answer) {
    throw new Error(`problem fields disagree with item ${problem.item}`);
  }
  const { level } = problem;
  const bad = (why) => { throw new Error(`level ${level} problem ${problem.item}: ${why}`); };
  if (level === 5) {
    // Form and range were already enforced by parseMathItem; nothing level-specific remains.
  } else if (level === 1) {
    if (p.a !== 10 || p.b > 9) bad("must be 10+n with n 1..9");
  } else if (level === 2) {
    if (p.a < 11 || p.a > 18 || p.b > 8 || (p.a - 10) + p.b > 9) bad("must be teen+s with ones total <= 9");
  } else if (level === 3) {
    if (p.b < 11 || p.b > 18 || p.a > 8 || (p.b - 10) + p.a > 9) bad("must be s+teen with ones total <= 9");
  } else if (p.a < 6 || p.a > 9 || p.b < 2 || p.b > 9 || p.answer > 18) {
    bad("must be a 6..9, b 2..9, answer 11..18");
  }
  return p;
}

// The split / join / land steps for teen t plus s (shared by levels 2 and 3).
function teenSteps(t, s) {
  return [
    { kind: "split", from: t, ten: 10, ones: t - 10 },
    { kind: "join", ones: t - 10, add: s, total: t - 10 + s },
    { kind: "land", answer: t + s },
  ];
}

/**
 * The make-a-ten written steps for a + b, one number sentence per step, e.g. 8 + 8 gives
 * ["8 + 8", "8 + 2 + 6", "10 + 6", "16"]: split b so one part fills a up to 10, add that part, then the rest.
 * If a + b is exactly 10 there is nothing left over: ["6 + 4", "10"] (the split step is skipped).
 * Throws unless a and b are integers 1..9 with a + b >= 10 (below ten there is no ten to make).
 */
export function makeTenLines(a, b) {
  for (const [name, n] of [["a", a], ["b", b]]) {
    if (!Number.isInteger(n) || n < 1 || n > 9) throw new Error(`makeTenLines: ${name} must be an integer 1..9, got ${n}`);
  }
  if (a + b < 10) throw new Error(`makeTenLines: ${a} + ${b} does not reach ten`);
  const need = 10 - a;
  const rest = b - need;
  if (rest === 0) return [`${a} + ${b}`, "10"];
  return [`${a} + ${b}`, `${a} + ${need} + ${rest}`, `10 + ${rest}`, `${a + b}`];
}

/** Returns the ordered animation steps for a problem (see the plan for each level's shape). */
export function mathSteps(problem) {
  const { a, b, answer } = checkProblem(problem);
  if (problem.level === 5) {
    // Different tens: the tens decide. Same tens: the ones decide. Then carts roll, then the sign.
    const bigger = Math.max(a, b);
    const first = tensOf(a) !== tensOf(b)
      ? { kind: "tens", a, b, tensA: tensOf(a), tensB: tensOf(b), bigger }
      : { kind: "ones", a, b, onesA: a % 10, onesB: b % 10, bigger };
    return [first, { kind: "carts", a, b }, { kind: "sign", a, b, answer }];
  }
  switch (problem.level) {
    case 1: return [{ kind: "station", ten: 10, ones: b }, { kind: "land", answer }];
    case 2: return teenSteps(a, b);
    case 3: return [{ kind: "swap", from: [a, b], to: [b, a] }, ...teenSteps(b, a)];
    default: {
      // Level 4 (one step per written line): break b into the part that fills the ten and the rest, fill, land.
      const need = 10 - a;
      return [
        { kind: "break", a, b, need, rest: b - need },
        { kind: "fill", start: a, need, rest: b - need },
        { kind: "land", answer },
      ];
    }
  }
}

/** Returns the written sentence with spaces, e.g. "14 + 2 = 10 + 6 = 16". */
export function mathSentence(problem) {
  const { a, b, answer } = checkProblem(problem);
  if (problem.level === 5) return `${a} ${answer} ${b}`;
  switch (problem.level) {
    case 1: return `10 + ${b} = ${answer}`;
    case 2: return `${a} + ${b} = 10 + ${a - 10 + b} = ${answer}`;
    case 3: return `${a} + ${b} = ${b} + ${a} = 10 + ${b - 10 + a} = ${answer}`;
    default: return makeTenLines(a, b).join(" = ");
  }
}

/** Returns the spoken form of a level-5 problem, read left to right: "37 is less than 52" / "52 is greater than 37". */
export function mathWords(problem) {
  const { a, b, answer } = checkProblem(problem);
  if (problem.level !== 5) throw new Error(`mathWords: only level 5 has words, got level ${problem.level}`);
  return `${a} is ${answer === "<" ? "less" : "greater"} than ${b}`;
}

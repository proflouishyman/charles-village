// Pure statistics for the Dad dashboard, computed from events.jsonl contents.

/** Sessions in start order: {id, start, end|null, seconds, ended, events}. */
export function sessionsFrom(events) {
  const by = new Map();
  for (const e of events) {
    if (!by.has(e.session_id)) by.set(e.session_id, { id: e.session_id, start: e.ts, end: null, last: e.ts, events: 0 });
    const s = by.get(e.session_id);
    s.events += 1;
    s.last = e.ts;
    if (e.type === "session_end") s.end = e.ts;
  }
  return [...by.values()].map((s) => {
    const endTs = s.end ?? s.last;
    return { id: s.id, start: s.start, end: s.end, ended: s.end !== null, events: s.events,
      seconds: Math.max(0, Math.round((Date.parse(endTs) - Date.parse(s.start)) / 1000)) };
  });
}

/** Per-letter numbers from card+match+mirror events: independent/assisted/miss counts and per-session accuracy. */
export function letterReport(events, letter) {
  const mine = events.filter((e) => (e.type === "card" || e.type === "match" || e.type === "mirror") && e.item === letter);
  const count = (r) => mine.filter((e) => e.result === r).length;
  const sessions = new Map();
  for (const e of mine) {
    const s = sessions.get(e.session_id) ?? { tries: 0, correct: 0 };
    s.tries += 1;
    s.correct += e.result === "correct" ? 1 : 0;
    sessions.set(e.session_id, s);
  }
  return {
    independent: count("correct"), assisted: count("assisted"), miss: count("miss"),
    trend: [...sessions.values()].map((s) => s.correct / s.tries),
  };
}

/** Confusion pairs from match misses: [{target, chosen, n}] most frequent first. */
export function confusions(events) {
  const m = new Map();
  for (const e of events) {
    if (e.type !== "match" || e.result !== "miss") continue;
    const k = `${e.item}|${e.chosen}`;
    m.set(k, (m.get(k) ?? 0) + 1);
  }
  return [...m.entries()].map(([k, n]) => ({ target: k.split("|")[0], chosen: k.split("|")[1], n })).sort((a, b) => b.n - a.n);
}

/** Tricky words with counts, most frequent first. */
export function trickyWords(events) {
  const m = new Map();
  for (const e of events) if (e.type === "tricky_word") m.set(e.item, (m.get(e.item) ?? 0) + 1);
  return [...m.entries()].map(([word, n]) => ({ word, n })).sort((a, b) => b.n - a.n || a.word.localeCompare(b.word));
}

/**
 * Small-caps story passes for the fluency panel, oldest first. One row per (session, story): pages =
 * story_page events, seconds = first to last story_page timestamp, secPerPage = seconds / (pages - 1)
 * (the time before the first tap is not logged; null for a single page), taps = small-caps tricky_word
 * events for that story in that session, tapsPer10 = taps / pages * 10.
 */
export function smallcapsPasses(events) {
  const by = new Map();
  for (const e of events) {
    if (e.track !== "smallcaps" || (e.type !== "story_page" && e.type !== "tricky_word")) continue;
    const k = `${e.session_id}|${e.story_id}`;
    if (!by.has(k)) by.set(k, { start: e.ts, last: e.ts, story: e.story_id, pages: 0, taps: 0, firstPage: null, lastPage: null });
    const r = by.get(k);
    if (e.type === "tricky_word") { r.taps += 1; continue; }
    r.pages += 1;
    r.firstPage ??= e.ts;
    r.lastPage = e.ts;
  }
  return [...by.values()].filter((r) => r.pages > 0).map((r) => {
    const seconds = Math.round((Date.parse(r.lastPage) - Date.parse(r.firstPage)) / 1000);
    return { date: r.start.slice(0, 10), story: r.story, pages: r.pages, seconds,
      secPerPage: r.pages > 1 ? seconds / (r.pages - 1) : null, taps: r.taps, tapsPer10: (r.taps / r.pages) * 10 };
  });
}

/** Reject a track the events cannot carry (loud: a typo must not read as "no data"). */
function checkTrack(track) {
  if (track !== "smallcaps" && track !== "lowercase") throw new Error(`stats: track must be "smallcaps" or "lowercase", got ${JSON.stringify(track)}`);
}

/** Word Blocks in one case: independent-correct share of the last n words ({n, correct, share}); null if none. */
export function wordAccuracy(events, n = 20, track = "smallcaps") {
  checkTrack(track);
  const last = events.filter((e) => e.type === "word" && e.track === track).slice(-n);
  if (last.length === 0) return null;
  const correct = last.filter((e) => e.result === "correct").length;
  return { n: last.length, correct, share: correct / last.length };
}

/** Per-session Word Blocks accuracy (independent-correct share) in one case, in session order, for a trend line. */
export function wordTrend(events, track = "smallcaps") {
  checkTrack(track);
  const by = new Map();
  for (const e of events) {
    if (e.type !== "word" || e.track !== track) continue;
    const s = by.get(e.session_id) ?? { n: 0, c: 0 };
    s.n += 1;
    s.c += e.result === "correct" ? 1 : 0;
    by.set(e.session_id, s);
  }
  return [...by.values()].map((s) => s.c / s.n);
}

/**
 * Swap-in fluency per percent, ascending: pages, seconds per page (sum of first-to-last tap seconds over
 * sum of (pages - 1), per session+story pass) and tricky taps per 10 pages (taps / pages * 10).
 */
export function swapByPercent(events) {
  const passes = new Map();
  for (const e of events) {
    if (e.type !== "swap_page" && !(e.type === "tricky_word" && e.percent !== undefined)) continue;
    const k = `${e.session_id}|${e.story_id}|${e.percent}`;
    const r = passes.get(k) ?? { percent: e.percent, pages: 0, taps: 0, first: null, last: null };
    passes.set(k, r);
    if (e.type === "tricky_word") { r.taps += 1; continue; }
    r.pages += 1;
    r.first ??= e.ts;
    r.last = e.ts;
  }
  const by = new Map();
  for (const r of passes.values()) {
    if (r.pages === 0) continue;
    const a = by.get(r.percent) ?? { percent: r.percent, pages: 0, taps: 0, seconds: 0, gaps: 0 };
    a.pages += r.pages;
    a.taps += r.taps;
    a.seconds += (Date.parse(r.last) - Date.parse(r.first)) / 1000;
    a.gaps += r.pages - 1;
    by.set(r.percent, a);
  }
  return [...by.values()].sort((x, y) => x.percent - y.percent).map((a) => ({
    percent: a.percent, pages: a.pages, secPerPage: a.gaps > 0 ? a.seconds / a.gaps : null, tapsPer10: (a.taps / a.pages) * 10 }));
}

/**
 * Crafting Table numbers for the dashboard's "Crafting" line: total crafts, how many needed help (a wrong block
 * first), and per-word counts, most crafted first. Returns null when there are no craft events.
 */
export function craftStats(events) {
  const crafts = events.filter((e) => e.type === "craft");
  if (crafts.length === 0) return null;
  const by = new Map();
  for (const e of crafts) {
    const w = by.get(e.item) ?? { word: e.item, n: 0, assisted: 0 };
    w.n += 1;
    w.assisted += e.result === "assisted" ? 1 : 0;
    by.set(e.item, w);
  }
  const assisted = crafts.filter((e) => e.result === "assisted").length;
  return { total: crafts.length, assisted, independentShare: (crafts.length - assisted) / crafts.length,
    words: [...by.values()].sort((a, b) => b.n - a.n || a.word.localeCompare(b.word)) };
}

/** Mirror Letters numbers for the dashboard: total items, how many were right first try, per target letter. null if none. */
export function mirrorStats(events) {
  const ms = events.filter((e) => e.type === "mirror");
  if (ms.length === 0) return null;
  const by = new Map();
  for (const e of ms) {
    const l = by.get(e.item) ?? { letter: e.item, n: 0, correct: 0 };
    l.n += 1;
    l.correct += e.result === "correct" ? 1 : 0;
    by.set(e.item, l);
  }
  const correct = ms.filter((e) => e.result === "correct").length;
  return { total: ms.length, correct, share: correct / ms.length, letters: [...by.values()].sort((a, b) => a.letter.localeCompare(b.letter)) };
}

/** Hidden Zeros numbers for the dashboard: total numbers, how many were right first try, per level and per mode. null if none. */
export function placeStats(events) {
  const ps = events.filter((e) => e.type === "place");
  if (ps.length === 0) return null;
  const tally = (key, of) => {
    const by = new Map();
    for (const e of ps) {
      const k = of(e);
      const l = by.get(k) ?? { [key]: k, n: 0, correct: 0 };
      l.n += 1;
      l.correct += e.result === "correct" ? 1 : 0;
      by.set(k, l);
    }
    return by;
  };
  const correct = ps.filter((e) => e.result === "correct").length;
  return {
    total: ps.length, correct, share: correct / ps.length,
    levels: [...tally("level", (e) => e.level ?? 1).values()].sort((a, b) => a.level - b.level), // a missing level counts as 1
    modes: [...tally("mode", (e) => e.mode).values()].sort((a, b) => a.mode.localeCompare(b.mode)),
  };
}

/** Blend Builder numbers for the dashboard: total items, how many were right first try, per level and per blend (the missing blend,
 *  capitals). null if none. */
export function blendStats(events) {
  const bs = events.filter((e) => e.type === "blend");
  if (bs.length === 0) return null;
  const tally = (key, of) => {
    const by = new Map();
    for (const e of bs) {
      const k = of(e);
      const l = by.get(k) ?? { [key]: k, n: 0, correct: 0 };
      l.n += 1;
      l.correct += e.result === "correct" ? 1 : 0;
      by.set(k, l);
    }
    return [...by.values()];
  };
  const correct = bs.filter((e) => e.result === "correct").length;
  return {
    total: bs.length, correct, share: correct / bs.length,
    levels: tally("level", (e) => e.level ?? 1).sort((a, b) => a.level - b.level), // a missing level counts as 1
    blends: tally("blend", (e) => e.blend).sort((a, b) => a.blend.localeCompare(b.blend)),
  };
}

/** The vowel (A, O or U) of a Vowel Swap word: its only vowel letter. Throws if there is none (a bad event). */
const vowelOf = (word) => {
  const m = /[AEIOU]/.exec(word);
  if (!m) throw new Error(`vowels event: no vowel in item ${JSON.stringify(word)}`);
  return m[0];
};

/** Vowel Swap numbers for the dashboard: total items, how many were right first try, per level, per mode and per vowel of the item
 *  (A, O, U). null if none. */
export function vowelsStats(events) {
  const vs = events.filter((e) => e.type === "vowels");
  if (vs.length === 0) return null;
  const tally = (key, of) => {
    const by = new Map();
    for (const e of vs) {
      const k = of(e);
      const l = by.get(k) ?? { [key]: k, n: 0, correct: 0 };
      l.n += 1;
      l.correct += e.result === "correct" ? 1 : 0;
      by.set(k, l);
    }
    return [...by.values()];
  };
  const correct = vs.filter((e) => e.result === "correct").length;
  return {
    total: vs.length, correct, share: correct / vs.length,
    levels: tally("level", (e) => e.level ?? 1).sort((a, b) => a.level - b.level), // a missing level counts as 1
    modes: tally("mode", (e) => e.mode).sort((a, b) => a.mode.localeCompare(b.mode)),
    vowels: tally("vowel", (e) => vowelOf(e.item)).sort((a, b) => a.vowel.localeCompare(b.vowel)),
  };
}

/** Magic E numbers for the dashboard: total words, how many were right first try, per level, per mode and per vowel
 *  (the vowel is the first A, I, O or U in the item; the e is never the vowel, there are no e_e pairs). null if none. */
export function magiceStats(events) {
  const ms = events.filter((e) => e.type === "magice");
  if (ms.length === 0) return null;
  const tally = (key, of) => {
    const by = new Map();
    for (const e of ms) {
      const k = of(e);
      const l = by.get(k) ?? { [key]: k, n: 0, correct: 0 };
      l.n += 1;
      l.correct += e.result === "correct" ? 1 : 0;
      by.set(k, l);
    }
    return [...by.values()];
  };
  const vowelOf = (item) => [...item].find((c) => "AIOU".includes(c)) ?? "?";
  const correct = ms.filter((e) => e.result === "correct").length;
  return {
    total: ms.length, correct, share: correct / ms.length,
    levels: tally("level", (e) => e.level ?? 1).sort((a, b) => a.level - b.level), // a missing level counts as 1
    modes: tally("mode", (e) => e.mode).sort((a, b) => a.mode.localeCompare(b.mode)),
    vowels: tally("vowel", (e) => vowelOf(e.item)).sort((a, b) => a.vowel.localeCompare(b.vowel)),
  };
}

/** Minecart Math numbers for the dashboard: total problems, how many were right first try, per level. null if none. */
export function mathStats(events) {
  const ms = events.filter((e) => e.type === "math");
  if (ms.length === 0) return null;
  const by = new Map();
  for (const e of ms) {
    const level = e.level ?? 1; // a missing level counts as 1, like the level rule
    const l = by.get(level) ?? { level, n: 0, correct: 0 };
    l.n += 1;
    l.correct += e.result === "correct" ? 1 : 0;
    by.set(level, l);
  }
  const correct = ms.filter((e) => e.result === "correct").length;
  return { total: ms.length, correct, share: correct / ms.length, levels: [...by.values()].sort((a, b) => a.level - b.level) };
}

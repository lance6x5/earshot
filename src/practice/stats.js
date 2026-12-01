/* Earshot · © 2026 Silverlight DevTech. All rights reserved. */
// @ts-check
// Progress: accuracy per item, what each item gets mistaken for (the
// confusion matrix), streaks and sessions. Plain data, so it can be saved
// as JSON and tested without a browser.

/** @typedef {import("./questions.js").ExerciseId} ExerciseId */
/** @typedef {{ asked: number, correct: number }} Tally */
/** @typedef {{ id: string, exercise: string, start: string, end: string, asked: number, correct: number }} Session */
/**
 * @typedef {{
 *   format: 1,
 *   items: Record<string, Record<string, Tally>>,
 *   confusion: Record<string, Record<string, Record<string, number>>>,
 *   streak: { current: number, best: number },
 *   sessions: Session[],
 *   recent: { exercise: string, item: string, correct: boolean }[],
 * }} Stats
 */

export const MAX_SESSIONS = 300;
const MAX_RECENT = 50;

/** @returns {Stats} */
export function emptyStats() {
  return { format: 1, items: {}, confusion: {}, streak: { current: 0, best: 0 }, sessions: [], recent: [] };
}

/** @param {Stats} stats @param {string} exercise @param {string} at ISO time @returns {Session} */
export function startSession(stats, exercise, at) {
  const session = { id: `${at}-${stats.sessions.length}`, exercise, start: at, end: at, asked: 0, correct: 0 };
  stats.sessions.push(session);
  if (stats.sessions.length > MAX_SESSIONS) stats.sessions.splice(0, stats.sessions.length - MAX_SESSIONS);
  return session;
}

/**
 * Record one answer. `answered` is the item the learner chose (for melody,
 * the item itself when right, "miss" when wrong).
 * @param {Stats} stats
 * @param {{ exercise: string, item: string, answered: string, correct: boolean, at: string, sessionId?: string }} a
 */
export function recordAnswer(stats, a) {
  const items = (stats.items[a.exercise] ??= {});
  const t = (items[a.item] ??= { asked: 0, correct: 0 });
  t.asked++;
  if (a.correct) t.correct++;
  const row = ((stats.confusion[a.exercise] ??= {})[a.item] ??= {});
  row[a.answered] = (row[a.answered] ?? 0) + 1;
  stats.streak.current = a.correct ? stats.streak.current + 1 : 0;
  stats.streak.best = Math.max(stats.streak.best, stats.streak.current);
  stats.recent.push({ exercise: a.exercise, item: a.item, correct: a.correct });
  if (stats.recent.length > MAX_RECENT) stats.recent.splice(0, stats.recent.length - MAX_RECENT);
  const session = a.sessionId ? stats.sessions.find((s) => s.id === a.sessionId) : undefined;
  if (session) {
    session.asked++;
    if (a.correct) session.correct++;
    session.end = a.at;
  }
  return stats;
}

/** Items missed among the last `n` answers of an exercise. @param {Stats} stats @param {string} exercise @param {number} [n] */
export function recentMisses(stats, exercise, n = 10) {
  return new Set(stats.recent.filter((r) => r.exercise === exercise).slice(-n).filter((r) => !r.correct).map((r) => r.item));
}

/** @param {Stats} stats @param {string} exercise @param {string[]} ids */
export function accuracyRows(stats, exercise, ids) {
  const items = stats.items[exercise] ?? {};
  return ids.map((id) => {
    const t = items[id] ?? { asked: 0, correct: 0 };
    return { id, asked: t.asked, correct: t.correct, accuracy: t.asked ? t.correct / t.asked : null };
  });
}

/**
 * Rows = what was played, columns = what was answered, over the given ids.
 * @param {Stats} stats @param {string} exercise @param {string[]} ids
 * @returns {{ ids: string[], counts: number[][], rowTotals: number[] }}
 */
export function confusionMatrix(stats, exercise, ids) {
  const conf = stats.confusion[exercise] ?? {};
  const counts = ids.map((a) => ids.map((b) => conf[a]?.[b] ?? 0));
  const rowTotals = ids.map((a) => Object.values(conf[a] ?? {}).reduce((x, y) => x + y, 0));
  return { ids, counts, rowTotals };
}

/**
 * The most common mix-ups, most frequent first.
 * @param {Stats} stats @param {string} exercise @param {number} [limit]
 */
export function topConfusions(stats, exercise, limit = 5) {
  const conf = stats.confusion[exercise] ?? {};
  /** @type {{ asked: string, answered: string, count: number, rate: number }[]} */
  const out = [];
  for (const [asked, row] of Object.entries(conf)) {
    const total = Object.values(row).reduce((x, y) => x + y, 0);
    for (const [answered, count] of Object.entries(row)) {
      if (answered !== asked && answered !== "miss") out.push({ asked, answered, count, rate: count / total });
    }
  }
  return out.sort((a, b) => b.count - a.count || b.rate - a.rate).slice(0, limit);
}

/** Totals over every item of an exercise (or all exercises). @param {Stats} stats @param {string} [exercise] */
export function totals(stats, exercise) {
  let asked = 0;
  let correct = 0;
  for (const [ex, items] of Object.entries(stats.items)) {
    if (exercise && ex !== exercise) continue;
    for (const t of Object.values(items)) {
      asked += t.asked;
      correct += t.correct;
    }
  }
  return { asked, correct, accuracy: asked ? correct / asked : null };
}

/** Sessions with at least one answer, oldest first. @param {Stats} stats @param {number} [limit] @param {string} [exercise] */
export function sessionSeries(stats, limit = 30, exercise) {
  return stats.sessions
    .filter((s) => s.asked > 0 && (!exercise || s.exercise === exercise))
    .slice(-limit)
    .map((s) => ({ id: s.id, exercise: s.exercise, start: s.start, asked: s.asked, correct: s.correct, accuracy: s.correct / s.asked }));
}

/** @param {unknown} v */
const isCount = (v) => typeof v === "number" && Number.isInteger(v) && v >= 0;

/**
 * Check data read from storage or an imported file; throws a readable
 * error if it isn't Earshot progress.
 * @param {unknown} data @returns {Stats}
 */
export function validateStats(data) {
  const fail = (/** @type {string} */ why) => { throw new Error(`This isn't Earshot progress data (${why}).`); };
  if (!data || typeof data !== "object") fail("not an object");
  const d = /** @type {any} */ (data);
  if (d.format !== 1) fail("unknown format");
  for (const key of ["items", "confusion", "streak"]) if (!d[key] || typeof d[key] !== "object") fail(`no ${key}`);
  if (!Array.isArray(d.sessions)) fail("no sessions");
  for (const items of Object.values(d.items)) {
    for (const t of Object.values(/** @type {object} */ (items))) {
      if (!isCount(t?.asked) || !isCount(t?.correct) || t.correct > t.asked) fail("bad item counts");
    }
  }
  for (const rows of Object.values(d.confusion)) {
    for (const row of Object.values(/** @type {object} */ (rows))) {
      for (const n of Object.values(/** @type {object} */ (row))) if (!isCount(n)) fail("bad confusion counts");
    }
  }
  if (!isCount(d.streak.current) || !isCount(d.streak.best)) fail("bad streak");
  for (const s of d.sessions) {
    if (typeof s?.id !== "string" || typeof s.exercise !== "string" || !isCount(s.asked) || !isCount(s.correct)) fail("bad session");
  }
  return { format: 1, items: d.items, confusion: d.confusion, streak: d.streak, sessions: d.sessions, recent: Array.isArray(d.recent) ? d.recent : [] };
}

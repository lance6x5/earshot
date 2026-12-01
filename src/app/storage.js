/* Earshot · © 2026 Silverlight DevTech. All rights reserved. */
// @ts-check
// Saved on this device only (localStorage). Export and import as JSON files.
import { emptyStats, validateStats } from "../practice/stats.js";
import { defaultPracticeSettings } from "../practice/questions.js";
import { VERSION } from "../version.js";

/** @typedef {import("../practice/stats.js").Stats} Stats */
/** @typedef {import("../practice/questions.js").PracticeSettings} PracticeSettings */
/**
 * @typedef {{
 *   volume: number, a4: number, voice: import("../audio/synth.js").VoiceId,
 *   exercise: import("../practice/questions.js").ExerciseId,
 *   practice: PracticeSettings,
 * }} Settings
 */

const KEY = "earshot.v1";

/** @returns {Settings} */
export function defaultSettings() {
  return { volume: 0.8, a4: 440, voice: "epiano", exercise: "intervals", practice: defaultPracticeSettings() };
}

/**
 * Merge saved settings over the defaults, keeping only known, valid values.
 * @param {any} saved @returns {Settings}
 */
export function sanitizeSettings(saved) {
  const d = defaultSettings();
  if (!saved || typeof saved !== "object") return d;
  const num = (/** @type {any} */ v, /** @type {number} */ lo, /** @type {number} */ hi, /** @type {number} */ def) =>
    typeof v === "number" && v >= lo && v <= hi ? v : def;
  const strs = (/** @type {any} */ v, /** @type {string[]} */ def) =>
    Array.isArray(v) && v.every((x) => typeof x === "string") ? v : def;
  const p = saved.practice ?? {};
  return {
    volume: num(saved.volume, 0, 1, d.volume),
    a4: [440, 432, 442].includes(saved.a4) ? saved.a4 : d.a4,
    voice: saved.voice === "piano" ? "piano" : "epiano",
    exercise: ["intervals", "chords", "scales", "melody"].includes(saved.exercise) ? saved.exercise : d.exercise,
    practice: {
      adaptive: typeof p.adaptive === "boolean" ? p.adaptive : true,
      intervals: {
        items: strs(p.intervals?.items, d.practice.intervals.items),
        directions: /** @type {any} */ (strs(p.intervals?.directions, d.practice.intervals.directions)),
      },
      chords: { items: strs(p.chords?.items, d.practice.chords.items), inversions: Boolean(p.chords?.inversions) },
      scales: { items: strs(p.scales?.items, d.practice.scales.items), descending: Boolean(p.scales?.descending) },
      melody: {
        lengths: Array.isArray(p.melody?.lengths) && p.melody.lengths.every((/** @type {any} */ l) => l === 3 || l === 4)
          ? p.melody.lengths : d.practice.melody.lengths,
      },
    },
  };
}

/** @returns {{ settings: Settings, stats: Stats }} */
export function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const data = JSON.parse(raw);
      let stats;
      try { stats = validateStats(data.stats); } catch { stats = emptyStats(); }
      return { settings: sanitizeSettings(data.settings), stats };
    }
  } catch {
    // Storage blocked or corrupt: start fresh, in memory.
  }
  return { settings: defaultSettings(), stats: emptyStats() };
}

/** @param {Settings} settings @param {Stats} stats */
export function save(settings, stats) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ settings, stats }));
    return true;
  } catch {
    return false;
  }
}

export function clearAll() {
  try { localStorage.removeItem(KEY); } catch { /* nothing saved */ }
}

/** The export file's contents. @param {Settings} settings @param {Stats} stats @param {Date} [now] */
export function exportData(settings, stats, now = new Date()) {
  return { app: "earshot", version: VERSION, exported: now.toISOString(), settings, stats };
}

/** Parse an export file. Throws a readable error. @param {string} text */
export function parseImport(text) {
  let data;
  try { data = JSON.parse(text); } catch { throw new Error("That file isn't valid JSON."); }
  if (!data || data.app !== "earshot") throw new Error("That file wasn't exported from Earshot.");
  return { settings: sanitizeSettings(data.settings), stats: validateStats(data.stats) };
}

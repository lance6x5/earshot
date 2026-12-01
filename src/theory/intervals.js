/* Earshot · © 2026 Silverlight DevTech. All rights reserved. */
// @ts-check
// Intervals as (number, semitones) pairs, so that spelling comes out right:
// C up a minor 3rd is E♭, never D♯.
import { midiOf, stepOf, LETTER_PC } from "./notes.js";

/** @typedef {import("./notes.js").Note} Note */
/** @typedef {{ number: number, semitones: number }} IntervalSpec  number 1 = unison, 8 = octave */

/** Semitones of the major/perfect interval for each simple number. */
const BASE = [0, 0, 2, 4, 5, 7, 9, 11, 12];
const PERFECT = new Set([1, 4, 5, 8]);

/** @param {number} number @returns {number} */
function baseSemitones(number) {
  if (number <= 8) return BASE[number];
  return 12 + baseSemitones(number - 7);
}
/** @param {number} number */
function isPerfectClass(number) {
  return PERFECT.has(((number - 1) % 7) + 1);
}

/**
 * Parse "m3", "P5", "A4", "d7", "M9", "AA4", "dd5".
 * @param {string} short @returns {IntervalSpec}
 */
export function parseInterval(short) {
  const m = /^(P|M|m|A+|d+)(\d+)$/.exec(short);
  if (!m) throw new Error(`Not an interval: ${short}`);
  const q = m[1];
  const number = Number(m[2]);
  const base = baseSemitones(number);
  const perfect = isPerfectClass(number);
  let semitones;
  if (q === "P") {
    if (!perfect) throw new Error(`No perfect ${number}`);
    semitones = base;
  } else if (q === "M" || q === "m") {
    if (perfect) throw new Error(`No major/minor ${number}`);
    semitones = q === "M" ? base : base - 1;
  } else if (q[0] === "A") {
    semitones = base + q.length;
  } else {
    semitones = base - q.length - (perfect ? 0 : 1);
  }
  return { number, semitones };
}

/** The quality letters for an interval: "P", "M", "m", "A", "d", "AA", "dd". @param {IntervalSpec} iv */
export function qualityOf(iv) {
  const diff = iv.semitones - baseSemitones(iv.number);
  if (isPerfectClass(iv.number)) {
    if (diff === 0) return "P";
    return diff > 0 ? "A".repeat(diff) : "d".repeat(-diff);
  }
  if (diff === 0) return "M";
  if (diff === -1) return "m";
  return diff > 0 ? "A".repeat(diff) : "d".repeat(-diff - 1);
}

/** "m3", "P5". @param {IntervalSpec} iv */
export function shortName(iv) {
  return qualityOf(iv) + iv.number;
}

const ORDINALS = ["", "unison", "2nd", "3rd", "4th", "5th", "6th", "7th", "octave", "9th", "10th", "11th", "12th", "13th", "14th", "double octave"];
const QUALITY_WORDS = /** @type {Record<string,string>} */ ({ P: "perfect", M: "major", m: "minor", A: "augmented", d: "diminished", AA: "doubly augmented", dd: "doubly diminished" });

/** "minor 3rd", "perfect 5th", "augmented 4th". @param {IntervalSpec} iv */
export function longName(iv) {
  return `${QUALITY_WORDS[qualityOf(iv)]} ${ORDINALS[iv.number] ?? iv.number + "th"}`;
}

/**
 * Move a note by an interval, up (direction 1) or down (-1), keeping the
 * spelling that the interval number implies.
 * @param {Note} note @param {IntervalSpec | string} interval @param {1 | -1} [direction]
 * @returns {Note}
 */
export function transpose(note, interval, direction = 1) {
  const iv = typeof interval === "string" ? parseInterval(interval) : interval;
  const targetStep = stepOf(note) + direction * (iv.number - 1);
  const letter = ((targetStep % 7) + 7) % 7;
  const octave = Math.floor(targetStep / 7);
  const midi = midiOf(note) + direction * iv.semitones;
  const acc = midi - (12 * (octave + 1) + LETTER_PC[letter]);
  if (Math.abs(acc) > 2) throw new Error("Needs more than a double accidental");
  return { letter, acc, octave };
}

/**
 * The interval from a up to b (b may be below a: then it's measured downward).
 * @param {Note} a @param {Note} b @returns {IntervalSpec}
 */
export function intervalBetween(a, b) {
  const steps = stepOf(b) - stepOf(a);
  const semis = midiOf(b) - midiOf(a);
  const sign = steps < 0 || (steps === 0 && semis < 0) ? -1 : 1;
  return { number: Math.abs(steps) + 1, semitones: sign * semis };
}

/**
 * The intervals practiced by ear: the simple intervals within an octave.
 * The tritone is spelled as an augmented 4th.
 */
export const EAR_INTERVALS = [
  { id: "m2", name: "Minor 2nd", spec: "m2" },
  { id: "M2", name: "Major 2nd", spec: "M2" },
  { id: "m3", name: "Minor 3rd", spec: "m3" },
  { id: "M3", name: "Major 3rd", spec: "M3" },
  { id: "P4", name: "Perfect 4th", spec: "P4" },
  { id: "TT", name: "Tritone", spec: "A4" },
  { id: "P5", name: "Perfect 5th", spec: "P5" },
  { id: "m6", name: "Minor 6th", spec: "m6" },
  { id: "M6", name: "Major 6th", spec: "M6" },
  { id: "m7", name: "Minor 7th", spec: "m7" },
  { id: "M7", name: "Major 7th", spec: "M7" },
  { id: "P8", name: "Octave", spec: "P8" },
].map((i) => ({ ...i, semitones: parseInterval(i.spec).semitones }));

export const DEFAULT_INTERVALS = ["m3", "M3", "P4", "P5", "M6", "P8"];

/** @param {string} id */
export function earInterval(id) {
  const iv = EAR_INTERVALS.find((i) => i.id === id);
  if (!iv) throw new Error(`Unknown interval ${id}`);
  return iv;
}

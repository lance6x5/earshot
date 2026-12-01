/* Earshot · © 2026 Silverlight DevTech. All rights reserved. */
// @ts-check
// Scales and modes. Each degree uses the next letter name, so every scale
// is spelled with seven different letters (F major has B♭, not A♯).
import { transpose, parseInterval } from "./intervals.js";

/** @typedef {import("./notes.js").Note} Note */

export const SCALES = [
  { id: "major", name: "Major (Ionian)", intervals: ["P1", "M2", "M3", "P4", "P5", "M6", "M7", "P8"] },
  { id: "natMinor", name: "Natural minor (Aeolian)", intervals: ["P1", "M2", "m3", "P4", "P5", "m6", "m7", "P8"] },
  { id: "harmMinor", name: "Harmonic minor", intervals: ["P1", "M2", "m3", "P4", "P5", "m6", "M7", "P8"] },
  { id: "melMinor", name: "Melodic minor", intervals: ["P1", "M2", "m3", "P4", "P5", "M6", "M7", "P8"] },
  { id: "dorian", name: "Dorian", intervals: ["P1", "M2", "m3", "P4", "P5", "M6", "m7", "P8"] },
  { id: "phrygian", name: "Phrygian", intervals: ["P1", "m2", "m3", "P4", "P5", "m6", "m7", "P8"] },
  { id: "lydian", name: "Lydian", intervals: ["P1", "M2", "M3", "A4", "P5", "M6", "M7", "P8"] },
  { id: "mixolydian", name: "Mixolydian", intervals: ["P1", "M2", "M3", "P4", "P5", "M6", "m7", "P8"] },
  { id: "locrian", name: "Locrian", intervals: ["P1", "m2", "m3", "P4", "d5", "m6", "m7", "P8"] },
];

export const DEFAULT_SCALES = ["major", "natMinor", "harmMinor", "melMinor"];

/** @param {string} id */
export function scaleType(id) {
  const s = SCALES.find((x) => x.id === id);
  if (!s) throw new Error(`Unknown scale ${id}`);
  return s;
}

/** The scale from tonic up to the octave (8 notes). @param {Note} tonic @param {string} id @returns {Note[]} */
export function buildScale(tonic, id) {
  return scaleType(id).intervals.map((iv) => transpose(tonic, iv));
}

/** Semitone steps between neighbours, e.g. major = 2 2 1 2 2 2 1. @param {string} id */
export function stepPattern(id) {
  const semis = scaleType(id).intervals.map((iv) => parseInterval(iv).semitones);
  return semis.slice(1).map((s, i) => s - semis[i]);
}

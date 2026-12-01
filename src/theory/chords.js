/* Earshot · © 2026 Silverlight DevTech. All rights reserved. */
// @ts-check
// Chord qualities, built by stacking spelled intervals on a root.
import { transpose } from "./intervals.js";
import { midiOf } from "./notes.js";

/** @typedef {import("./notes.js").Note} Note */

export const CHORDS = [
  { id: "maj", name: "Major", symbol: "", intervals: ["P1", "M3", "P5"] },
  { id: "min", name: "Minor", symbol: "m", intervals: ["P1", "m3", "P5"] },
  { id: "dim", name: "Diminished", symbol: "°", intervals: ["P1", "m3", "d5"] },
  { id: "aug", name: "Augmented", symbol: "+", intervals: ["P1", "M3", "A5"] },
  { id: "maj7", name: "Major 7th", symbol: "maj7", intervals: ["P1", "M3", "P5", "M7"] },
  { id: "dom7", name: "Dominant 7th", symbol: "7", intervals: ["P1", "M3", "P5", "m7"] },
  { id: "min7", name: "Minor 7th", symbol: "m7", intervals: ["P1", "m3", "P5", "m7"] },
  { id: "m7b5", name: "Half-diminished 7th", symbol: "ø7", intervals: ["P1", "m3", "d5", "m7"] },
  { id: "dim7", name: "Diminished 7th", symbol: "°7", intervals: ["P1", "m3", "d5", "d7"] },
];

export const DEFAULT_CHORDS = ["maj", "min", "dim", "aug"];

/** @param {string} id */
export function chordType(id) {
  const c = CHORDS.find((x) => x.id === id);
  if (!c) throw new Error(`Unknown chord ${id}`);
  return c;
}

/**
 * The notes of a chord, lowest first. Inversion n moves the n lowest notes
 * up an octave (1 = first inversion: the 3rd in the bass).
 * @param {Note} root @param {string} typeId @param {number} [inversion]
 * @returns {Note[]}
 */
export function buildChord(root, typeId, inversion = 0) {
  const type = chordType(typeId);
  if (inversion < 0 || inversion >= type.intervals.length) throw new Error(`No inversion ${inversion} for ${typeId}`);
  const notes = type.intervals.map((iv) => transpose(root, iv));
  for (let i = 0; i < inversion; i++) {
    const low = /** @type {Note} */ (notes.shift());
    notes.push({ ...low, octave: low.octave + 1 });
  }
  return notes;
}

/** Which inversion a voicing is in, from its bass note. @param {Note[]} notes @param {Note} root @param {string} typeId */
export function inversionOf(notes, root, typeId) {
  const type = chordType(typeId);
  const lowest = notes.reduce((a, b) => (midiOf(b) < midiOf(a) ? b : a));
  const pcs = type.intervals.map((iv) => transpose(root, iv)).map((n) => n.letter);
  return pcs.indexOf(lowest.letter);
}

export const INVERSION_NAMES = ["root position", "1st inversion", "2nd inversion", "3rd inversion"];

/* Earshot · © 2026 Silverlight DevTech. All rights reserved. */
// @ts-check
// Spelled notes, MIDI numbers and frequencies (12-tone equal temperament).

/** @typedef {{ letter: number, acc: number, octave: number }} Note  letter 0..6 = C..B, acc -2..2 */

export const LETTERS = ["C", "D", "E", "F", "G", "A", "B"];
/** Semitones above C for each natural letter. */
export const LETTER_PC = [0, 2, 4, 5, 7, 9, 11];
export const TUNINGS = [440, 432, 442];

/**
 * Parse "C4", "F#3", "Bb5", "Ebb4", "Fx4" or "C##4" (also ♯ ♭ 𝄪 𝄫).
 * @param {string} text
 * @returns {Note}
 */
export function parseNote(text) {
  const t = text.trim().replace(/♯/g, "#").replace(/♭/g, "b").replace(/𝄪/g, "##").replace(/𝄫/g, "bb").replace(/x/g, "##");
  const m = /^([A-Ga-g])(#{0,2}|b{0,2})(-?\d+)$/.exec(t);
  if (!m) throw new Error(`Not a note: ${text}`);
  const letter = LETTERS.indexOf(m[1].toUpperCase());
  const acc = m[2].startsWith("#") ? m[2].length : -m[2].length;
  return { letter, acc, octave: Number(m[3]) };
}

/** @param {Note} n */
export function midiOf(n) {
  return 12 * (n.octave + 1) + LETTER_PC[n.letter] + n.acc;
}

/** Diatonic position: one step per letter name (C4 = 28). @param {Note} n */
export function stepOf(n) {
  return n.octave * 7 + n.letter;
}

/** @param {number} midi @param {number} [a4] */
export function frequencyOf(midi, a4 = 440) {
  return a4 * Math.pow(2, (midi - 69) / 12);
}

/** Nearest MIDI number to a frequency. @param {number} hz @param {number} [a4] */
export function midiOfFrequency(hz, a4 = 440) {
  return Math.round(69 + 12 * Math.log2(hz / a4));
}

const ASCII_ACC = { "-2": "bb", "-1": "b", "0": "", "1": "#", "2": "##" };
const PRETTY_ACC = { "-2": "𝄫", "-1": "♭", "0": "", "1": "♯", "2": "𝄪" };

/** "C#4" style. @param {Note} n @param {{ octave?: boolean }} [o] */
export function noteName(n, { octave = true } = {}) {
  return LETTERS[n.letter] + /** @type {Record<string,string>} */ (ASCII_ACC)[String(n.acc)] + (octave ? n.octave : "");
}

/** "C♯4" style, for display. @param {Note} n @param {{ octave?: boolean }} [o] */
export function prettyName(n, { octave = true } = {}) {
  return LETTERS[n.letter] + /** @type {Record<string,string>} */ (PRETTY_ACC)[String(n.acc)] + (octave ? n.octave : "");
}

/** Words for screen readers: "C sharp 4". @param {Note} n */
export function spokenName(n) {
  const words = { "-2": " double flat", "-1": " flat", "0": "", "1": " sharp", "2": " double sharp" };
  return `${LETTERS[n.letter]}${/** @type {Record<string,string>} */ (words)[String(n.acc)]} ${n.octave}`;
}

/**
 * The usual spelling of a MIDI number: naturals where possible, otherwise a
 * sharp or a flat.
 * @param {number} midi @param {{ flats?: boolean }} [o]
 * @returns {Note}
 */
export function spellMidi(midi, { flats = false } = {}) {
  const pc = ((midi % 12) + 12) % 12;
  let letter = LETTER_PC.indexOf(pc);
  let acc = 0;
  if (letter < 0) {
    if (flats) {
      letter = LETTER_PC.indexOf(pc + 1);
      acc = -1;
    } else {
      letter = LETTER_PC.indexOf(pc - 1);
      acc = 1;
    }
  }
  const octave = Math.floor((midi - LETTER_PC[letter] - acc) / 12) - 1;
  return { letter, acc, octave };
}

/**
 * Spell a MIDI number with a given letter, e.g. MIDI 61 on letter D = D♭.
 * Returns null if it would need more than a double accidental.
 * @param {number} midi @param {number} letter @returns {Note | null}
 */
export function spellWithLetter(midi, letter) {
  for (let octave = Math.floor(midi / 12) - 2; octave <= Math.floor(midi / 12); octave++) {
    const acc = midi - (12 * (octave + 1) + LETTER_PC[letter]);
    if (acc >= -2 && acc <= 2) return { letter, acc, octave };
  }
  return null;
}

/** Same pitch, possibly different names (C♯4 and D♭4). @param {Note} a @param {Note} b */
export function isEnharmonic(a, b) {
  return midiOf(a) === midiOf(b);
}

/** All spellings of a MIDI number with at most a double accidental. @param {number} midi */
export function enharmonicSpellings(midi) {
  /** @type {Note[]} */
  const out = [];
  for (let letter = 0; letter < 7; letter++) {
    const n = spellWithLetter(midi, letter);
    if (n) out.push(n);
  }
  return out.sort((a, b) => Math.abs(a.acc) - Math.abs(b.acc));
}

/** Major keys written with flats. */
const FLAT_TONICS = new Set(["F", "Bb", "Eb", "Ab", "Db", "Gb", "Cb"]);
/** Does this major key use flats in its key signature? @param {Note} tonic */
export function keyUsesFlats(tonic) {
  return FLAT_TONICS.has(noteName(tonic, { octave: false }));
}

/** Pitch-class names offered as roots: one comfortable spelling each. */
export const COMMON_ROOTS = ["C", "Db", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];

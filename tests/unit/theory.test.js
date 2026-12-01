/* Earshot · © 2026 Silverlight DevTech. All rights reserved. */
// Music theory: notes and frequencies, intervals, chords, scales, spelling.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  parseNote, midiOf, frequencyOf, midiOfFrequency, noteName, prettyName, spellMidi, spellWithLetter,
  isEnharmonic, enharmonicSpellings, keyUsesFlats, stepOf,
} from "../../src/theory/notes.js";
import { parseInterval, shortName, longName, transpose, intervalBetween, EAR_INTERVALS, qualityOf } from "../../src/theory/intervals.js";
import { buildChord, inversionOf, CHORDS } from "../../src/theory/chords.js";
import { buildScale, stepPattern, SCALES } from "../../src/theory/scales.js";

const names = (/** @type {any[]} */ notes) => notes.map((n) => noteName(n)).join(" ");
const close = (/** @type {number} */ a, /** @type {number} */ b, eps = 0.01) => assert.ok(Math.abs(a - b) < eps, `${a} ≉ ${b}`);

test("note names parse to MIDI numbers", () => {
  assert.equal(midiOf(parseNote("C4")), 60);
  assert.equal(midiOf(parseNote("A4")), 69);
  assert.equal(midiOf(parseNote("C#4")), 61);
  assert.equal(midiOf(parseNote("Db4")), 61);
  assert.equal(midiOf(parseNote("B#3")), 60);
  assert.equal(midiOf(parseNote("Cb4")), 59);
  assert.equal(midiOf(parseNote("F##4")), 67);
  assert.equal(midiOf(parseNote("Fx4")), 67);
  assert.equal(midiOf(parseNote("E♭♭4")), 62);
  assert.equal(midiOf(parseNote("A0")), 21);
  assert.equal(midiOf(parseNote("C8")), 108);
  assert.throws(() => parseNote("H4"));
  assert.throws(() => parseNote("C"));
});

test("frequency: equal temperament around A4", () => {
  close(frequencyOf(69), 440);
  close(frequencyOf(57), 220);
  close(frequencyOf(81), 880);
  close(frequencyOf(60), 261.6256);
  close(frequencyOf(61) / frequencyOf(60), Math.pow(2, 1 / 12), 1e-9);
  close(frequencyOf(69, 432), 432);
  close(frequencyOf(69, 442), 442);
  close(frequencyOf(60, 432), 256.8687);
  assert.equal(midiOfFrequency(440), 69);
  assert.equal(midiOfFrequency(261.63), 60);
  assert.equal(midiOfFrequency(432, 432), 69);
  for (let m = 21; m <= 108; m++) assert.equal(midiOfFrequency(frequencyOf(m)), m);
});

test("names round-trip and print with proper accidentals", () => {
  for (const t of ["C4", "F#3", "Bb5", "Ebb2", "G##6", "Cb4", "B#3"]) assert.equal(noteName(parseNote(t)), t);
  assert.equal(prettyName(parseNote("F#3")), "F♯3");
  assert.equal(prettyName(parseNote("Bb5"), { octave: false }), "B♭");
  assert.equal(prettyName(parseNote("G##4")), "G𝄪4");
  assert.equal(stepOf(parseNote("C4")), 28);
});

test("enharmonic spelling", () => {
  assert.equal(noteName(spellMidi(61)), "C#4");
  assert.equal(noteName(spellMidi(61, { flats: true })), "Db4");
  assert.equal(noteName(spellMidi(60)), "C4");
  assert.equal(noteName(spellMidi(70, { flats: true })), "Bb4");
  assert.equal(noteName(spellMidi(59)), "B3");
  assert.equal(noteName(/** @type {any} */ (spellWithLetter(60, 6))), "B#3");
  assert.equal(noteName(/** @type {any} */ (spellWithLetter(59, 0))), "Cb4");
  assert.equal(noteName(/** @type {any} */ (spellWithLetter(62, 2))), "Ebb4");
  assert.equal(spellWithLetter(60, 4), null, "C can't be spelled on G");
  assert.ok(isEnharmonic(parseNote("C#4"), parseNote("Db4")));
  assert.ok(isEnharmonic(parseNote("B#3"), parseNote("C4")));
  assert.ok(!isEnharmonic(parseNote("C#4"), parseNote("D4")));
  assert.deepEqual(enharmonicSpellings(61).map((n) => noteName(n)), ["C#4", "Db4", "B##3"]);
  assert.deepEqual(enharmonicSpellings(68).map((n) => noteName(n)), ["G#4", "Ab4"]);
  assert.ok(keyUsesFlats(parseNote("Bb4")));
  assert.ok(keyUsesFlats(parseNote("F4")));
  assert.ok(!keyUsesFlats(parseNote("G4")));
  assert.ok(!keyUsesFlats(parseNote("F#4")));
});

test("interval names and semitones", () => {
  const table = {
    P1: 0, m2: 1, M2: 2, m3: 3, M3: 4, P4: 5, A4: 6, d5: 6, P5: 7, A5: 8, m6: 8, M6: 9,
    d7: 9, m7: 10, M7: 11, P8: 12, A2: 3, d4: 4, m9: 13, M9: 14, P11: 17, AA4: 7, dd5: 5, d3: 2,
  };
  for (const [short, semis] of Object.entries(table)) {
    const iv = parseInterval(short);
    assert.equal(iv.semitones, semis, short);
    assert.equal(shortName(iv), short);
  }
  assert.equal(longName(parseInterval("m3")), "minor 3rd");
  assert.equal(longName(parseInterval("P5")), "perfect 5th");
  assert.equal(longName(parseInterval("A4")), "augmented 4th");
  assert.equal(longName(parseInterval("d7")), "diminished 7th");
  assert.equal(longName(parseInterval("P8")), "perfect octave");
  assert.equal(qualityOf({ number: 3, semitones: 3 }), "m");
  assert.throws(() => parseInterval("P3"));
  assert.throws(() => parseInterval("M5"));
  assert.throws(() => parseInterval("x3"));
  assert.deepEqual(EAR_INTERVALS.map((i) => i.semitones), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
});

test("transposing keeps the spelling the interval implies", () => {
  const C4 = parseNote("C4");
  assert.equal(noteName(transpose(C4, "m3")), "Eb4");
  assert.equal(noteName(transpose(C4, "A2")), "D#4");
  assert.equal(noteName(transpose(C4, "A4")), "F#4");
  assert.equal(noteName(transpose(C4, "d5")), "Gb4");
  assert.equal(noteName(transpose(C4, "P8")), "C5");
  assert.equal(noteName(transpose(parseNote("B3"), "m2")), "C4");
  assert.equal(noteName(transpose(parseNote("E4"), "M3", -1)), "C4");
  assert.equal(noteName(transpose(parseNote("C4"), "m3", -1)), "A3");
  assert.equal(noteName(transpose(parseNote("F#4"), "M3")), "A#4");
  assert.equal(noteName(transpose(parseNote("Db4"), "M7")), "C5");
  assert.equal(noteName(transpose(parseNote("Eb4"), "A5")), "B4");
  assert.equal(noteName(transpose(parseNote("G#4"), "A5")), "D##5");
  assert.throws(() => transpose(parseNote("C##4"), "A6"), /double accidental/);
});

test("the interval between two notes", () => {
  const iv = (/** @type {string} */ a, /** @type {string} */ b) => shortName(intervalBetween(parseNote(a), parseNote(b)));
  assert.equal(iv("C4", "G4"), "P5");
  assert.equal(iv("C4", "Eb4"), "m3");
  assert.equal(iv("C4", "D#4"), "A2");
  assert.equal(iv("E4", "Bb4"), "d5");
  assert.equal(iv("A3", "C4"), "m3");
  assert.equal(iv("C4", "C5"), "P8");
  assert.equal(iv("C4", "D5"), "M9");
  assert.equal(iv("G4", "C4"), "P5", "measured downward");
  assert.equal(iv("G4", "D4"), "P4", "measured downward");
  for (const e of EAR_INTERVALS) {
    for (const root of ["C4", "F#3", "Bb3", "Db4", "E4"]) {
      const top = transpose(parseNote(root), e.spec);
      assert.equal(midiOf(top) - midiOf(parseNote(root)), e.semitones);
      assert.equal(shortName(intervalBetween(parseNote(root), top)), e.spec);
    }
  }
});

test("chord construction", () => {
  const C4 = parseNote("C4");
  assert.equal(names(buildChord(C4, "maj")), "C4 E4 G4");
  assert.equal(names(buildChord(parseNote("D4"), "min")), "D4 F4 A4");
  assert.equal(names(buildChord(parseNote("B3"), "dim")), "B3 D4 F4");
  assert.equal(names(buildChord(C4, "aug")), "C4 E4 G#4");
  assert.equal(names(buildChord(parseNote("G3"), "dom7")), "G3 B3 D4 F4");
  assert.equal(names(buildChord(parseNote("F4"), "maj7")), "F4 A4 C5 E5");
  assert.equal(names(buildChord(parseNote("A3"), "min7")), "A3 C4 E4 G4");
  assert.equal(names(buildChord(parseNote("B3"), "m7b5")), "B3 D4 F4 A4");
  assert.equal(names(buildChord(C4, "dim7")), "C4 Eb4 Gb4 Bbb4");
  assert.equal(names(buildChord(parseNote("Eb4"), "maj")), "Eb4 G4 Bb4");
  assert.equal(names(buildChord(parseNote("F#3"), "min")), "F#3 A3 C#4");
  assert.equal(names(buildChord(parseNote("Ab3"), "dom7")), "Ab3 C4 Eb4 Gb4");
  // Semitone shapes from the root.
  const shape = (/** @type {string} */ id) => buildChord(C4, id).map((n) => midiOf(n) - 60);
  assert.deepEqual(shape("maj"), [0, 4, 7]);
  assert.deepEqual(shape("min"), [0, 3, 7]);
  assert.deepEqual(shape("dim"), [0, 3, 6]);
  assert.deepEqual(shape("aug"), [0, 4, 8]);
  assert.deepEqual(shape("dim7"), [0, 3, 6, 9]);
  assert.equal(CHORDS.length, 9);
});

test("chord inversions", () => {
  const C4 = parseNote("C4");
  assert.equal(names(buildChord(C4, "maj", 1)), "E4 G4 C5");
  assert.equal(names(buildChord(C4, "maj", 2)), "G4 C5 E5");
  assert.equal(names(buildChord(parseNote("G3"), "dom7", 3)), "F4 G4 B4 D5");
  assert.equal(inversionOf(buildChord(C4, "min", 0), C4, "min"), 0);
  assert.equal(inversionOf(buildChord(C4, "min", 1), C4, "min"), 1);
  assert.equal(inversionOf(buildChord(C4, "min", 2), C4, "min"), 2);
  assert.throws(() => buildChord(C4, "maj", 3));
  assert.throws(() => buildChord(C4, "nope"));
  // Inverting never changes the pitch classes, and the voicing rises.
  for (const c of CHORDS) {
    for (let inv = 0; inv < c.intervals.length; inv++) {
      const notes = buildChord(parseNote("D4"), c.id, inv);
      const midis = notes.map(midiOf);
      assert.deepEqual(midis.slice().sort((a, b) => a - b), midis, `${c.id} ${inv} ascending`);
      assert.deepEqual(new Set(midis.map((m) => m % 12)), new Set(buildChord(parseNote("D4"), c.id).map((n) => midiOf(n) % 12)));
    }
  }
});

test("scale and mode construction", () => {
  assert.equal(names(buildScale(parseNote("C4"), "major")), "C4 D4 E4 F4 G4 A4 B4 C5");
  assert.equal(names(buildScale(parseNote("F4"), "major")), "F4 G4 A4 Bb4 C5 D5 E5 F5");
  assert.equal(names(buildScale(parseNote("Eb4"), "major")), "Eb4 F4 G4 Ab4 Bb4 C5 D5 Eb5");
  assert.equal(names(buildScale(parseNote("A3"), "natMinor")), "A3 B3 C4 D4 E4 F4 G4 A4");
  assert.equal(names(buildScale(parseNote("A3"), "harmMinor")), "A3 B3 C4 D4 E4 F4 G#4 A4");
  assert.equal(names(buildScale(parseNote("A3"), "melMinor")), "A3 B3 C4 D4 E4 F#4 G#4 A4");
  assert.equal(names(buildScale(parseNote("G#3"), "harmMinor")), "G#3 A#3 B3 C#4 D#4 E4 F##4 G#4");
  assert.equal(names(buildScale(parseNote("D4"), "dorian")), "D4 E4 F4 G4 A4 B4 C5 D5");
  assert.equal(names(buildScale(parseNote("E4"), "phrygian")), "E4 F4 G4 A4 B4 C5 D5 E5");
  assert.equal(names(buildScale(parseNote("F4"), "lydian")), "F4 G4 A4 B4 C5 D5 E5 F5");
  assert.equal(names(buildScale(parseNote("G4"), "mixolydian")), "G4 A4 B4 C5 D5 E5 F5 G5");
  assert.equal(names(buildScale(parseNote("B3"), "locrian")), "B3 C4 D4 E4 F4 G4 A4 B4");
  assert.deepEqual(stepPattern("major"), [2, 2, 1, 2, 2, 2, 1]);
  assert.deepEqual(stepPattern("natMinor"), [2, 1, 2, 2, 1, 2, 2]);
  assert.deepEqual(stepPattern("harmMinor"), [2, 1, 2, 2, 1, 3, 1]);
  for (const s of SCALES) {
    for (const t of ["C4", "Db4", "F#3", "Bb3"]) {
      const notes = buildScale(parseNote(t), s.id);
      assert.equal(new Set(notes.slice(0, 7).map((n) => n.letter)).size, 7, `${t} ${s.id} uses each letter once`);
      assert.equal(midiOf(notes[7]) - midiOf(notes[0]), 12);
      assert.equal(stepPattern(s.id).reduce((a, b) => a + b, 0), 12);
    }
  }
});

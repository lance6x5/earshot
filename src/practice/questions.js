/* Earshot · © 2026 Silverlight DevTech. All rights reserved. */
// @ts-check
// Question generation for every exercise, and what to play for each.
import { COMMON_ROOTS, midiOf, parseNote, prettyName } from "../theory/notes.js";
import { EAR_INTERVALS, DEFAULT_INTERVALS, earInterval, transpose } from "../theory/intervals.js";
import { CHORDS, DEFAULT_CHORDS, buildChord, chordType, INVERSION_NAMES } from "../theory/chords.js";
import { SCALES, DEFAULT_SCALES, buildScale, scaleType } from "../theory/scales.js";
import { chooseItem, pick, shuffle } from "./adaptive.js";

/** @typedef {import("../theory/notes.js").Note} Note */
/** @typedef {"intervals" | "chords" | "scales" | "melody"} ExerciseId */
/** @typedef {"ascending" | "descending" | "harmonic"} Direction */
/** @typedef {{ notes: Note[], at: number, dur: number }} PlayEvent */
/**
 * @typedef {{
 *   exercise: ExerciseId,
 *   item: string,
 *   answer: string,
 *   choices: { id: string, label: string, spoken?: string }[],
 *   notes: Note[],
 *   mode: string,
 *   prompt: string,
 *   reveal: string,
 *   play: PlayEvent[],
 *   reference: PlayEvent[],
 *   root: Note,
 *   inversion: number,
 * }} Question
 */
/**
 * @typedef {{
 *   adaptive: boolean,
 *   intervals: { items: string[], directions: Direction[] },
 *   chords: { items: string[], inversions: boolean },
 *   scales: { items: string[], descending: boolean },
 *   melody: { lengths: number[] },
 * }} PracticeSettings
 */

export const EXERCISES = /** @type {const} */ ([
  { id: "intervals", name: "Intervals", blurb: "Two notes: how far apart?" },
  { id: "chords", name: "Chords", blurb: "Triads and 7ths, by quality" },
  { id: "scales", name: "Scales & modes", blurb: "Major, minors and the modes" },
  { id: "melody", name: "Melody", blurb: "3–4 note tunes within a key" },
]);

export const MELODY_ITEMS = [
  { id: "len3", name: "3-note melodies" },
  { id: "len4", name: "4-note melodies" },
];

/** Every answerable item of an exercise, in display order. @param {ExerciseId} exercise */
export function itemsFor(exercise) {
  switch (exercise) {
    case "intervals": return EAR_INTERVALS.map((i) => ({ id: i.id, name: i.name }));
    case "chords": return CHORDS.map((c) => ({ id: c.id, name: c.name }));
    case "scales": return SCALES.map((s) => ({ id: s.id, name: s.name }));
    case "melody": return MELODY_ITEMS;
  }
}

/** @param {ExerciseId} exercise @param {string} id */
export function itemName(exercise, id) {
  return itemsFor(exercise).find((i) => i.id === id)?.name ?? id;
}

/** @returns {PracticeSettings} */
export function defaultPracticeSettings() {
  return {
    adaptive: true,
    intervals: { items: [...DEFAULT_INTERVALS], directions: ["ascending", "descending", "harmonic"] },
    chords: { items: [...DEFAULT_CHORDS], inversions: false },
    scales: { items: [...DEFAULT_SCALES], descending: false },
    melody: { lengths: [3, 4] },
  };
}

/**
 * A root spelled from the common roots with its MIDI number within [lo, hi].
 * @param {number} lo @param {number} hi @param {() => number} rng @returns {Note}
 */
export function randomRoot(lo, hi, rng) {
  /** @type {Note[]} */
  const options = [];
  for (const name of COMMON_ROOTS) {
    for (let octave = 1; octave <= 6; octave++) {
      const n = parseNote(name + octave);
      const m = midiOf(n);
      if (m >= lo && m <= hi) options.push(n);
    }
  }
  return pick(options, rng);
}

/** @param {Note[]} notes @param {number} gap @param {number} dur @returns {PlayEvent[]} */
function sequence(notes, gap, dur) {
  return notes.map((n, i) => ({ notes: [n], at: i * gap, dur }));
}

/** @param {Note} n */
const label = (n) => prettyName(n);

/**
 * @param {ExerciseId} exercise
 * @param {PracticeSettings} settings
 * @param {{ rng: () => number, tallies?: Record<string, { asked: number, correct: number }>, recentMisses?: Set<string>, history?: string[] }} ctx
 * @returns {Question}
 */
export function generateQuestion(exercise, settings, ctx) {
  const { rng } = ctx;
  const choose = /** @param {string[]} ids */ (ids) =>
    chooseItem(ids, { adaptive: settings.adaptive, tallies: ctx.tallies ?? {}, recentMisses: ctx.recentMisses, history: ctx.history, rng });

  if (exercise === "intervals") {
    const ids = settings.intervals.items.length ? settings.intervals.items : DEFAULT_INTERVALS;
    const id = choose(ids);
    const iv = earInterval(id);
    const direction = pick(settings.intervals.directions.length ? settings.intervals.directions : ["ascending"], rng);
    const bottom = randomRoot(52, 76 - iv.semitones, rng);
    const { notes, play } = intervalMusic(bottom, id, direction);
    const order = direction === "descending" ? [notes[1], notes[0]] : notes;
    return {
      exercise, item: id, answer: id, mode: direction, root: bottom, inversion: 0,
      choices: ids.map((x) => ({ id: x, label: earInterval(x).name })),
      notes,
      prompt: `Which interval? (${direction})`,
      reveal: `${iv.name}: ${label(order[0])} to ${label(order[1])}`,
      play,
      reference: [{ notes: [order[0]], at: 0, dur: 1.0 }],
    };
  }

  if (exercise === "chords") {
    const ids = settings.chords.items.length ? settings.chords.items : DEFAULT_CHORDS;
    const id = choose(ids);
    const type = chordType(id);
    const root = randomRoot(50, 62, rng);
    const inversion = settings.chords.inversions ? Math.floor(rng() * type.intervals.length) : 0;
    const { notes, play } = chordMusic(root, id, inversion);
    const name = `${prettyName(root, { octave: false })}${type.symbol}`;
    return {
      exercise, item: id, answer: id, mode: INVERSION_NAMES[inversion], root, inversion,
      choices: ids.map((x) => ({ id: x, label: chordType(x).name })),
      notes,
      prompt: settings.chords.inversions ? "Which chord quality? (any inversion)" : "Which chord quality?",
      reveal: `${type.name}: ${name}, ${INVERSION_NAMES[inversion]} (${notes.map(label).join(" ")})`,
      play,
      reference: [{ notes: [{ ...root, octave: root.octave - (inversion ? 0 : 1) }], at: 0, dur: 1.2 }],
    };
  }

  if (exercise === "scales") {
    const ids = settings.scales.items.length ? settings.scales.items : DEFAULT_SCALES;
    const id = choose(ids);
    const tonic = randomRoot(53, 64, rng);
    const descending = settings.scales.descending && rng() < 0.5;
    const { notes, play } = scaleMusic(tonic, id, descending);
    const order = descending ? notes.slice().reverse() : notes;
    return {
      exercise, item: id, answer: id, mode: descending ? "descending" : "ascending", root: tonic, inversion: 0,
      choices: ids.map((x) => ({ id: x, label: scaleType(x).name })),
      notes,
      prompt: `Which scale or mode? (${descending ? "descending" : "ascending"})`,
      reveal: `${scaleType(id).name} on ${prettyName(tonic, { octave: false })}: ${notes.map((n) => prettyName(n, { octave: false })).join(" ")}`,
      play,
      reference: [{ notes: [order[0]], at: 0, dur: 1.0 }],
    };
  }

  // Melody dictation: a short tune from the major scale, four choices.
  const lengths = settings.melody.lengths.length ? settings.melody.lengths : [3, 4];
  const item = choose(lengths.map((l) => `len${l}`));
  const length = Number(item.slice(3));
  const key = randomRoot(55, 64, rng);
  const degrees = randomMelody(length, rng);
  const options = melodyChoices(degrees, rng);
  const answer = degrees.join("-");
  const { notes, play } = melodyMusic(key, answer);
  const tonicChord = buildChord(key, "maj");
  const keyName = `${prettyName(key, { octave: false })} major`;
  return {
    exercise: "melody", item, answer, mode: keyName, root: key, inversion: 0,
    choices: options.map((o) => ({ id: o.join("-"), label: o.join(" "), spoken: `Degrees ${o.join(", ")}` })),
    notes,
    prompt: `Which melody? (${keyName}; numbers are scale degrees, 8 = the octave)`,
    reveal: `${degrees.join(" ")}: ${notes.map((n) => prettyName(n, { octave: false })).join(" ")}`,
    play,
    reference: [{ notes: tonicChord, at: 0, dur: 1.1 }, { notes: [key], at: 1.2, dur: 0.8 }],
  };
}

/** @param {Note} bottom @param {string} id @param {string} direction */
function intervalMusic(bottom, id, direction) {
  const notes = [bottom, transpose(bottom, earInterval(id).spec)];
  const order = direction === "descending" ? [notes[1], notes[0]] : notes;
  const play = direction === "harmonic" ? [{ notes, at: 0, dur: 1.8 }] : sequence(order, 0.75, 1.0);
  return { notes, play };
}
/** @param {Note} root @param {string} id @param {number} inversion */
function chordMusic(root, id, inversion) {
  const notes = buildChord(root, id, Math.min(inversion, chordType(id).intervals.length - 1));
  return { notes, play: [{ notes, at: 0, dur: 1.6 }, ...sequence(notes, 0.32, 0.6).map((e) => ({ ...e, at: e.at + 1.9 }))] };
}
/** @param {Note} tonic @param {string} id @param {boolean} descending */
function scaleMusic(tonic, id, descending) {
  const notes = buildScale(tonic, id);
  return { notes, play: sequence(descending ? notes.slice().reverse() : notes, 0.36, 0.5) };
}
/** @param {Note} key @param {string} degreesId e.g. "1-3-2" */
function melodyMusic(key, degreesId) {
  const scale = buildScale(key, "major");
  const notes = degreesId.split("-").map((d) => scale[Number(d) - 1]);
  return { notes, play: sequence(notes, 0.62, 0.7) };
}

/**
 * What a given choice would have sounded like, from the same starting note
 * (to compare a wrong answer with the right one).
 * @param {Question} q @param {string} choiceId
 * @returns {{ notes: Note[], play: PlayEvent[] }}
 */
export function choiceMusic(q, choiceId) {
  switch (q.exercise) {
    case "intervals": return intervalMusic(q.root, choiceId, q.mode);
    case "chords": return chordMusic(q.root, choiceId, q.inversion);
    case "scales": return scaleMusic(q.root, choiceId, q.mode === "descending");
    case "melody": return melodyMusic(q.root, choiceId);
  }
}

/**
 * Scale degrees 1..8 for a singable tune: starts on 1, 3 or 5, moves mostly
 * by step, never repeats a note twice in a row.
 * @param {number} length @param {() => number} rng
 */
export function randomMelody(length, rng) {
  const degrees = [pick([1, 3, 5], rng)];
  while (degrees.length < length) {
    const last = degrees[degrees.length - 1];
    const move = pick([-2, -1, -1, 1, 1, 2, 3, -3], rng);
    const next = last + move;
    if (next >= 1 && next <= 8) degrees.push(next);
  }
  return degrees;
}

/**
 * The right melody plus three near misses (one or two notes changed),
 * shuffled.
 * @param {number[]} degrees @param {() => number} rng @returns {number[][]}
 */
export function melodyChoices(degrees, rng) {
  const key = (/** @type {number[]} */ d) => d.join("-");
  const seen = new Set([key(degrees)]);
  /** @type {number[][]} */
  const out = [degrees];
  let guard = 0;
  while (out.length < 4 && guard++ < 500) {
    const d = degrees.slice();
    const changes = rng() < 0.7 ? 1 : 2;
    for (let c = 0; c < changes; c++) {
      const i = 1 + Math.floor(rng() * (d.length - 1));
      d[i] = Math.min(8, Math.max(1, d[i] + pick([-2, -1, 1, 2], rng)));
    }
    if (d.some((x, i) => i > 0 && x === d[i - 1])) continue;
    if (!seen.has(key(d))) {
      seen.add(key(d));
      out.push(d);
    }
  }
  return shuffle(out, rng);
}

/** Total length of a playback in seconds. @param {PlayEvent[]} events */
export function playbackLength(events) {
  return events.reduce((t, e) => Math.max(t, e.at + e.dur), 0);
}

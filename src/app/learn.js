/* Earshot · © 2026 Silverlight DevTech. All rights reserved. */
// @ts-check
// Short explanations for the Learn panel. Each topic builds its example
// from the theory modules, so the notes shown always match the sound.
import { parseNote } from "../theory/notes.js";
import { EAR_INTERVALS, transpose } from "../theory/intervals.js";
import { CHORDS, buildChord } from "../theory/chords.js";
import { SCALES, buildScale, stepPattern } from "../theory/scales.js";

/** @typedef {import("../theory/notes.js").Note} Note */
/** @typedef {{ id: string, title: string, text: string, chords: Note[][] }} Topic */

const INTERVAL_TEXT = /** @type {Record<string,string>} */ ({
  m2: "One semitone, the smallest step on the keyboard: neighbouring keys. Played together it rubs and buzzes; played in turn it sounds like a sigh or a creeping tension.",
  M2: "Two semitones, a whole step. The everyday step of most melodies, as in the first two notes of a major scale. Open and unresolved, but not tense.",
  m3: "Three semitones. The interval that gives minor chords their colour: gentle, wistful, a little darker than the major 3rd.",
  M3: "Four semitones. Bright and settled; the lower two notes of a major chord. Sing the first and third notes of a major scale to hear it.",
  P4: "Five semitones. Strong and hollow, often the leap at the start of a tune that rises to the home note. Feels like it wants to fall back.",
  TT: "Six semitones: exactly half an octave, which is why it's called the tritone (three whole steps). Restless and ambiguous; it pulls in two directions at once.",
  P5: "Seven semitones. Very stable and open, with no major or minor colour. The two outer notes of most chords, and the sound of tuning strings.",
  m6: "Eight semitones. An upward stretch that sounds yearning and bittersweet. Turned upside down it becomes a major 3rd.",
  M6: "Nine semitones. Warm and lyrical, a wide, friendly leap. Turned upside down it becomes a minor 3rd.",
  m7: "Ten semitones. The top of a dominant 7th chord: bluesy, unfinished, waiting to move on.",
  M7: "Eleven semitones, one short of the octave. Dreamy when played together, very tense when it leaps up and lands just below the octave.",
  P8: "Twelve semitones: the same note name, twice the frequency. So well matched that the two notes almost blend into one.",
});

const CHORD_TEXT = /** @type {Record<string,string>} */ ({
  maj: "Root, major 3rd, perfect 5th. The bright, settled home chord of major keys.",
  min: "Root, minor 3rd, perfect 5th. Only the middle note differs from major, but the mood turns softer and darker.",
  dim: "Root, minor 3rd, diminished 5th: two minor 3rds stacked. Tight and unstable; it wants to move somewhere.",
  aug: "Root, major 3rd, augmented 5th: two major 3rds stacked. Floating and unresolved, like a question left hanging.",
  maj7: "A major chord with a major 7th on top. Smooth, lush and a little wistful.",
  dom7: "A major chord with a minor 7th on top. The classic chord that leads back home; its 3rd and 7th form a tritone.",
  min7: "A minor chord with a minor 7th on top. Mellow and relaxed, common in soul and jazz.",
  m7b5: "A diminished chord with a minor 7th on top (also written m7♭5). Moody, and often found just before a dominant 7th in minor keys.",
  dim7: "Minor 3rds all the way up: the 7th is diminished, nine semitones above the root. Symmetrical and dramatic.",
});

const SCALE_TEXT = /** @type {Record<string,string>} */ ({
  major: "The reference scale of Western music. Listen for the half steps between degrees 3–4 and 7–8: the last one leads strongly back home.",
  natMinor: "The major scale's relative, starting on its 6th degree. Lowered 3rd, 6th and 7th: calm, dark and folk-like.",
  harmMinor: "Natural minor with a raised 7th, which restores the pull to the tonic. The gap of three semitones between 6 and 7 gives it an exotic sound.",
  melMinor: "Minor with both the 6th and 7th raised (as played going up). From the 3rd up it sounds like major; only the minor 3rd gives it away.",
  dorian: "Minor with a raised 6th. Darker than major but brighter than natural minor; a favourite of funk and folk.",
  phrygian: "Minor with a lowered 2nd. The half step straight above the tonic gives it a tense, Spanish-flavoured colour.",
  lydian: "Major with a raised 4th. Shimmering and weightless, as if the scale never quite lands.",
  mixolydian: "Major with a lowered 7th. Bright like major, but relaxed and bluesy without a leading note.",
  locrian: "The darkest mode: lowered 2nd and a diminished 5th, so even its home chord is unstable. Rare, but striking.",
});

const C4 = parseNote("C4");

/** @returns {{ id: string, name: string, topics: Topic[] }[]} */
export function learnSections() {
  return [
    {
      id: "intervals",
      name: "Intervals",
      topics: EAR_INTERVALS.map((iv) => ({
        id: iv.id,
        title: `${iv.name} · ${iv.semitones} semitone${iv.semitones === 1 ? "" : "s"}`,
        text: INTERVAL_TEXT[iv.id],
        chords: [[C4], [transpose(C4, iv.spec)], [C4, transpose(C4, iv.spec)]],
      })),
    },
    {
      id: "chords",
      name: "Chords",
      topics: CHORDS.map((c) => ({
        id: c.id,
        title: `${c.name} (C${c.symbol})`,
        text: CHORD_TEXT[c.id],
        chords: [buildChord(C4, c.id)],
      })),
    },
    {
      id: "scales",
      name: "Scales & modes",
      topics: SCALES.map((s) => ({
        id: s.id,
        title: s.name,
        text: `${SCALE_TEXT[s.id]} Steps in semitones: ${stepPattern(s.id).join(" ")}.`,
        chords: buildScale(C4, s.id).map((n) => [n]),
      })),
    },
  ];
}

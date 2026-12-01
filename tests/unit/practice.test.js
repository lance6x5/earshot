/* Earshot · © 2026 Silverlight DevTech. All rights reserved. */
// Question generation, adaptive weighting and progress statistics.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  generateQuestion, defaultPracticeSettings, randomMelody, melodyChoices, choiceMusic, itemsFor, playbackLength, randomRoot,
} from "../../src/practice/questions.js";
import { seededRandom, itemWeight, itemWeights, weightedPick, chooseItem, shuffle } from "../../src/practice/adaptive.js";
import {
  emptyStats, recordAnswer, accuracyRows, confusionMatrix, topConfusions, startSession, sessionSeries, totals, recentMisses, validateStats,
} from "../../src/practice/stats.js";
import { midiOf, noteName } from "../../src/theory/notes.js";
import { earInterval, intervalBetween, shortName } from "../../src/theory/intervals.js";
import { chordType } from "../../src/theory/chords.js";

/** @typedef {import("../../src/practice/questions.js").ExerciseId} ExerciseId */
const EXERCISES = /** @type {ExerciseId[]} */ (["intervals", "chords", "scales", "melody"]);

test("seeded random numbers are repeatable and in [0, 1)", () => {
  const a = seededRandom(42);
  const b = seededRandom(42);
  for (let i = 0; i < 1000; i++) {
    const x = a();
    assert.equal(x, b());
    assert.ok(x >= 0 && x < 1);
  }
  assert.notEqual(seededRandom(1)(), seededRandom(2)());
  assert.deepEqual(shuffle([1, 2, 3, 4, 5], seededRandom(3)).sort(), [1, 2, 3, 4, 5]);
});

test("every question's answer is one of its choices, and choices are the chosen items", () => {
  const settings = defaultPracticeSettings();
  const rng = seededRandom(7);
  for (const ex of EXERCISES) {
    for (let i = 0; i < 200; i++) {
      const q = generateQuestion(ex, settings, { rng });
      const ids = q.choices.map((c) => c.id);
      assert.ok(ids.includes(q.answer), `${ex}: answer among choices`);
      assert.equal(new Set(ids).size, ids.length, `${ex}: no duplicate choices`);
      assert.ok(q.play.length > 0 && q.reference.length > 0);
      assert.ok(playbackLength(q.play) > 0.5);
      if (ex !== "melody") assert.deepEqual(ids, settings[ex].items);
      for (const n of q.notes) assert.ok(midiOf(n) >= 36 && midiOf(n) <= 84, `${ex}: ${noteName(n)} in a comfortable range`);
    }
  }
});

test("interval questions: the notes really are that interval, in the requested direction", () => {
  const settings = defaultPracticeSettings();
  settings.intervals.items = ["m2", "M3", "TT", "m7", "P8"];
  const rng = seededRandom(11);
  const seen = new Set();
  for (let i = 0; i < 300; i++) {
    const q = generateQuestion("intervals", settings, { rng });
    const iv = earInterval(q.answer);
    const [low, high] = q.notes;
    assert.equal(midiOf(high) - midiOf(low), iv.semitones);
    assert.equal(shortName(intervalBetween(low, high)), iv.spec, "spelled as the interval");
    seen.add(q.mode);
    if (q.mode === "harmonic") assert.equal(q.play.length, 1);
    if (q.mode === "ascending") assert.ok(midiOf(q.play[0].notes[0]) < midiOf(q.play[1].notes[0]));
    if (q.mode === "descending") assert.ok(midiOf(q.play[0].notes[0]) > midiOf(q.play[1].notes[0]));
    assert.equal(noteName(q.reference[0].notes[0]), noteName(q.play[0].notes[0]), "reference = the first note heard");
  }
  assert.deepEqual([...seen].sort(), ["ascending", "descending", "harmonic"]);
  settings.intervals.directions = ["descending"];
  for (let i = 0; i < 50; i++) assert.equal(generateQuestion("intervals", settings, { rng }).mode, "descending");
});

test("chord questions: right quality, inversions only when asked", () => {
  const settings = defaultPracticeSettings();
  settings.chords.items = ["maj", "min", "dom7", "dim7"];
  const rng = seededRandom(5);
  for (let i = 0; i < 100; i++) {
    const q = generateQuestion("chords", settings, { rng });
    assert.equal(q.inversion, 0);
    assert.equal(q.notes.length, chordType(q.answer).intervals.length);
    assert.equal(noteName(q.notes[0]), noteName(q.root));
  }
  settings.chords.inversions = true;
  const inversions = new Set();
  for (let i = 0; i < 200; i++) inversions.add(generateQuestion("chords", settings, { rng }).inversion);
  assert.deepEqual([...inversions].sort(), [0, 1, 2, 3]);
});

test("scale and melody questions", () => {
  const settings = defaultPracticeSettings();
  const rng = seededRandom(9);
  const q = generateQuestion("scales", settings, { rng });
  assert.equal(q.notes.length, 8);
  assert.equal(midiOf(q.notes[7]) - midiOf(q.notes[0]), 12);
  for (let i = 0; i < 200; i++) {
    const d = randomMelody(4, rng);
    assert.equal(d.length, 4);
    assert.ok(d.every((x) => x >= 1 && x <= 8));
    assert.ok([1, 3, 5].includes(d[0]));
    assert.ok(d.every((x, j) => j === 0 || x !== d[j - 1]), "no repeated notes");
    const options = melodyChoices(d, rng);
    assert.equal(options.length, 4);
    assert.equal(new Set(options.map((o) => o.join("-"))).size, 4);
    assert.ok(options.some((o) => o.join("-") === d.join("-")));
    assert.ok(options.every((o) => o[0] === d[0]), "all options start on the same note");
  }
  settings.melody.lengths = [3];
  const m = generateQuestion("melody", settings, { rng });
  assert.equal(m.item, "len3");
  assert.equal(m.notes.length, 3);
  assert.equal(m.reference[0].notes.length, 3, "the reference is the key's chord");
});

test("choiceMusic plays a wrong answer from the same starting note", () => {
  const rng = seededRandom(13);
  const settings = defaultPracticeSettings();
  const q = generateQuestion("intervals", settings, { rng });
  const other = settings.intervals.items.find((id) => id !== q.answer) ?? "P5";
  const alt = choiceMusic(q, other);
  assert.equal(noteName(alt.notes[0]), noteName(q.notes[0]));
  assert.equal(midiOf(alt.notes[1]) - midiOf(alt.notes[0]), earInterval(other).semitones);
  assert.deepEqual(choiceMusic(q, q.answer).notes.map((n) => noteName(n)), q.notes.map((n) => noteName(n)));
  const c = generateQuestion("chords", settings, { rng });
  assert.equal(choiceMusic(c, "dim").notes.length, 3);
});

test("random roots stay within range", () => {
  const rng = seededRandom(1);
  for (let i = 0; i < 200; i++) {
    const m = midiOf(randomRoot(52, 60, rng));
    assert.ok(m >= 52 && m <= 60);
  }
});

test("adaptive weights: weaker items weigh more, unseen ones in between", () => {
  const strong = itemWeight({ asked: 20, correct: 20 });
  const weak = itemWeight({ asked: 20, correct: 5 });
  const unseen = itemWeight(undefined);
  assert.ok(weak > unseen && unseen > strong, `${weak} > ${unseen} > ${strong}`);
  assert.ok(strong >= 0.5, "nothing drops out completely");
  assert.ok(itemWeight({ asked: 5, correct: 3 }, true) > itemWeight({ asked: 5, correct: 3 }), "a recent miss adds weight");
  assert.ok(itemWeight({ asked: 1, correct: 1 }) > itemWeight({ asked: 30, correct: 30 }), "one lucky answer isn't mastery");
  assert.deepEqual(itemWeights(["a", "b"], { a: { asked: 2, correct: 2 } }).length, 2);
});

test("adaptive mode asks weak items more often; plain mode is even", () => {
  const ids = ["m3", "M3", "P4", "P5"];
  const tallies = { m3: { asked: 30, correct: 9 }, M3: { asked: 30, correct: 29 }, P4: { asked: 30, correct: 28 }, P5: { asked: 30, correct: 30 } };
  const count = (/** @type {boolean} */ adaptive) => {
    const rng = seededRandom(99);
    /** @type {Record<string, number>} */
    const c = { m3: 0, M3: 0, P4: 0, P5: 0 };
    for (let i = 0; i < 4000; i++) c[chooseItem(ids, { adaptive, tallies, rng })]++;
    return c;
  };
  const a = count(true);
  assert.ok(a.m3 > 2 * a.M3 && a.m3 > 2 * a.P5, JSON.stringify(a));
  assert.ok(a.P5 > 300, "strong items still come up");
  const u = count(false);
  for (const id of ids) assert.ok(Math.abs(u[id] - 1000) < 120, JSON.stringify(u));
  // weightedPick is proportional.
  const rng = seededRandom(4);
  let first = 0;
  for (let i = 0; i < 4000; i++) if (weightedPick(["x", "y"], [3, 1], rng) === "x") first++;
  assert.ok(Math.abs(first / 4000 - 0.75) < 0.03, String(first));
});

test("the same item isn't asked three times running", () => {
  const rng = seededRandom(8);
  const tallies = { a: { asked: 10, correct: 0 }, b: { asked: 10, correct: 10 } };
  for (let i = 0; i < 200; i++) assert.equal(chooseItem(["a", "b"], { adaptive: true, tallies, history: ["x", "a", "a"], rng }), "b");
  assert.throws(() => chooseItem([], { adaptive: true, tallies, rng }));
});

test("generation follows the adaptive weights end to end", () => {
  const settings = defaultPracticeSettings();
  settings.intervals.items = ["m3", "M3"];
  const tallies = { m3: { asked: 40, correct: 10 }, M3: { asked: 40, correct: 40 } };
  const rng = seededRandom(21);
  let weak = 0;
  for (let i = 0; i < 1000; i++) if (generateQuestion("intervals", settings, { rng, tallies }).item === "m3") weak++;
  assert.ok(weak > 650, String(weak));
});

test("stats: accuracy per item, streaks and sessions", () => {
  const s = emptyStats();
  const session = startSession(s, "intervals", "2026-11-30T10:00:00.000Z");
  const answer = (/** @type {string} */ item, /** @type {string} */ answered) =>
    recordAnswer(s, { exercise: "intervals", item, answered, correct: item === answered, at: "2026-11-30T10:01:00.000Z", sessionId: session.id });
  answer("m3", "m3");
  answer("m3", "M3");
  answer("M3", "M3");
  answer("M3", "M3");
  answer("m6", "M6");
  answer("m6", "M6");
  answer("m6", "m6");
  const rows = accuracyRows(s, "intervals", ["m3", "M3", "m6", "P5"]);
  assert.deepEqual(rows.map((r) => r.accuracy), [0.5, 1, 1 / 3, null]);
  assert.deepEqual(totals(s), { asked: 7, correct: 4, accuracy: 4 / 7 });
  assert.equal(s.streak.current, 1);
  assert.equal(s.streak.best, 2);
  assert.equal(session.asked, 7);
  assert.equal(session.correct, 4);
  const series = sessionSeries(s);
  assert.equal(series.length, 1);
  assert.equal(series[0].accuracy, 4 / 7);
  startSession(s, "chords", "2026-11-30T11:00:00.000Z");
  assert.equal(sessionSeries(s).length, 1, "empty sessions are left out");
  assert.deepEqual([...recentMisses(s, "intervals")].sort(), ["m3", "m6"]);
});

test("confusion matrix and top confusions", () => {
  const s = emptyStats();
  const r = (/** @type {string} */ item, /** @type {string} */ answered) =>
    recordAnswer(s, { exercise: "intervals", item, answered, correct: item === answered, at: "t" });
  for (let i = 0; i < 3; i++) r("m6", "M6");
  r("m6", "m6");
  r("M6", "m6");
  r("P4", "P5");
  r("P4", "P4");
  const m = confusionMatrix(s, "intervals", ["P4", "P5", "m6", "M6"]);
  assert.deepEqual(m.counts, [
    [1, 1, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 1, 3],
    [0, 0, 1, 0],
  ]);
  assert.deepEqual(m.rowTotals, [2, 0, 4, 1]);
  const top = topConfusions(s, "intervals");
  assert.deepEqual(top[0], { asked: "m6", answered: "M6", count: 3, rate: 0.75 });
  assert.equal(top.length, 3);
  assert.ok(top.every((c) => c.asked !== c.answered));
  assert.deepEqual(confusionMatrix(s, "chords", ["maj"]).counts, [[0]]);
});

test("stored progress is validated", () => {
  const s = emptyStats();
  recordAnswer(s, { exercise: "chords", item: "maj", answered: "min", correct: false, at: "t" });
  const back = validateStats(JSON.parse(JSON.stringify(s)));
  assert.deepEqual(back, s);
  assert.throws(() => validateStats(null));
  assert.throws(() => validateStats({ format: 2 }));
  assert.throws(() => validateStats({ ...s, items: { chords: { maj: { asked: 1, correct: 2 } } } }));
  assert.throws(() => validateStats({ ...s, confusion: { chords: { maj: { min: -1 } } } }));
  assert.throws(() => validateStats({ ...s, sessions: [{ id: 1 }] }));
});

test("every exercise lists its items", () => {
  assert.equal(itemsFor("intervals").length, 12);
  assert.equal(itemsFor("chords").length, 9);
  assert.equal(itemsFor("scales").length, 9);
  assert.equal(itemsFor("melody").length, 2);
});

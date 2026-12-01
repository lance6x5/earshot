/* Earshot · © 2026 Silverlight DevTech. All rights reserved. */
// @ts-check
// The synth rendered offline (no speakers needed) and the SVG staff.
import { test, assert, run } from "./harness.js";
import { renderOffline, createMaster, scheduleNote } from "../../src/audio/synth.js";
import { buildChord } from "../../src/theory/chords.js";
import { parseNote, frequencyOf } from "../../src/theory/notes.js";
import { renderStaff, noteY } from "../../src/ui/staff.js";

const C4 = parseNote("C4");

test("a C major 7th chord renders to non-silent audio (electric piano)", async () => {
  const r = await renderOffline(buildChord(C4, "maj7"));
  assert(r.rms > 0.01, `rms ${r.rms}`);
  assert(r.peak <= 1, `clipping: peak ${r.peak}`);
  return `rms ${r.rms.toFixed(3)}, peak ${r.peak.toFixed(3)}`;
});

test("the soft piano voice also makes sound", async () => {
  const r = await renderOffline(buildChord(C4, "min"), { voice: "piano" });
  assert(r.rms > 0.01, `rms ${r.rms}`);
});

test("silence before the first note, sound after it, decay at the end", async () => {
  const sr = 22050;
  const ctx = new OfflineAudioContext(1, sr * 2, sr);
  const m = createMaster(ctx);
  scheduleNote(ctx, m.input, 440, 0.5, 0.5);
  const data = (await ctx.startRendering()).getChannelData(0);
  const rms = (/** @type {number} */ a, /** @type {number} */ b) => {
    let s = 0;
    for (let i = Math.floor(a * sr); i < Math.floor(b * sr); i++) s += data[i] * data[i];
    return Math.sqrt(s / ((b - a) * sr));
  };
  assert(rms(0, 0.45) < 1e-4, "sound before the note");
  assert(rms(0.5, 0.7) > 0.01, "no sound during the note");
  assert(rms(1.8, 2) < rms(0.5, 0.7) / 20, "the note doesn't die away");
});

test("pitch: A4 sounds at about 440 Hz (zero crossings)", async () => {
  const sr = 44100;
  const ctx = new OfflineAudioContext(1, sr, sr);
  const m = createMaster(ctx);
  scheduleNote(ctx, m.input, frequencyOf(69), 0, 0.9, { voice: "piano" });
  const data = (await ctx.startRendering()).getChannelData(0);
  let crossings = 0;
  const from = Math.floor(0.3 * sr);
  const to = Math.floor(0.8 * sr);
  for (let i = from + 1; i < to; i++) if (data[i - 1] < 0 && data[i] >= 0) crossings++;
  const hz = crossings / 0.5;
  assert(Math.abs(hz - 440) < 15, `measured ${hz} Hz`);
  return `${hz} Hz`;
});

test("staff: middle C gets a ledger line, a chord stacks on one column", () => {
  const svg = /** @type {SVGSVGElement} */ (/** @type {unknown} */ (document.getElementById("staff")));
  renderStaff(svg, { chords: [[C4], buildChord(parseNote("Eb4"), "maj")] });
  assert(svg.querySelectorAll(".notehead").length === 4, "four noteheads");
  assert(svg.querySelectorAll(".ledger").length === 1, "one ledger line (middle C)");
  assert(svg.querySelectorAll(".accidental").length === 2, "E♭ and B♭ show flats");
  assert(/C 4/.test(svg.getAttribute("aria-label") ?? ""), "spoken label");
  assert(noteY(parseNote("G4")) < noteY(parseNote("E4")), "higher notes sit higher");
});

run();

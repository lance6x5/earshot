/* Earshot · © 2026 Silverlight DevTech. All rights reserved. */
// @ts-check
// Every sound is synthesized here with the Web Audio API: no audio files.
// Two voices: an FM electric piano (a sine carrier, a 1:1 modulator for the
// body and a fast-decaying high modulator for the bell-like "tine" attack)
// and an additive soft piano (slightly stretched partials that fade at
// different rates).
import { frequencyOf, midiOf } from "../theory/notes.js";

/** @typedef {import("../theory/notes.js").Note} Note */
/** @typedef {import("../practice/questions.js").PlayEvent} PlayEvent */
/** @typedef {"epiano" | "piano"} VoiceId */

export const VOICES = [
  { id: "epiano", name: "Electric piano" },
  { id: "piano", name: "Soft piano" },
];

/** Louder low notes, softer high ones, so a chord sounds balanced. @param {number} freq */
function loudness(freq) {
  return Math.min(1.4, Math.max(0.55, Math.pow(440 / freq, 0.25)));
}

/**
 * Schedule one note. Works on a live AudioContext and an OfflineAudioContext.
 * @param {BaseAudioContext} ctx @param {AudioNode} dest
 * @param {number} freq @param {number} t0 @param {number} dur
 * @param {{ velocity?: number, voice?: VoiceId }} [o]
 * @returns {{ gain: GainNode, sources: OscillatorNode[], end: number }}
 */
export function scheduleNote(ctx, dest, freq, t0, dur, { velocity = 0.8, voice = "epiano" } = {}) {
  const peak = 0.2 * velocity * loudness(freq);
  const out = ctx.createGain();
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = Math.min(9000, freq * 14);
  filter.Q.value = 0.3;
  out.connect(filter).connect(dest);

  const release = 0.14;
  const end = t0 + dur + release * 6;
  const g = out.gain;
  g.setValueAtTime(0, t0);
  g.linearRampToValueAtTime(peak, t0 + 0.005);
  g.setTargetAtTime(peak * 0.5, t0 + 0.005, voice === "piano" ? 0.25 : 0.18);
  g.setTargetAtTime(peak * 0.15, t0 + 0.4, 1.6);
  g.setTargetAtTime(0, t0 + dur, release);

  /** @type {OscillatorNode[]} */
  const sources = [];
  const osc = (/** @type {number} */ f) => {
    const o = ctx.createOscillator();
    o.type = "sine";
    o.frequency.value = f;
    o.start(t0);
    o.stop(end);
    sources.push(o);
    return o;
  };

  if (voice === "piano") {
    // Additive: partial n at n·f·√(1 + B·n²), amplitude ~1/n^1.4, faster decay up high.
    const B = 0.0003;
    for (let n = 1; n <= 7; n++) {
      const f = n * freq * Math.sqrt(1 + B * n * n);
      if (f > 15000) break;
      const pg = ctx.createGain();
      const a = 1 / Math.pow(n, 1.4);
      pg.gain.setValueAtTime(a, t0);
      pg.gain.setTargetAtTime(a * 0.2, t0 + 0.01, 1.2 / n);
      osc(f).connect(pg).connect(out);
    }
  } else {
    const carrier = osc(freq);
    // Body: 1:1 modulator, index falling from bright to mellow.
    const body = ctx.createGain();
    body.gain.setValueAtTime(freq * 1.5, t0);
    body.gain.setTargetAtTime(freq * 0.25, t0, 0.35);
    osc(freq).connect(body).connect(carrier.frequency);
    // Tine: a high ratio, gone in a few hundredths of a second.
    const ratio = freq * 14 < 14000 ? 14 : 7;
    const tine = ctx.createGain();
    tine.gain.setValueAtTime(freq * 0.9, t0);
    tine.gain.setTargetAtTime(0, t0, 0.025);
    osc(freq * ratio).connect(tine).connect(carrier.frequency);
    carrier.connect(out);
    // A quiet octave partial for warmth.
    const oct = ctx.createGain();
    oct.gain.setValueAtTime(0.18, t0);
    oct.gain.setTargetAtTime(0, t0, 0.3);
    osc(freq * 2).connect(oct).connect(out);
  }
  return { gain: out, sources, end };
}

/**
 * The output chain: volume → gentle compressor → speakers, with an analyser
 * tapped off for the level meter.
 * @param {BaseAudioContext} ctx
 */
export function createMaster(ctx) {
  const volume = ctx.createGain();
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14;
  comp.knee.value = 12;
  comp.ratio.value = 4;
  comp.attack.value = 0.003;
  comp.release.value = 0.25;
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 1024;
  volume.connect(comp);
  comp.connect(ctx.destination);
  comp.connect(analyser);
  return { input: volume, volume, analyser };
}

/**
 * Schedule playback events starting at t0.
 * @param {BaseAudioContext} ctx @param {AudioNode} dest @param {PlayEvent[]} events @param {number} t0
 * @param {{ a4?: number, voice?: VoiceId }} [o]
 */
export function scheduleEvents(ctx, dest, events, t0, { a4 = 440, voice = "epiano" } = {}) {
  const voices = [];
  for (const e of events) {
    for (const n of e.notes) voices.push(scheduleNote(ctx, dest, frequencyOf(midiOf(n), a4), t0 + e.at, e.dur, { voice }));
  }
  return voices;
}

/**
 * Render notes without speakers (OfflineAudioContext) and measure the
 * result. Used by the browser test to prove the synth makes sound.
 * @param {Note[]} notes @param {{ seconds?: number, sampleRate?: number, a4?: number, voice?: VoiceId }} [o]
 */
export async function renderOffline(notes, { seconds = 1.5, sampleRate = 44100, a4 = 440, voice = "epiano" } = {}) {
  const ctx = new OfflineAudioContext(1, Math.ceil(seconds * sampleRate), sampleRate);
  const master = createMaster(ctx);
  scheduleEvents(ctx, master.input, [{ notes, at: 0, dur: seconds * 0.6 }], 0, { a4, voice });
  const buffer = await ctx.startRendering();
  const data = buffer.getChannelData(0);
  let sum = 0;
  let peak = 0;
  for (let i = 0; i < data.length; i++) {
    sum += data[i] * data[i];
    peak = Math.max(peak, Math.abs(data[i]));
  }
  return { rms: Math.sqrt(sum / data.length), peak, length: data.length };
}

/** The live engine: one AudioContext, created on the first user gesture. */
export class AudioEngine {
  constructor() {
    /** @type {AudioContext | null} */
    this.ctx = null;
    /** @type {ReturnType<typeof createMaster> | null} */
    this.master = null;
    this.volumeLevel = 0.8;
    this.a4 = 440;
    /** @type {VoiceId} */
    this.voice = "epiano";
    /** @type {Set<ReturnType<typeof scheduleNote>>} */
    this.active = new Set();
  }

  /** Create or resume the context. Call from a click or key handler. */
  async ensure() {
    if (!this.ctx) {
      this.ctx = new AudioContext({ latencyHint: "interactive" });
      this.master = createMaster(this.ctx);
      this.setVolume(this.volumeLevel);
    }
    if (this.ctx.state === "suspended") await this.ctx.resume().catch(() => {});
    return this.ctx;
  }

  /** @param {number} v 0..1 */
  setVolume(v) {
    this.volumeLevel = v;
    // Perceived loudness is roughly logarithmic: square the slider.
    if (this.master && this.ctx) this.master.volume.gain.setTargetAtTime(v * v, this.ctx.currentTime, 0.02);
  }

  /** Fade out anything still sounding. */
  stop() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    for (const v of this.active) {
      v.gain.gain.cancelScheduledValues(now);
      v.gain.gain.setTargetAtTime(0, now, 0.02);
      for (const s of v.sources) {
        try { s.stop(now + 0.15); } catch { /* already stopped */ }
      }
    }
    this.active.clear();
  }

  /**
   * Play events now (stopping whatever was playing). Resolves with the
   * length in seconds.
   * @param {PlayEvent[]} events @param {{ exclusive?: boolean }} [o]
   */
  async play(events, { exclusive = true } = {}) {
    const ctx = await this.ensure();
    if (!this.master) return 0;
    if (exclusive) this.stop();
    const t0 = ctx.currentTime + 0.04;
    const voices = scheduleEvents(ctx, this.master.input, events, t0, { a4: this.a4, voice: this.voice });
    for (const v of voices) {
      this.active.add(v);
      v.sources[0].addEventListener("ended", () => this.active.delete(v));
    }
    return events.reduce((t, e) => Math.max(t, e.at + e.dur), 0);
  }

  /** A single note that may overlap others (the on-screen piano). @param {Note} note @param {number} [dur] */
  playNote(note, dur = 0.9) {
    return this.play([{ notes: [note], at: 0, dur }], { exclusive: false });
  }

  /** Current output level (RMS of the analyser's window), 0 if silent. */
  level() {
    if (!this.master) return 0;
    const a = this.master.analyser;
    const buf = new Float32Array(a.fftSize);
    a.getFloatTimeDomainData(buf);
    let sum = 0;
    for (const x of buf) sum += x * x;
    return Math.sqrt(sum / buf.length);
  }
}

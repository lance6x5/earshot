/* Earshot · © 2026 Silverlight DevTech. All rights reserved. */
// @ts-check
// On-screen piano: every key is a real <button>, so it works with mouse,
// touch, Tab/Enter and screen readers. Computer keys A W S E D F T G Y H U
// J K O L P ; play a chromatic octave and a bit, Z and X shift the octave.
import { spellMidi, prettyName, spokenName } from "../theory/notes.js";

/** Computer-keyboard codes, in semitones above the current base C. */
export const KEY_CODES = ["KeyA", "KeyW", "KeyS", "KeyE", "KeyD", "KeyF", "KeyT", "KeyG", "KeyY", "KeyH", "KeyU", "KeyJ", "KeyK", "KeyO", "KeyL", "KeyP", "Semicolon"];
const BLACK = new Set([1, 3, 6, 8, 10]);

/**
 * @param {HTMLElement} container
 * @param {{ low: number, high: number, onPlay: (midi: number) => void }} o
 */
export function createPiano(container, { low, high, onPlay }) {
  container.replaceChildren();
  container.classList.add("piano");
  const keys = document.createElement("div");
  keys.className = "piano-keys";
  container.append(keys);
  /** @type {Map<number, HTMLButtonElement>} */
  const byMidi = new Map();
  let whiteIndex = 0;
  for (let m = low; m <= high; m++) {
    const black = BLACK.has(m % 12);
    const b = document.createElement("button");
    b.type = "button";
    b.className = black ? "key key-black" : "key key-white";
    const n = spellMidi(m);
    const alt = black ? spellMidi(m, { flats: true }) : null;
    b.setAttribute("aria-label", alt ? `${spokenName(n)} or ${spokenName(alt)}` : spokenName(n));
    b.dataset.midi = String(m);
    if (black) {
      b.style.setProperty("--x", String(whiteIndex));
    } else {
      const label = document.createElement("span");
      label.className = "key-label";
      label.textContent = m % 12 === 0 ? prettyName(n) : prettyName(n, { octave: false });
      label.setAttribute("aria-hidden", "true");
      b.append(label);
      whiteIndex++;
    }
    b.addEventListener("pointerdown", (e) => {
      // Play on press for a quick response; the click that follows is ignored.
      if (e.button !== 0) return;
      b.dataset.pointer = "1";
      trigger(m);
    });
    b.addEventListener("click", () => {
      if (b.dataset.pointer) { delete b.dataset.pointer; return; }
      trigger(m);
    });
    keys.append(b);
    byMidi.set(m, b);
  }
  keys.style.setProperty("--whites", String(whiteIndex));

  /** @param {number} m */
  function flash(m) {
    const b = byMidi.get(m);
    if (!b) return;
    b.classList.add("is-down");
    setTimeout(() => b.classList.remove("is-down"), 220);
  }
  /** @param {number} m */
  function trigger(m) {
    flash(m);
    onPlay(m);
  }

  let base = 60;
  return {
    /** Mark keys (e.g. the notes of a chord being explained). @param {number[]} midis */
    highlight(midis) {
      const set = new Set(midis);
      for (const [m, b] of byMidi) b.classList.toggle("is-marked", set.has(m));
    },
    /**
     * Handle a computer-keyboard event; returns true if it played or shifted.
     * @param {KeyboardEvent} e
     */
    handleKey(e) {
      if (e.code === "KeyZ") { base = Math.max(low - (low % 12), base - 12); return true; }
      if (e.code === "KeyX") { base = Math.min(high - (high % 12), base + 12); return true; }
      const i = KEY_CODES.indexOf(e.code);
      if (i < 0) return false;
      const m = base + i;
      if (m < low || m > high) return true;
      trigger(m);
      return true;
    },
    get base() { return base; },
  };
}

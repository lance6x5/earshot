/* Earshot · © 2026 Silverlight DevTech. All rights reserved. */
// @ts-check
// A small grand-staff renderer in SVG. Notes from middle C up go on the
// treble staff, lower ones on the bass staff. Whole-note heads, ledger
// lines, and accidentals; chords stack, seconds sit side by side.
import { stepOf, midiOf, spokenName } from "../theory/notes.js";

/** @typedef {import("../theory/notes.js").Note} Note */

const NS = "http://www.w3.org/2000/svg";
const SP = 10; // space between staff lines
const H = SP / 2; // one diatonic step
const TREBLE_TOP = 40; // y of the top treble line (F5)
const BASS_TOP = TREBLE_TOP + 4 * SP + 3 * SP + SP; // gap of 4 spaces between staves
const LEFT = 58;

/** Treble lines are steps 30 (E4) to 38 (F5); bass lines 18 (G2) to 26 (A3). */
const staffOf = (/** @type {Note} */ n) => (midiOf(n) >= 60 ? "treble" : "bass");

/** @param {Note} n */
export function noteY(n) {
  const s = stepOf(n);
  return staffOf(n) === "treble" ? TREBLE_TOP + (38 - s) * H : BASS_TOP + (26 - s) * H;
}

/** Steps that need ledger lines for this note. @param {Note} n @returns {number[]} */
export function ledgerSteps(n) {
  const s = stepOf(n);
  const [low, high] = staffOf(n) === "treble" ? [30, 38] : [18, 26];
  const out = [];
  for (let l = low - 2; l >= s; l -= 2) out.push(l);
  for (let l = high + 2; l <= s; l += 2) out.push(l);
  return out;
}

/** @param {string} tag @param {Record<string, string | number>} attrs */
function el(tag, attrs) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  return e;
}

const ACC_GLYPH = /** @type {Record<string,string>} */ ({ "-2": "𝄫", "-1": "♭", "1": "♯", "2": "𝄪" });

/**
 * Render onto an <svg> element.
 * @param {SVGSVGElement} svg
 * @param {{ chords: Note[][], highlight?: number, caption?: string }} music  each inner array sounds together
 */
export function renderStaff(svg, { chords, highlight = -1, caption }) {
  svg.replaceChildren();
  const colW = 46;
  const width = Math.max(280, LEFT + 30 + chords.length * colW + 20);
  const height = BASS_TOP + 4 * SP + 40;
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.setAttribute("role", "img");
  const spoken = chords.map((c) => c.map(spokenName).join(" and ")).join(", then ");
  svg.setAttribute("aria-label", caption ?? (chords.length ? `Staff showing ${spoken}` : "Empty staff"));

  const lines = el("g", { class: "staff-lines" });
  for (const top of [TREBLE_TOP, BASS_TOP]) {
    for (let i = 0; i < 5; i++) lines.append(el("line", { x1: 8, x2: width - 8, y1: top + i * SP, y2: top + i * SP }));
  }
  lines.append(el("line", { x1: 8, x2: 8, y1: TREBLE_TOP, y2: BASS_TOP + 4 * SP }));
  lines.append(el("line", { x1: width - 8, x2: width - 8, y1: TREBLE_TOP, y2: BASS_TOP + 4 * SP }));
  svg.append(lines);

  const treble = el("text", { x: 12, y: TREBLE_TOP + 3.3 * SP, class: "clef clef-treble" });
  treble.textContent = "𝄞";
  const bass = el("text", { x: 14, y: BASS_TOP + 2.75 * SP, class: "clef clef-bass" });
  bass.textContent = "𝄢";
  svg.append(treble, bass);

  chords.forEach((chord, ci) => {
    const g = el("g", { class: ci === highlight ? "note-col is-current" : "note-col" });
    const x = LEFT + 30 + ci * colW;
    const sorted = chord.slice().sort((a, b) => stepOf(a) - stepOf(b));
    // A note a step above its neighbour (on the same staff) shifts right.
    const shift = sorted.map(() => 0);
    for (let i = 1; i < sorted.length; i++) {
      if (staffOf(sorted[i]) === staffOf(sorted[i - 1]) && stepOf(sorted[i]) - stepOf(sorted[i - 1]) === 1 && !shift[i - 1]) shift[i] = 1;
    }
    let accCol = 0;
    let lastAccStep = -99;
    sorted.forEach((n, i) => {
      const y = noteY(n);
      const nx = x + shift[i] * 13;
      for (const ls of ledgerSteps(n)) {
        const ly = staffOf(n) === "treble" ? TREBLE_TOP + (38 - ls) * H : BASS_TOP + (26 - ls) * H;
        g.append(el("line", { class: "ledger", x1: nx - 10, x2: nx + 10, y1: ly, y2: ly }));
      }
      g.append(el("ellipse", { class: "notehead", cx: nx, cy: y, rx: 6.4, ry: 4.6, transform: `rotate(-20 ${nx} ${y})` }));
      if (n.acc) {
        accCol = stepOf(n) - lastAccStep < 6 ? accCol + 1 : 0;
        lastAccStep = stepOf(n);
        const t = el("text", { class: "accidental", x: x - 13 - accCol * 10, y: y + 4.5, "text-anchor": "middle" });
        t.textContent = ACC_GLYPH[String(n.acc)];
        g.append(t);
      }
    });
    svg.append(g);
  });
}

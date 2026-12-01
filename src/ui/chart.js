/* Earshot · © 2026 Silverlight DevTech. All rights reserved. */
// @ts-check
// Session history as an SVG line chart: accuracy per session, one series.
// Hover or tap shows the session; the table beside it has the same data.

const NS = "http://www.w3.org/2000/svg";

/** @param {string} tag @param {Record<string, string | number>} attrs */
function el(tag, attrs) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  return e;
}

/**
 * @param {SVGSVGElement} svg
 * @param {{ start: string, asked: number, correct: number, accuracy: number, exercise: string }[]} series
 * @param {(ex: string) => string} exerciseName
 */
export function renderSessionChart(svg, series, exerciseName) {
  svg.replaceChildren();
  const W = 640;
  const Hh = 220;
  const m = { l: 44, r: 16, t: 14, b: 30 };
  svg.setAttribute("viewBox", `0 0 ${W} ${Hh}`);
  svg.setAttribute("role", "img");
  const last = series[series.length - 1];
  svg.setAttribute(
    "aria-label",
    series.length
      ? `Accuracy over your last ${series.length} sessions. Latest: ${Math.round(last.accuracy * 100)}%.`
      : "No sessions yet.",
  );
  const iw = W - m.l - m.r;
  const ih = Hh - m.t - m.b;
  const x = (/** @type {number} */ i) => m.l + (series.length <= 1 ? iw / 2 : (i * iw) / (series.length - 1));
  const y = (/** @type {number} */ v) => m.t + ih * (1 - v);

  const grid = el("g", { class: "chart-grid" });
  for (const v of [0, 0.25, 0.5, 0.75, 1]) {
    grid.append(el("line", { x1: m.l, x2: W - m.r, y1: y(v), y2: y(v) }));
    const t = el("text", { x: m.l - 8, y: y(v) + 4, "text-anchor": "end", class: "chart-tick" });
    t.textContent = `${v * 100}%`;
    grid.append(t);
  }
  svg.append(grid);
  if (!series.length) {
    const t = el("text", { x: W / 2, y: Hh / 2, "text-anchor": "middle", class: "chart-empty" });
    t.textContent = "Your sessions will show up here.";
    svg.append(t);
    return;
  }
  const xl = el("text", { x: m.l, y: Hh - 8, class: "chart-tick" });
  xl.textContent = "older";
  const xr = el("text", { x: W - m.r, y: Hh - 8, "text-anchor": "end", class: "chart-tick" });
  xr.textContent = "latest";
  svg.append(xl, xr);

  const d = series.map((s, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(s.accuracy).toFixed(1)}`).join(" ");
  svg.append(el("path", { d, class: "chart-line" }));
  const dots = el("g", { class: "chart-dots" });
  series.forEach((s, i) => dots.append(el("circle", { cx: x(i), cy: y(s.accuracy), r: 4.5 })));
  svg.append(dots);

  // Tooltip: nearest session to the pointer.
  const tip = el("g", { class: "chart-tip", visibility: "hidden" });
  const cross = el("line", { y1: m.t, y2: m.t + ih, class: "chart-cross" });
  const box = el("rect", { rx: 6, width: 190, height: 44, class: "chart-tip-box" });
  const t1 = el("text", { class: "chart-tip-strong" });
  const t2 = el("text", { class: "chart-tip-text" });
  tip.append(cross, box, t1, t2);
  svg.append(tip);
  const hit = el("rect", { x: m.l - 10, y: 0, width: iw + 20, height: Hh, fill: "transparent" });
  svg.append(hit);
  /** @param {PointerEvent} e */
  const move = (e) => {
    const r = svg.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    let best = 0;
    for (let i = 1; i < series.length; i++) if (Math.abs(x(i) - px) < Math.abs(x(best) - px)) best = i;
    const s = series[best];
    const cx = x(best);
    cross.setAttribute("x1", String(cx));
    cross.setAttribute("x2", String(cx));
    const bx = Math.min(W - m.r - 190, Math.max(m.l, cx - 95));
    const by = y(s.accuracy) > Hh / 2 ? m.t : Hh - m.b - 48;
    box.setAttribute("x", String(bx));
    box.setAttribute("y", String(by));
    t1.setAttribute("x", String(bx + 10));
    t1.setAttribute("y", String(by + 18));
    t2.setAttribute("x", String(bx + 10));
    t2.setAttribute("y", String(by + 35));
    t1.textContent = `${Math.round(s.accuracy * 100)}% · ${s.correct}/${s.asked}`;
    t2.textContent = `${exerciseName(s.exercise)}, ${new Date(s.start).toLocaleDateString()}`;
    tip.setAttribute("visibility", "visible");
  };
  hit.addEventListener("pointermove", move);
  hit.addEventListener("pointerdown", move);
  hit.addEventListener("pointerleave", () => tip.setAttribute("visibility", "hidden"));
}

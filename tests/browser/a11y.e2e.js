/* Earshot · © 2026 Silverlight DevTech. All rights reserved. */
// Accessibility checks on every view (no axe-core: no npm): accessible
// names, 44 px targets, WCAG AA text contrast, one h1 per view, visible
// keyboard focus, and the reduced-motion rule.
(async () => {
  const results = [];
  const check = (name, ok, detail) => results.push({ name, ok: Boolean(ok), detail: ok ? undefined : detail });
  const $ = (id) => document.getElementById(id);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const waitFor = async (fn, ms = 10000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      const v = await fn();
      if (v) return v;
      await sleep(30);
    }
    return null;
  };
  const press = async (key) => {
    const before = window.__cdpKeysDone || 0;
    window.__cdpKey(key);
    await waitFor(() => (window.__cdpKeysDone || 0) > before, 5000);
    await sleep(60);
  };
  const app = await waitFor(() => window.__earshot);
  if (!app) return [{ name: "app loaded", ok: false }];
  const dark = matchMedia("(prefers-color-scheme: dark)").matches;
  const theme = dark ? "dark" : "light";

  const visible = (el) => {
    if (el.closest("[hidden]") || el.closest(".visually-hidden")) return false;
    const cs = getComputedStyle(el);
    if (cs.display === "none" || cs.visibility === "hidden") return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };
  const nameOf = (el) =>
    (el.getAttribute("aria-label") ||
      (el.getAttribute("aria-labelledby") || "").split(/\s+/).map((id) => $(id)?.textContent || "").join(" ") ||
      (el.labels && el.labels[0] && el.labels[0].textContent) ||
      el.closest("label")?.textContent ||
      el.textContent ||
      el.getAttribute("title") ||
      "").trim();
  const parse = (c) => {
    let m = c.match(/rgba?\(([^)]+)\)/);
    if (m) {
      const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number);
      return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
    }
    m = c.match(/color\(srgb ([^)]+)\)/);
    if (m) {
      const p = m[1].split(/[ /]+/).filter(Boolean).map(Number);
      return [p[0] * 255, p[1] * 255, p[2] * 255, p.length > 3 ? p[3] : 1];
    }
    return [0, 0, 0, 0];
  };
  const lum = ([r, g, b]) => {
    const f = (v) => {
      v /= 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const bgOf = (el) => {
    // Blend backgrounds from the element up to the page.
    const layers = [];
    for (let e = el; e; e = e.parentElement) {
      const c = parse(getComputedStyle(e).backgroundColor);
      if (c[3] > 0) layers.push(c);
      if (c[3] >= 1) break;
    }
    let out = [255, 255, 255];
    if (!layers.length || layers[layers.length - 1][3] < 1) out = dark ? [0, 0, 0] : [255, 255, 255];
    for (const c of layers.reverse()) out = out.map((v, i) => v * (1 - c[3]) + c[i] * c[3]);
    return out;
  };
  const contrast = (a, b) => {
    const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
    return (x + 0.05) / (y + 0.05);
  };

  const audit = (label) => {
    const controls = [...document.querySelectorAll("button, a[href], input, select, summary, [tabindex]:not([tabindex='-1'])")].filter((el) => {
      if (el.matches("input[type=checkbox], input[type=radio], input[type=file]")) return true; // counted via their label
      return visible(el);
    });
    const unnamed = controls.filter((el) => !nameOf(el)).map((el) => el.outerHTML.slice(0, 80));
    check(`${label} (${theme}): every control has an accessible name`, unnamed.length === 0, unnamed.join(" | "));
    // Target size: the clickable box (the label, for checkboxes and radios).
    const small = [];
    for (const el of controls) {
      const target = el.matches("input[type=checkbox], input[type=radio], input[type=file]") ? el.closest("label") : el;
      if (!target || !visible(target)) continue;
      if (target.matches(".skip-link")) continue;
      const r = target.getBoundingClientRect();
      if (r.width < 44 - 0.5 || r.height < 44 - 0.5) small.push(`${nameOf(el).slice(0, 30)} ${Math.round(r.width)}×${Math.round(r.height)}`);
    }
    check(`${label} (${theme}): targets are at least 44 px`, small.length === 0, small.slice(0, 6).join(" | "));
    // Text contrast.
    const low = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (!n.textContent.trim()) continue;
      const el = n.parentElement;
      if (!el || !visible(el) || el.closest("svg") || el.closest("button:disabled") || el.closest("[aria-hidden=true]") && !el.closest("kbd")) continue;
      const cs = getComputedStyle(el);
      const fg = parse(cs.color);
      const ratio = contrast(fg, bgOf(el));
      const size = parseFloat(cs.fontSize);
      const large = size >= 24 || (size >= 18.66 && Number(cs.fontWeight) >= 700);
      if (ratio < (large ? 3 : 4.5)) low.push(`"${n.textContent.trim().slice(0, 24)}" ${ratio.toFixed(2)}`);
    }
    check(`${label} (${theme}): text contrast meets WCAG AA`, low.length === 0, low.slice(0, 6).join(" | "));
    const h1s = [...document.querySelectorAll("h1")].filter(visible);
    check(`${label} (${theme}): one visible h1`, h1s.length === 1, h1s.map((h) => h.textContent).join(", "));
  };

  const go = async (view) => {
    document.querySelector(`.tab[data-view="${view}"]`).click();
    await sleep(80);
  };

  check("reduced motion turns transitions off", [...document.styleSheets].some((s) =>
    [...s.cssRules].some((r) => r.media && /prefers-reduced-motion: reduce/.test(r.media.mediaText))));

  audit("practice setup");
  // Keyboard focus is visible: Tab from the top lands on the skip link, then on a control with a focus ring.
  document.body.focus();
  await press("Tab");
  await press("Tab");
  const focused = document.activeElement;
  const ring = focused && getComputedStyle(focused).boxShadow;
  check(`(${theme}) keyboard focus is visible`, focused && focused !== document.body && ring && ring !== "none", `${focused?.outerHTML.slice(0, 60)} ${ring}`);

  $("start").focus();
  await press("Enter");
  await waitFor(() => app.run && app.run.q);
  audit("practice question");
  await press("1");
  await sleep(50);
  audit("practice feedback");
  app.audio.stop();
  await press("Escape");

  await go("learn");
  audit("learn");
  const keys = $("piano").querySelectorAll(".key");
  check("the piano keys are buttons with note names", keys.length > 20 && [...keys].every((k) => k.tagName === "BUTTON" && nameOf(k)));
  await go("progress");
  audit("progress");
  await go("settings");
  audit("settings");
  await go("practice");
  app.audio.stop();
  return results;
})();

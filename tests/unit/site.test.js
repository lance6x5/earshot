/* Earshot · © 2026 Silverlight DevTech. All rights reserved. */
// The published site: versions agree, the service worker caches exactly
// the app's files, every URL is relative (it lives under /earshot/), no
// third-party origins, copyright headers, storage and the local server.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { ROOT, startServer } from "../../scripts/serve.mjs";
import { VERSION } from "../../src/version.js";
import { sanitizeSettings, defaultSettings, exportData, parseImport } from "../../src/app/storage.js";
import { emptyStats, recordAnswer } from "../../src/practice/stats.js";

const read = (/** @type {string} */ rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");
/** @param {string} dir @returns {string[]} */
function walk(dir) {
  return fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((d) => {
    const rel = path.posix.join(dir, d.name);
    return d.isDirectory() ? walk(rel) : [rel];
  });
}

test("package.json, sw.js, src/version.js and the changelog agree on the version", () => {
  const pkg = JSON.parse(read("package.json"));
  const sw = /const VERSION = "([^"]+)"/.exec(read("sw.js"))?.[1];
  const changelog = /^## (\S+) — \d{4}-\d{2}-\d{2}$/m.exec(read("CHANGELOG.md"))?.[1];
  assert.equal(sw, pkg.version);
  assert.equal(VERSION, pkg.version);
  assert.equal(changelog, pkg.version);
  assert.ok(read("CHANGELOG.md").startsWith("# Changelog\n\n## "));
});

test("package.json is private, dependency-free and unlicensed", () => {
  const pkg = JSON.parse(read("package.json"));
  assert.equal(pkg.name, "earshot");
  assert.equal(pkg.private, true);
  assert.equal(pkg.type, "module");
  assert.equal(pkg.license, "UNLICENSED");
  assert.equal(pkg.author, "Silverlight DevTech");
  assert.ok(!pkg.dependencies && !pkg.devDependencies);
  for (const s of ["serve", "test", "typecheck"]) assert.ok(pkg.scripts[s], s);
});

test("the service worker precaches exactly the app's files", () => {
  const src = read("sw.js");
  const block = src.slice(src.indexOf("PRECACHE-START"), src.indexOf("PRECACHE-END"));
  const listed = [...block.matchAll(/"([^"]+)"/g)].map((m) => m[1]).filter((p) => p !== "./");
  const expected = ["index.html", "manifest.webmanifest", ...walk("icons"), ...walk("src")].sort();
  assert.deepEqual(listed.slice().sort(), expected);
  for (const p of listed) assert.ok(!p.startsWith("/"), `${p} is relative`);
  assert.ok(block.includes('"./"'));
});

test("every URL is relative, so the site works under /earshot/", () => {
  const html = read("index.html");
  for (const m of html.matchAll(/\b(?:href|src)="([^"]+)"/g)) {
    assert.ok(!m[1].startsWith("/") && !/^https?:/.test(m[1]) || m[1].startsWith("#"), `index.html: ${m[1]}`);
  }
  const manifest = JSON.parse(read("manifest.webmanifest"));
  assert.equal(manifest.start_url, "./");
  assert.equal(manifest.scope, "./");
  for (const icon of manifest.icons) {
    assert.ok(!icon.src.startsWith("/"));
    assert.ok(fs.existsSync(path.join(ROOT, icon.src)), icon.src);
  }
  assert.match(read("src/app/main.js"), /serviceWorker\.register\("sw\.js"\)/);
  for (const f of walk("src").filter((f) => f.endsWith(".js"))) {
    for (const m of read(f).matchAll(/from "([^"]+)"/g)) assert.ok(m[1].startsWith("."), `${f}: ${m[1]}`);
  }
  assert.ok(fs.existsSync(path.join(ROOT, ".nojekyll")));
});

test("the app makes no network requests and allows only its own origin", () => {
  const html = read("index.html");
  const csp = /http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(html)?.[1] ?? "";
  assert.match(csp, /default-src 'self'/);
  assert.match(csp, /script-src 'self'(;|$)/);
  assert.match(csp, /connect-src 'self'/);
  assert.doesNotMatch(csp, /https?:|\*/);
  for (const f of walk("src")) {
    const text = read(f);
    assert.doesNotMatch(text, /\bfetch\(|XMLHttpRequest|WebSocket|sendBeacon|https?:\/\/(?!www\.w3\.org\/2000\/svg)/, f);
  }
});

test("every first-party source file starts with the copyright header", () => {
  const files = [
    "index.html", "sw.js", "start.cmd", "start.command", "README.md",
    ...walk("src"), ...walk("scripts"), ...walk("tests"),
  ].filter((f) => /\.(js|mjs|css|html|ps1|cmd|command|md)$/.test(f) || /start\./.test(f));
  for (const f of files) {
    const head = read(f).split(/\r?\n/).slice(0, 3).join("\n");
    assert.match(head, /Earshot · © 2026 Silverlight DevTech\. All rights reserved\./, f);
  }
  assert.match(read("icons/icon.svg"), /Earshot · © 2026 Silverlight DevTech/);
});

test("settings from storage are sanitized", () => {
  assert.deepEqual(sanitizeSettings(null), defaultSettings());
  const s = sanitizeSettings({ volume: 4, a4: 450, voice: "organ", exercise: "nope", practice: { adaptive: false, chords: { items: ["maj", "min"], inversions: 1 } } });
  assert.equal(s.volume, defaultSettings().volume);
  assert.equal(s.a4, 440);
  assert.equal(s.voice, "epiano");
  assert.equal(s.exercise, "intervals");
  assert.equal(s.practice.adaptive, false);
  assert.deepEqual(s.practice.chords, { items: ["maj", "min"], inversions: true });
  assert.equal(sanitizeSettings({ a4: 432 }).a4, 432);
  assert.equal(sanitizeSettings({ a4: 442 }).a4, 442);
});

test("export and import round-trip; foreign files are refused", () => {
  const stats = emptyStats();
  recordAnswer(stats, { exercise: "intervals", item: "P5", answered: "P4", correct: false, at: "t" });
  const file = JSON.stringify(exportData(defaultSettings(), stats, new Date("2026-11-30T12:00:00Z")));
  const back = parseImport(file);
  assert.deepEqual(back.stats, stats);
  assert.deepEqual(back.settings, defaultSettings());
  assert.throws(() => parseImport("not json"), /valid JSON/);
  assert.throws(() => parseImport(JSON.stringify({ app: "other" })), /exported from Earshot/);
  assert.throws(() => parseImport(JSON.stringify({ app: "earshot", stats: { format: 1 } })), /progress data/);
});

test("the local server serves the app under a sub-path, and nothing outside it", async () => {
  const server = await startServer({ port: 0, base: "/earshot/" });
  try {
    const port = /** @type {import("node:net").AddressInfo} */ (server.address()).port;
    const get = (/** @type {string} */ p) => fetch(`http://127.0.0.1:${port}${p}`, { redirect: "manual" });
    const home = await get("/earshot/");
    assert.equal(home.status, 200);
    assert.match(await home.text(), /<title>Earshot/);
    assert.equal((await get("/earshot/sw.js")).status, 200);
    assert.equal((await get("/earshot/.nojekyll")).status, 200);
    const redirect = await get("/earshot");
    assert.equal(redirect.status, 301);
    assert.equal(redirect.headers.get("location"), "/earshot/");
    assert.equal((await get("/")).status, 404);
    assert.equal((await get("/index.html")).status, 404);
    assert.equal((await get("/earshot/.git/config")).status, 404);
    assert.equal((await get("/earshot/../package.json")).status, 404);
  } finally {
    server.closeAllConnections();
    await new Promise((r) => server.close(r));
  }
});

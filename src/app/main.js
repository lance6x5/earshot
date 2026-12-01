/* Earshot · © 2026 Silverlight DevTech. All rights reserved. */
// @ts-check
// App wiring: views, the practice loop, the Learn panel, progress and settings.
import { AudioEngine, renderOffline } from "../audio/synth.js";
import { EXERCISES, choiceMusic, generateQuestion, itemName, itemsFor, playbackLength } from "../practice/questions.js";
import {
  accuracyRows, confusionMatrix, emptyStats, recentMisses, recordAnswer, sessionSeries, startSession, topConfusions, totals,
} from "../practice/stats.js";
import { clearAll, exportData, load, parseImport, save } from "./storage.js";
import { learnSections } from "./learn.js";
import { renderStaff } from "../ui/staff.js";
import { createPiano } from "../ui/piano.js";
import { renderSessionChart } from "../ui/chart.js";
import { midiOf, parseNote, prettyName, spellMidi } from "../theory/notes.js";
import { buildChord } from "../theory/chords.js";
import { VERSION } from "../version.js";

/** @typedef {import("../practice/questions.js").ExerciseId} ExerciseId */
/** @typedef {import("../practice/questions.js").Question} Question */
/** @typedef {import("../theory/notes.js").Note} Note */

document.getElementById("boot-error")?.remove();

/** @template {HTMLElement} T @param {string} id @returns {T} */
const $ = (id) => /** @type {T} */ (document.getElementById(id));
/** @param {string} id */
const svg$ = (id) => /** @type {SVGSVGElement} */ (/** @type {unknown} */ (document.getElementById(id)));

let { settings, stats } = load();
const audio = new AudioEngine();
audio.volumeLevel = settings.volume;
audio.a4 = settings.a4;
audio.voice = settings.voice;
const persist = () => save(settings, stats);

/** Answer keys, in order: 1–9, 0, then letters that aren't shortcuts. */
const ANSWER_KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0", "Q", "W", "E", "T", "Y", "U", "I", "O", "P"];
const exerciseName = (/** @type {string} */ id) => EXERCISES.find((e) => e.id === id)?.name ?? id;

// ---------------------------------------------------------------- views

/** @typedef {"practice" | "learn" | "progress" | "settings"} ViewName */
/** @type {ViewName} */
let view = "practice";
/** @param {ViewName} name @param {{ focus?: boolean }} [o] */
function showView(name, { focus = true } = {}) {
  view = name;
  for (const b of document.querySelectorAll(".tab")) {
    const on = /** @type {HTMLElement} */ (b).dataset.view === name;
    if (on) b.setAttribute("aria-current", "page");
    else b.removeAttribute("aria-current");
  }
  for (const s of document.querySelectorAll(".view")) /** @type {HTMLElement} */ (s).hidden = s.id !== `view-${name}`;
  if (name !== "practice") audio.stop();
  if (name === "progress") renderProgress();
  if (focus) {
    const h = run && name === "practice" ? $("prompt") : document.querySelector(`#view-${name} h1`);
    /** @type {HTMLElement | null} */ (h)?.focus();
  }
}
for (const b of document.querySelectorAll(".tab")) {
  b.addEventListener("click", () => showView(/** @type {any} */ (/** @type {HTMLElement} */ (b).dataset.view)));
}

// ---------------------------------------------------------------- practice setup

const radios = /** @type {NodeListOf<HTMLInputElement>} */ (document.querySelectorAll('input[name="exercise"]'));
for (const r of radios) {
  r.checked = r.value === settings.exercise;
  r.addEventListener("change", () => {
    settings.exercise = /** @type {ExerciseId} */ (r.value);
    persist();
    renderOptions();
  });
}
const adaptiveBox = /** @type {HTMLInputElement} */ ($("adaptive"));
adaptiveBox.checked = settings.practice.adaptive;
adaptiveBox.addEventListener("change", () => {
  settings.practice.adaptive = adaptiveBox.checked;
  persist();
});

/**
 * @param {HTMLElement} parent @param {string} legend
 * @param {{ value: string, label: string, checked: boolean }[]} options
 * @param {(values: string[]) => void} onChange
 */
function checkboxGroup(parent, legend, options, onChange) {
  const fs = document.createElement("fieldset");
  fs.className = "check-group";
  const lg = document.createElement("legend");
  lg.textContent = legend;
  fs.append(lg);
  for (const o of options) {
    const label = document.createElement("label");
    label.className = "chip";
    const input = document.createElement("input");
    input.type = "checkbox";
    input.value = o.value;
    input.checked = o.checked;
    input.addEventListener("change", () => {
      onChange([...fs.querySelectorAll("input:checked")].map((i) => /** @type {HTMLInputElement} */ (i).value));
      persist();
      validateOptions();
    });
    const span = document.createElement("span");
    span.textContent = o.label;
    label.append(input, span);
    fs.append(label);
  }
  parent.append(fs);
}

function renderOptions() {
  const body = $("options-body");
  body.replaceChildren();
  const p = settings.practice;
  const ex = settings.exercise;
  if (ex === "melody") {
    checkboxGroup(body, "Melody length", [3, 4].map((l) => ({ value: String(l), label: `${l} notes`, checked: p.melody.lengths.includes(l) })),
      (v) => { p.melody.lengths = v.map(Number); });
  } else {
    const group = p[ex];
    checkboxGroup(body, ex === "intervals" ? "Intervals" : ex === "chords" ? "Chords" : "Scales and modes",
      itemsFor(ex).map((i) => ({ value: i.id, label: i.name, checked: group.items.includes(i.id) })),
      (v) => { group.items = v; });
  }
  if (ex === "intervals") {
    checkboxGroup(body, "Played", ["ascending", "descending", "harmonic"].map((d) => ({
      value: d, label: d === "harmonic" ? "Together (harmonic)" : d[0].toUpperCase() + d.slice(1), checked: p.intervals.directions.includes(/** @type {any} */ (d)),
    })), (v) => { p.intervals.directions = /** @type {any} */ (v); });
  }
  if (ex === "chords") {
    checkboxGroup(body, "Voicing", [{ value: "inv", label: "Include inversions", checked: p.chords.inversions }], (v) => { p.chords.inversions = v.length > 0; });
  }
  if (ex === "scales") {
    checkboxGroup(body, "Direction", [{ value: "desc", label: "Sometimes descending", checked: p.scales.descending }], (v) => { p.scales.descending = v.length > 0; });
  }
  validateOptions();
}

/** @returns {string | null} what's missing, if anything */
function optionsProblem() {
  const p = settings.practice;
  switch (settings.exercise) {
    case "intervals":
      if (p.intervals.items.length < 2) return "Choose at least two intervals.";
      if (!p.intervals.directions.length) return "Choose at least one way to play them.";
      return null;
    case "chords": return p.chords.items.length < 2 ? "Choose at least two chords." : null;
    case "scales": return p.scales.items.length < 2 ? "Choose at least two scales or modes." : null;
    case "melody": return p.melody.lengths.length ? null : "Choose a melody length.";
  }
}
function validateOptions() {
  const problem = optionsProblem();
  const err = $("options-error");
  err.hidden = !problem;
  err.textContent = problem ?? "";
  /** @type {HTMLButtonElement} */ ($("start")).disabled = Boolean(problem);
}

// ---------------------------------------------------------------- practice run

/**
 * @type {null | {
 *   exercise: ExerciseId, sessionId: string, asked: number, correct: number,
 *   history: string[], q: Question, answered: string | null,
 * }}
 */
let run = null;

$("start").addEventListener("click", async () => {
  if (optionsProblem()) return;
  void audio.ensure(); // inside the user gesture, so the browser allows sound
  const session = startSession(stats, settings.exercise, new Date().toISOString());
  run = { exercise: settings.exercise, sessionId: session.id, asked: 0, correct: 0, history: [], q: /** @type {any} */ (null), answered: null };
  $("practice-setup").hidden = true;
  $("practice-run").hidden = false;
  $("run-title").textContent = exerciseName(run.exercise);
  nextQuestion();
});

function nextQuestion() {
  if (!run) return;
  const ex = run.exercise;
  const q = generateQuestion(ex, settings.practice, {
    rng: Math.random,
    tallies: stats.items[ex] ?? {},
    recentMisses: recentMisses(stats, ex),
    history: run.history,
  });
  run.q = q;
  run.answered = null;
  run.history.push(q.item);
  $("prompt").textContent = q.prompt;
  $("feedback").textContent = "";
  $("feedback").className = "feedback";
  $("reveal").hidden = true;
  const box = $("choices");
  box.replaceChildren();
  box.classList.toggle("is-melody", ex === "melody");
  q.choices.forEach((c, i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "choice";
    b.dataset.id = c.id;
    const key = ANSWER_KEYS[i];
    if (key) {
      b.setAttribute("aria-keyshortcuts", key);
      const k = document.createElement("kbd");
      k.textContent = key;
      k.setAttribute("aria-hidden", "true");
      b.append(k);
    }
    const label = document.createElement("span");
    label.textContent = c.label;
    if (c.spoken) label.setAttribute("aria-label", c.spoken);
    b.append(label);
    b.addEventListener("click", () => answer(c.id));
    box.append(b);
  });
  updateScore();
  $("prompt").focus();
  if (ex === "melody") void playMelodyWithReference(q);
  else void playEvents(q.play);
}

/** @param {import("../practice/questions.js").PlayEvent[]} events */
async function playEvents(events) {
  await audio.play(events);
  meterLoop(playbackLength(events));
}

/** Melody questions start with the key's chord, then the tune. @param {Question} q */
function playMelodyWithReference(q) {
  const offset = playbackLength(q.reference) + 0.5;
  return playEvents([...q.reference, ...q.play.map((e) => ({ ...e, at: e.at + offset }))]);
}

let meterUntil = 0;
/** A small level meter while sound plays (decorative). @param {number} seconds */
function meterLoop(seconds) {
  const bar = $("meter-bar");
  const start = meterUntil > performance.now();
  meterUntil = performance.now() + seconds * 1000 + 600;
  if (start) return;
  const tick = () => {
    const level = Math.min(1, audio.level() * 6);
    bar.style.setProperty("--level", level.toFixed(3));
    if (performance.now() < meterUntil) requestAnimationFrame(tick);
    else bar.style.setProperty("--level", "0");
  };
  requestAnimationFrame(tick);
}

/** @param {string} choiceId */
function answer(choiceId) {
  if (!run || run.answered) return;
  const q = run.q;
  const correct = choiceId === q.answer;
  run.answered = choiceId;
  run.asked++;
  if (correct) run.correct++;
  recordAnswer(stats, {
    exercise: q.exercise,
    item: q.item,
    answered: q.exercise === "melody" ? (correct ? q.item : "miss") : choiceId,
    correct,
    at: new Date().toISOString(),
    sessionId: run.sessionId,
  });
  persist();

  const label = (/** @type {string} */ id) => q.choices.find((c) => c.id === id)?.label ?? id;
  for (const b of /** @type {NodeListOf<HTMLButtonElement>} */ ($("choices").querySelectorAll(".choice"))) {
    const id = b.dataset.id;
    b.disabled = true;
    if (id === q.answer) b.classList.add("is-right");
    else if (id === choiceId) b.classList.add("is-wrong");
  }
  const fb = $("feedback");
  fb.className = `feedback ${correct ? "is-right" : "is-wrong"}`;
  fb.textContent = correct
    ? `Correct! ${q.reveal}.`
    : `Not quite: you chose ${label(choiceId)}. It was ${q.reveal}.`;

  $("reveal").hidden = false;
  $("hear-mine").hidden = correct;
  const harmonic = q.exercise === "chords" || q.mode === "harmonic";
  renderStaff(svg$("run-staff"), {
    chords: harmonic ? [q.notes] : (q.mode === "descending" ? q.notes.slice().reverse() : q.notes).map((n) => [n]),
  });
  updateScore();
  $("next").focus();
  // Feedback plays the right answer.
  void playEvents(q.play);
}

function updateScore() {
  if (!run) return;
  $("run-score").textContent = `${run.correct} of ${run.asked} right · streak ${stats.streak.current}`;
}

function endRun() {
  if (!run) return;
  audio.stop();
  const s = stats.sessions.find((x) => x.id === run?.sessionId);
  if (s && s.asked === 0) stats.sessions.splice(stats.sessions.indexOf(s), 1);
  persist();
  run = null;
  $("practice-run").hidden = true;
  $("practice-setup").hidden = false;
  $("practice-title").focus();
}

$("replay").addEventListener("click", () => run && void playEvents(run.q.play));
$("reference").addEventListener("click", () => run && void playEvents(run.q.reference));
$("hear-right").addEventListener("click", () => run && void playEvents(run.q.play));
$("hear-mine").addEventListener("click", () => {
  if (run?.answered) void playEvents(choiceMusic(run.q, run.answered).play);
});
$("next").addEventListener("click", nextQuestion);
$("end").addEventListener("click", endRun);

// ---------------------------------------------------------------- keyboard

/** @param {EventTarget | null} t */
const isTyping = (t) => t instanceof HTMLElement && (t.matches("input, select, textarea") || t.isContentEditable);
/** @param {EventTarget | null} t */
const isControl = (t) => t instanceof HTMLElement && t.matches("button, a, summary, label, input, select, textarea");

document.addEventListener("keydown", (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target)) return;
  if (view === "learn") {
    if (e.repeat) return;
    if (piano.handleKey(e)) e.preventDefault();
    return;
  }
  if (view !== "practice" || !run) return;
  const key = e.key.length === 1 ? e.key.toUpperCase() : e.key;
  if (key === "Escape") { e.preventDefault(); endRun(); return; }
  // Space and Enter keep their usual meaning on a focused button.
  if ((key === " " || key === "Enter") && isControl(e.target)) return;
  if (key === " ") { e.preventDefault(); void playEvents(run.q.play); return; }
  if (key === "Enter") { if (run.answered) { e.preventDefault(); nextQuestion(); } return; }
  if (key === "R") { e.preventDefault(); void playEvents(run.q.reference); return; }
  const i = ANSWER_KEYS.indexOf(key);
  if (i >= 0 && i < run.q.choices.length && !run.answered) {
    e.preventDefault();
    answer(run.q.choices[i].id);
  }
});

// ---------------------------------------------------------------- learn

const sections = learnSections();
let topic = sections[0].topics[0];
let topicKey = `${sections[0].id}:${topic.id}`;
const nav = $("learn-nav");
for (const s of sections) {
  const h = document.createElement("h2");
  h.className = "learn-nav-title";
  h.textContent = s.name;
  const list = document.createElement("div");
  list.className = "learn-nav-list";
  for (const t of s.topics) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "topic-btn";
    b.textContent = t.title.split(" · ")[0].replace(/ \(.*\)$/, "");
    b.setAttribute("aria-pressed", "false");
    b.addEventListener("click", () => {
      topic = t;
      topicKey = `${s.id}:${t.id}`;
      renderTopic();
      void playTopic();
    });
    b.dataset.topic = `${s.id}:${t.id}`;
    list.append(b);
  }
  nav.append(h, list);
}
function renderTopic() {
  for (const b of nav.querySelectorAll(".topic-btn")) {
    b.setAttribute("aria-pressed", String(/** @type {HTMLElement} */ (b).dataset.topic === topicKey));
  }
  $("topic-title").textContent = topic.title;
  $("topic-text").textContent = topic.text;
  renderStaff(svg$("learn-staff"), { chords: topic.chords });
  piano.highlight(topic.chords.flat().map(midiOf));
}
function playTopic() {
  let at = 0;
  const events = topic.chords.map((notes) => {
    const e = { notes, at, dur: notes.length > 1 ? 1.4 : 0.55 };
    at += notes.length > 1 ? 1.6 : 0.42;
    return e;
  });
  return audio.play(events);
}
$("topic-play").addEventListener("click", () => void playTopic());

/** @type {Note[]} */
const played = [];
const piano = createPiano($("piano"), {
  low: 48,
  high: 76,
  onPlay: (m) => {
    const n = spellMidi(m);
    void audio.playNote(n);
    const alt = spellMidi(m, { flats: true });
    $("piano-last").textContent = `You played ${prettyName(n)}${alt.letter !== n.letter ? ` (${prettyName(alt)})` : ""}.`;
    played.push(n);
    if (played.length > 8) played.shift();
    renderStaff(svg$("played-staff"), { chords: played.map((x) => [x]), caption: `Notes you played: ${played.map((x) => prettyName(x)).join(", ")}` });
  },
});
renderTopic();
renderStaff(svg$("played-staff"), { chords: [], caption: "Notes you play on the keyboard appear here." });

// ---------------------------------------------------------------- progress

/** @type {ExerciseId} */
let progressExercise = settings.exercise;
const seg = $("progress-exercise");
for (const e of EXERCISES) {
  const label = document.createElement("label");
  label.className = "seg";
  const input = document.createElement("input");
  input.type = "radio";
  input.name = "progress-exercise";
  input.value = e.id;
  input.checked = e.id === progressExercise;
  input.addEventListener("change", () => { progressExercise = e.id; renderProgress(); });
  const span = document.createElement("span");
  span.textContent = e.name;
  label.append(input, span);
  seg.append(label);
}

/** @param {number | null} v */
const pct = (v) => (v === null ? "–" : `${Math.round(v * 100)}%`);

function renderProgress() {
  const all = totals(stats);
  const tiles = [
    ["Answered", String(all.asked)],
    ["Accuracy", pct(all.accuracy)],
    ["Current streak", String(stats.streak.current)],
    ["Best streak", String(stats.streak.best)],
  ];
  $("tiles").replaceChildren(...tiles.map(([k, v]) => {
    const d = document.createElement("div");
    d.className = "tile";
    const value = document.createElement("span");
    value.className = "tile-value";
    value.textContent = v;
    const name = document.createElement("span");
    name.className = "tile-label";
    name.textContent = k;
    d.append(value, name);
    return d;
  }));

  const series = sessionSeries(stats, 30);
  renderSessionChart(svg$("history-chart"), series, exerciseName);
  const ht = /** @type {HTMLTableElement} */ ($("history-table"));
  ht.replaceChildren();
  ht.createCaption().textContent = "Recent sessions, newest first";
  const hh = ht.createTHead().insertRow();
  for (const h of ["Date", "Exercise", "Right", "Accuracy"]) th(hh, h, "col");
  const hb = ht.createTBody();
  for (const s of series.slice().reverse()) {
    const r = hb.insertRow();
    r.insertCell().textContent = new Date(s.start).toLocaleString();
    r.insertCell().textContent = exerciseName(s.exercise);
    r.insertCell().textContent = `${s.correct} of ${s.asked}`;
    r.insertCell().textContent = pct(s.accuracy);
  }
  if (!series.length) hb.insertRow().insertCell().textContent = "No sessions yet.";

  const ex = progressExercise;
  const ids = itemsFor(ex).map((i) => i.id);
  const at = /** @type {HTMLTableElement} */ ($("accuracy-table"));
  at.replaceChildren();
  at.createCaption().textContent = `${exerciseName(ex)}: accuracy per item`;
  const ah = at.createTHead().insertRow();
  for (const h of ["Item", "Asked", "Right", "Accuracy"]) th(ah, h, "col");
  const ab = at.createTBody();
  for (const row of accuracyRows(stats, ex, ids)) {
    const r = ab.insertRow();
    th(r, itemName(ex, row.id), "row");
    r.insertCell().textContent = String(row.asked);
    r.insertCell().textContent = String(row.correct);
    const c = r.insertCell();
    c.className = "acc-cell";
    const bar = document.createElement("span");
    bar.className = "acc-bar";
    bar.setAttribute("aria-hidden", "true");
    bar.style.setProperty("--w", String(row.accuracy ?? 0));
    const t = document.createElement("span");
    t.textContent = pct(row.accuracy);
    c.append(bar, t);
  }

  const list = $("top-confusions");
  list.replaceChildren();
  const mat = /** @type {HTMLTableElement} */ ($("matrix"));
  mat.replaceChildren();
  if (ex === "melody") {
    const li = document.createElement("li");
    li.textContent = "Melodies are scored right or wrong, so there's no mix-up table for them.";
    list.append(li);
    return;
  }
  const confusions = topConfusions(stats, ex, 5);
  for (const c of confusions) {
    const li = document.createElement("li");
    li.textContent = `${itemName(ex, c.asked)} heard as ${itemName(ex, c.answered)}: ${c.count} time${c.count === 1 ? "" : "s"} (${pct(c.rate)} of the times it was played)`;
    list.append(li);
  }
  if (!confusions.length) {
    const li = document.createElement("li");
    li.textContent = "No mix-ups yet.";
    list.append(li);
  }
  // Only show rows and columns that have come up, so the table stays readable.
  const m0 = confusionMatrix(stats, ex, ids);
  const used = ids.filter((id, i) => m0.rowTotals[i] > 0 || m0.counts.some((row) => row[i] > 0));
  if (!used.length) return;
  const m = confusionMatrix(stats, ex, used);
  mat.createCaption().textContent = "Confusion matrix: rows are what was played, columns what you answered. The diagonal is right answers.";
  const mh = mat.createTHead().insertRow();
  th(mh, "Played ↓ / Answered →", "col");
  for (const id of used) th(mh, short(ex, id), "col").title = itemName(ex, id);
  const mb = mat.createTBody();
  m.counts.forEach((row, i) => {
    const r = mb.insertRow();
    th(r, itemName(ex, used[i]), "row");
    row.forEach((n, j) => {
      const c = r.insertCell();
      c.textContent = n ? String(n) : "";
      const share = m.rowTotals[i] ? n / m.rowTotals[i] : 0;
      c.className = `cell ${i === j ? "diag" : "off"} level-${n ? Math.min(4, 1 + Math.floor(share * 4)) : 0}`;
      c.setAttribute("aria-label", `${itemName(ex, used[i])} answered as ${itemName(ex, used[j])}: ${n}`);
    });
  });
}
/** @param {HTMLTableRowElement} row @param {string} text @param {"col" | "row"} scope */
function th(row, text, scope) {
  const h = document.createElement("th");
  h.scope = scope;
  h.textContent = text;
  row.append(h);
  return h;
}
/** Short column headings for the matrix. @param {ExerciseId} ex @param {string} id */
function short(ex, id) {
  if (ex === "intervals") return id;
  if (ex === "chords") return ({ maj: "Maj", min: "Min", dim: "Dim", aug: "Aug", maj7: "Maj7", dom7: "Dom7", min7: "Min7", m7b5: "ø7", dim7: "°7" })[id] ?? id;
  return itemName(ex, id).split(" ")[0];
}

// ---------------------------------------------------------------- settings

const volume = /** @type {HTMLInputElement} */ ($("volume"));
volume.value = String(Math.round(settings.volume * 100));
const showVolume = () => { $("volume-out").textContent = `${volume.value}%`; };
showVolume();
volume.addEventListener("input", () => {
  settings.volume = Number(volume.value) / 100;
  audio.setVolume(settings.volume);
  showVolume();
});
volume.addEventListener("change", persist);
const tuning = /** @type {HTMLSelectElement} */ ($("tuning"));
tuning.value = String(settings.a4);
tuning.addEventListener("change", () => {
  settings.a4 = Number(tuning.value);
  audio.a4 = settings.a4;
  persist();
});
const voice = /** @type {HTMLSelectElement} */ ($("voice"));
voice.value = settings.voice;
voice.addEventListener("change", () => {
  settings.voice = voice.value === "piano" ? "piano" : "epiano";
  audio.voice = settings.voice;
  persist();
});
$("test-sound").addEventListener("click", () => {
  const root = parseNote("C4");
  void audio.play([{ notes: buildChord(root, "maj"), at: 0, dur: 1.4 }, { notes: [parseNote("A4")], at: 1.6, dur: 1 }]);
});

$("export").addEventListener("click", () => {
  const data = JSON.stringify(exportData(settings, stats), null, 2);
  const url = URL.createObjectURL(new Blob([data], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `earshot-progress-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  $("data-status").textContent = "Exported. The file is in your downloads.";
});
const importInput = /** @type {HTMLInputElement} */ ($("import"));
importInput.addEventListener("change", async () => {
  const file = importInput.files?.[0];
  importInput.value = "";
  if (!file) return;
  try {
    const data = parseImport(await file.text());
    if (!confirm("Replace the progress saved here with the imported file?")) return;
    settings = data.settings;
    stats = data.stats;
    audio.setVolume(settings.volume);
    audio.a4 = settings.a4;
    audio.voice = settings.voice;
    persist();
    $("data-status").textContent = `Imported ${totals(stats).asked} answers.`;
    location.reload();
  } catch (err) {
    $("data-status").textContent = err instanceof Error ? err.message : String(err);
  }
});
$("reset").addEventListener("click", () => {
  if (!confirm("Delete all your progress on this device? Export it first if you want to keep a copy.")) return;
  stats = emptyStats();
  clearAll();
  persist();
  $("data-status").textContent = "Progress reset.";
});
$("version").textContent = `version ${VERSION}`;

// ---------------------------------------------------------------- start

renderOptions();
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js").catch(() => { /* offline support is optional */ });
}
if (new URLSearchParams(location.search).has("debug")) {
  /** @type {any} */ (window).__earshot = {
    audio, renderOffline, parseNote, buildChord,
    get run() { return run; },
    get stats() { return stats; },
    get view() { return view; },
  };
}

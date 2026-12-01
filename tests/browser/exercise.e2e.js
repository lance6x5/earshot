/* Earshot · © 2026 Silverlight DevTech. All rights reserved. */
// An interval session driven only by real key presses (sent through the
// DevTools protocol, so they count as user gestures): start, answer right,
// go on, answer wrong, replay, end. Checks feedback, stats, storage and
// that sound actually came out of the AudioContext.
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
    await sleep(80);
  };
  // Highest output level seen within ms.
  const peakLevel = async (app, ms) => {
    let peak = 0;
    const end = Date.now() + ms;
    while (Date.now() < end) {
      peak = Math.max(peak, app.audio.level());
      await sleep(20);
    }
    return peak;
  };

  const app = await waitFor(() => window.__earshot);
  if (!app) return [{ name: "app loaded", ok: false }];
  check("served under the /earshot/ sub-path", location.pathname === "/earshot/", location.pathname);
  const urls = [...document.querySelectorAll("link[href], script[src]")].map((e) => e.getAttribute("href") ?? e.getAttribute("src"));
  check("every linked URL in the page is relative", urls.every((u) => !/^(\/|https?:)/.test(u)), urls.join(" "));
  check("no AudioContext before a user gesture", app.audio.ctx === null);

  // Intervals is the default exercise; press Enter on Start.
  const radio = document.querySelector('input[name="exercise"][value="intervals"]');
  check("intervals is the selected exercise", radio.checked);
  $("start").focus();
  await press("Enter");
  const started = await waitFor(() => app.run && app.run.q);
  check("Enter on Start begins an interval session", started && app.run.exercise === "intervals" && !$("practice-run").hidden);
  check("focus moves to the question", document.activeElement === $("prompt"), document.activeElement?.id);
  const choices = [...$("choices").querySelectorAll(".choice")];
  check("multiple-choice answers, each with a shortcut key", choices.length >= 2 && choices.every((b, i) => b.getAttribute("aria-keyshortcuts") === String(i + 1)));

  const running = await waitFor(() => app.audio.ctx?.state === "running", 5000);
  check("the AudioContext is running", running, app.audio.ctx?.state);
  const t0 = app.audio.ctx.currentTime;
  const level1 = await peakLevel(app, 700);
  check("the question is audible (analyser on the output)", level1 > 0.002, `level ${level1}`);
  check("the audio clock advances", app.audio.ctx.currentTime > t0);

  // Right answer by number key.
  const q1 = app.run.q;
  const right = q1.choices.findIndex((c) => c.id === q1.answer);
  await press(String(right + 1));
  const fb = $("feedback");
  check("the right answer gets 'Correct' feedback", /^Correct/.test(fb.textContent), fb.textContent);
  check("feedback is a polite live region for screen readers", fb.getAttribute("role") === "status" && fb.getAttribute("aria-live") === "polite");
  check("the right choice is marked", choices[right].classList.contains("is-right"));
  check("the staff shows both notes", $("run-staff").querySelectorAll(".notehead").length === 2);
  check("focus moves to Next", document.activeElement === $("next"), document.activeElement?.id);
  const level2 = await peakLevel(app, 700);
  check("feedback plays the correct answer", level2 > 0.002, `level ${level2}`);
  check("the streak counts the right answer", app.stats.streak.current === 1 && /1 of 1 right/.test($("run-score").textContent), $("run-score").textContent);

  // Enter on Next: a new question.
  await press("Enter");
  const moved = await waitFor(() => app.run.q !== q1 && !app.run.answered);
  check("Enter on Next asks a new question", moved);

  // Wrong answer.
  const q2 = app.run.q;
  const wrong = q2.choices.findIndex((c) => c.id !== q2.answer);
  const wrongId = q2.choices[wrong].id;
  await press(String(wrong + 1));
  const rightLabel = q2.choices.find((c) => c.id === q2.answer).label;
  check("a wrong answer says so and names the right one", /^Not quite/.test(fb.textContent) && fb.textContent.includes(rightLabel), fb.textContent);
  const buttons = [...$("choices").querySelectorAll(".choice")];
  check("the wrong choice and the right one are both marked",
    buttons[wrong].classList.contains("is-wrong") && buttons.some((b) => b.dataset.id === q2.answer && b.classList.contains("is-right")));
  check("'Hear your answer' is offered", !$("hear-mine").hidden);
  check("the confusion matrix records the mix-up", app.stats.confusion.intervals[q2.item][wrongId] >= 1);
  check("the streak resets, the best streak stays", app.stats.streak.current === 0 && app.stats.streak.best >= 1);

  // Space replays (from the question heading, not a button).
  app.audio.stop();
  await sleep(600);
  $("prompt").focus();
  await press("Space");
  const level3 = await peakLevel(app, 700);
  check("Space replays the question", level3 > 0.002, `level ${level3}`);

  const saved = JSON.parse(localStorage.getItem("earshot.v1") || "{}");
  const session = saved.stats?.sessions?.at(-1);
  check("the session is saved on this device", session && session.asked === 2 && session.correct === 1, JSON.stringify(session));

  await press("Escape");
  check("Escape ends the session", app.run === null && !$("practice-setup").hidden);

  // Progress shows the mix-up.
  document.querySelector('.tab[data-view="progress"]').click();
  await sleep(50);
  check("progress lists the mix-up", $("top-confusions").textContent.includes(" heard as "), $("top-confusions").textContent);
  check("progress draws a confusion matrix", $("matrix").querySelectorAll("tbody tr").length >= 1);
  check("the session history chart has a point", $("history-chart").querySelectorAll(".chart-dots circle").length >= 1);
  document.querySelector('.tab[data-view="practice"]').click();

  // Offline render of a chord: the synth itself makes sound.
  const r = await app.renderOffline(app.buildChord(app.parseNote("C4"), "dom7"));
  check("OfflineAudioContext render of a chord is non-silent", r.rms > 0.01 && r.peak <= 1, JSON.stringify(r));
  return results;
})();

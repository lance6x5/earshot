/* Earshot · © 2026 Silverlight DevTech. All rights reserved. */
// Offline, part 2 (server stopped): the app still loads and an exercise
// still starts.
(async () => {
  const results = [];
  const check = (name, ok, detail) => results.push({ name, ok: Boolean(ok), detail: ok ? undefined : detail });
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const waitFor = async (fn, ms = 10000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      const v = await fn();
      if (v) return v;
      await sleep(50);
    }
    return null;
  };
  const app = await waitFor(() => window.__earshot);
  check("the app loads with the server stopped", app);
  if (!app) return results;
  check("styles load from the cache", getComputedStyle(document.querySelector(".topbar")).position === "sticky");
  const before = window.__cdpKeysDone || 0;
  document.getElementById("start").focus();
  window.__cdpKey("Enter");
  await waitFor(() => (window.__cdpKeysDone || 0) > before);
  check("an exercise starts offline", await waitFor(() => app.run && app.run.q));
  app.audio.stop();
  return results;
})();

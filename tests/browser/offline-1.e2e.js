/* Earshot · © 2026 Silverlight DevTech. All rights reserved. */
// Offline, part 1: the service worker installs, controls the page and has
// cached every file of the app.
(async () => {
  const results = [];
  const check = (name, ok, detail) => results.push({ name, ok: Boolean(ok), detail: ok ? undefined : detail });
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const waitFor = async (fn, ms = 20000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      const v = await fn();
      if (v) return v;
      await sleep(50);
    }
    return null;
  };
  const reg = await waitFor(() => navigator.serviceWorker.getRegistration());
  check("a service worker is registered", reg);
  check("its scope is the app's sub-path", reg && new URL(reg.scope).pathname === "/earshot/", reg?.scope);
  await navigator.serviceWorker.ready;
  const controlled = await waitFor(() => navigator.serviceWorker.controller);
  check("the service worker controls the page", controlled);
  const keys = await caches.keys();
  const name = keys.find((k) => k.startsWith("earshot-"));
  const cached = name ? (await (await caches.open(name)).keys()).length : 0;
  check("the app's files are cached", cached >= 20, `${cached} entries in ${keys.join(", ")}`);
  return results;
})();

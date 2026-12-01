/* Earshot · © 2026 Silverlight DevTech. All rights reserved. */
// Local static server, Node built-ins only. Serves this computer only.
//   node scripts/serve.mjs                    http://localhost:5188/
//   node scripts/serve.mjs --port=5200        another port
//   node scripts/serve.mjs --base=/earshot/   serve under a sub-path, the way
//                                             GitHub Pages does: http://localhost:5188/earshot/
//   node scripts/serve.mjs --open             also open the browser
import http from "node:http";
import fs from "node:fs";
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const DEFAULT_PORT = 5188;

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".md": "text/plain; charset=utf-8",
};

/** "/earshot/" from "earshot", "/earshot" or "/earshot/"; "/" for none. @param {string} [base] */
export function normalizeBase(base = "/") {
  const parts = base.split("/").filter(Boolean);
  return parts.length ? `/${parts.join("/")}/` : "/";
}

/**
 * @param {{ base?: string }} [opts]
 * @returns {http.RequestListener}
 */
export function handler({ base = "/" } = {}) {
  const prefix = normalizeBase(base);
  return (req, res) => {
    if (req.method !== "GET" && req.method !== "HEAD") return send(res, 405, "Method not allowed");
    const url = new URL(req.url ?? "/", "http://x");
    let pathname;
    try {
      pathname = decodeURIComponent(url.pathname);
    } catch {
      return send(res, 400, "Bad request");
    }
    // Under a sub-path, "/earshot" redirects to "/earshot/" and anything
    // outside it is a 404, as on the real host.
    if (prefix !== "/") {
      if (pathname === prefix.slice(0, -1)) {
        res.writeHead(301, { Location: prefix + url.search });
        return res.end();
      }
      if (!pathname.startsWith(prefix)) return send(res, 404, "Not found");
      pathname = "/" + pathname.slice(prefix.length);
    }
    const file = path.resolve(ROOT, "." + (pathname.endsWith("/") ? pathname + "index.html" : pathname));
    const inside = path.relative(ROOT, file);
    const parts = inside.split(path.sep);
    // Stay inside the project and never serve dotfiles (.git, .claude, ...).
    // .nojekyll is the one exception: it's part of the published site.
    if (inside.startsWith("..") || path.isAbsolute(inside) || parts.some((p) => p.startsWith(".") && p !== ".nojekyll")) {
      return send(res, 404, "Not found");
    }
    fs.stat(file, (err, stat) => {
      if (err || !stat.isFile()) return send(res, 404, "Not found");
      res.writeHead(200, {
        "Content-Type": /** @type {Record<string,string>} */ (MIME)[path.extname(file).toLowerCase()] ?? "application/octet-stream",
        "Content-Length": stat.size,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
        "Referrer-Policy": "no-referrer",
      });
      if (req.method === "HEAD") return res.end();
      fs.createReadStream(file).pipe(res);
    });
  };
}

/** @param {http.ServerResponse} res @param {number} code @param {string} body */
function send(res, code, body) {
  res.writeHead(code, { "Content-Type": "text/plain; charset=utf-8" });
  res.end(body);
}

/**
 * @param {{ port?: number, host?: string, base?: string }} [opts]
 * @returns {Promise<http.Server>}
 */
export function startServer({ port = DEFAULT_PORT, host = "127.0.0.1", base = "/" } = {}) {
  const server = http.createServer(handler({ base }));
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, host, () => resolve(server));
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const portArg = process.argv.find((a) => a.startsWith("--port="));
  const baseArg = process.argv.find((a) => a.startsWith("--base="));
  const port = portArg ? Number(portArg.split("=")[1]) : process.env.PORT ? Number(process.env.PORT) : DEFAULT_PORT;
  const base = normalizeBase(baseArg ? baseArg.slice("--base=".length) : "/");
  const url = `http://localhost:${port}${base}`;
  try {
    await startServer({ port, base });
  } catch (err) {
    if (/** @type {NodeJS.ErrnoException} */ (err).code === "EADDRINUSE") {
      console.error(`Port ${port} is already in use. Earshot may already be running at ${url}`);
      console.error(`To use another port: node scripts/serve.mjs --port=${port + 1}`);
      if (process.argv.includes("--open")) openBrowser(url);
    } else {
      console.error(err instanceof Error ? err.message : err);
    }
    process.exit(1);
  }
  console.log(`Serving Earshot on this computer only: ${url}`);
  console.log("Ctrl+C to stop.");
  if (process.argv.includes("--open")) openBrowser(url);
}

/** Open the default browser, now that the server is listening. @param {string} url */
function openBrowser(url) {
  const [cmd, args] =
    process.platform === "win32" ? ["cmd", ["/c", "start", "", url]] :
    process.platform === "darwin" ? ["open", [url]] :
    ["xdg-open", [url]];
  spawn(cmd, args, { stdio: "ignore", detached: true }).on("error", () => {
    console.log(`Open ${url} in your browser.`);
  }).unref();
}

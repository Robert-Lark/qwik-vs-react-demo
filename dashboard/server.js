import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

// Read the Qwik build manifest to classify each chunk as framework vs app code
// based on its origins (node_modules → framework, src/ → app).
function loadQwikManifest() {
  const p = path.join(ROOT, "qwik-app/dist/q-manifest.json");
  if (!fs.existsSync(p)) return null;
  return JSON.parse(fs.readFileSync(p, "utf8"));
}
const qwikManifest = loadQwikManifest();

function classifyQwikChunkOrigin(chunkName) {
  if (!qwikManifest) return "unknown";
  const b = qwikManifest.bundles?.[chunkName];
  if (!b || !b.origins?.length) return "unknown";
  const allFramework = b.origins.every(
    (o) => o.includes("node_modules") || o.startsWith("@builder.io/") || o.startsWith("@qwik-")
  );
  const anyApp = b.origins.some((o) => o.startsWith("src/"));
  if (anyApp) return "app";
  if (allFramework) return "framework";
  return "unknown";
}
const REACT_PORT = 5173;
const QWIK_PORT = 5174;
const DASH_PORT = 3000;

const children = [];

function spawnChild(name, cmd, args, cwd) {
  const child = spawn(cmd, args, {
    cwd,
    env: { ...process.env, NODE_ENV: "production" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout.on("data", (b) => process.stdout.write(`[${name}] ${b}`));
  child.stderr.on("data", (b) => process.stderr.write(`[${name}] ${b}`));
  child.on("exit", (code) => console.log(`[${name}] exited ${code}`));
  children.push(child);
  return child;
}

function shutdown() {
  for (const c of children) {
    try {
      c.kill("SIGTERM");
    } catch {}
  }
  process.exit(0);
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

function waitForPort(port, timeoutMs = 30000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const tick = () => {
      const req = http.get(
        { hostname: "127.0.0.1", port, path: "/", timeout: 500 },
        (res) => {
          res.resume();
          resolve();
        }
      );
      req.on("error", () => {
        if (Date.now() - start > timeoutMs)
          reject(new Error(`port ${port} never came up`));
        else setTimeout(tick, 250);
      });
      req.on("timeout", () => req.destroy());
    };
    tick();
  });
}

function fetchText(url) {
  return new Promise((resolve, reject) => {
    http
      .get(url, (res) => {
        let data = "";
        res.setEncoding("utf8");
        res.on("data", (c) => (data += c));
        res.on("end", () => resolve({ status: res.statusCode, body: data }));
      })
      .on("error", reject);
  });
}

function fetchSize(url) {
  return new Promise((resolve, reject) => {
    http
      .get(url, (res) => {
        let bytes = 0;
        res.on("data", (c) => (bytes += c.length));
        res.on("end", () => resolve(bytes));
      })
      .on("error", reject);
  });
}

// Pull every <script src> and <link rel=modulepreload href> URL out of an SSR'd HTML doc.
function extractAssetUrls(html) {
  const urls = new Set();
  const scriptRe = /<script[^>]+src="([^"]+)"/g;
  const preloadRe = /<link[^>]+rel="modulepreload"[^>]+href="([^"]+)"/g;
  const preloadRe2 = /<link[^>]+href="([^"]+)"[^>]+rel="modulepreload"/g;
  for (const m of html.matchAll(scriptRe)) urls.add(m[1]);
  for (const m of html.matchAll(preloadRe)) urls.add(m[1]);
  for (const m of html.matchAll(preloadRe2)) urls.add(m[1]);
  return [...urls];
}

// Find chunks dynamically imported by inline <script> bodies — those execute on load too.
function extractInlineImports(html) {
  const urls = new Set();
  const re = /import\(["']([^"']+\.js)["']\)/g;
  for (const m of html.matchAll(re)) urls.add(m[1]);
  return [...urls];
}

// Element-level event handlers (on:click, on:input, etc.) — fire on user interaction.
function extractQwikElementHandlers(html) {
  const urls = new Set();
  const re = /\son:[a-z-]+="([^"]+\.js)#[^"]*"/g;
  for (const m of html.matchAll(re)) urls.add(m[1]);
  return [...urls];
}

// Document/window event handlers (on-document:qcinit, on-window:scroll, etc.) —
// init-style events like qcinit/qinit fire effectively on load.
function extractQwikDocumentHandlers(html) {
  const urls = new Set();
  const re = /\son-(?:document|window):[a-z-]+="([^"]+\.js)#[^"]*"/g;
  for (const m of html.matchAll(re)) urls.add(m[1]);
  return [...urls];
}

async function reactStats() {
  const html = await fetchText(`http://127.0.0.1:${REACT_PORT}/`);
  const urls = extractAssetUrls(html.body);
  // Both <script src> and <link rel=modulepreload> chunks execute on load
  // (modulepreload preloads dependencies the entry imports).
  const classified = await Promise.all(
    urls.map(async (u) => {
      const isFramework = /\/vendor-/.test(u);
      const bytes = await fetchSize(`http://127.0.0.1:${REACT_PORT}${u}`);
      return {
        url: u,
        bytes,
        category: isFramework ? "framework" : "app",
        executesOnLoad: true,
      };
    })
  );
  return {
    chunks: classified,
    sample: grabButton(html.body),
  };
}

async function qwikStats() {
  const html = await fetchText(`http://127.0.0.1:${QWIK_PORT}/`);

  const toBuildUrl = (u) => (u.startsWith("/") ? u : `/build/${u}`);
  const elementHandlers = new Set(
    extractQwikElementHandlers(html.body).map(toBuildUrl)
  );
  const documentHandlers = new Set(
    extractQwikDocumentHandlers(html.body).map(toBuildUrl)
  );
  const inlineImported = new Set(extractInlineImports(html.body));
  const scriptSrc = new Set();
  for (const m of html.body.matchAll(/<script[^>]+src="([^"]+)"/g))
    scriptSrc.add(m[1]);

  const allUrls = new Set([
    ...extractAssetUrls(html.body),
    ...inlineImported,
    ...elementHandlers,
    ...documentHandlers,
  ]);

  // "When" each chunk runs, derived from how it appears in the SSR'd HTML:
  //   - <script src> or inline import(...)   → executes on initial paint
  //   - on-document:qcinit / on-window:*     → executes on init events (load-time)
  //   - on:click=...                         → executes on user interaction
  //   - <link rel=modulepreload> only        → preloaded, not executed on load
  // "What" each chunk is, derived from the build manifest's origins:
  //   - origins under node_modules / @builder.io → framework
  //   - origins under src/                       → app code
  const classified = await Promise.all(
    [...allUrls].map(async (u) => {
      const bytes = await fetchSize(`http://127.0.0.1:${QWIK_PORT}${u}`);
      let when;
      if (scriptSrc.has(u) || inlineImported.has(u) || documentHandlers.has(u))
        when = "load";
      else if (elementHandlers.has(u)) when = "click";
      else when = "preloaded";
      const chunkName = u.replace(/^\/build\//, "");
      const what = classifyQwikChunkOrigin(chunkName);
      return { url: u, bytes, when, what };
    })
  );
  return {
    chunks: classified,
    sample: grabButton(html.body),
  };
}

function grabButton(html) {
  const m = html.match(/<button[\s\S]*?<\/button>/);
  return m ? m[0] : "(no button found)";
}

function summarizeReact(stats) {
  // React chunks all execute on load (entry + its modulepreload deps).
  let frameworkOnLoad = 0,
    appOnLoad = 0;
  for (const c of stats.chunks) {
    if (c.category === "framework") frameworkOnLoad += c.bytes;
    else appOnLoad += c.bytes;
  }
  return {
    frameworkOnLoad,
    frameworkPreloaded: 0,
    appOnLoad,
    appPreloaded: 0,
    appPerClickAvg: 0,
    handlerCount: 0,
    chunks: stats.chunks,
    sample: stats.sample,
  };
}

function summarizeQwik(stats) {
  // Cross-classify by (when × what) — drops the misleading "Qwik core counts as app".
  let frameworkOnLoad = 0,
    frameworkPreloaded = 0,
    appOnLoad = 0,
    appPreloaded = 0,
    appPerClickTotal = 0;
  for (const c of stats.chunks) {
    const isFramework = c.what !== "app";
    if (c.when === "load") {
      if (isFramework) frameworkOnLoad += c.bytes;
      else appOnLoad += c.bytes;
    } else if (c.when === "preloaded") {
      if (isFramework) frameworkPreloaded += c.bytes;
      else appPreloaded += c.bytes;
    } else if (c.when === "click") {
      // Only app-origin click handlers count toward "app code per click."
      // (Framework-origin click handlers, if any, would land in framework totals.)
      if (isFramework) frameworkOnLoad += c.bytes;
      else appPerClickTotal += c.bytes;
    }
  }
  const handlerCount = stats.chunks.filter(
    (c) => c.when === "click" && c.what === "app"
  ).length;
  return {
    frameworkOnLoad,
    frameworkPreloaded,
    appOnLoad,
    appPreloaded,
    appPerClickAvg: handlerCount
      ? Math.round(appPerClickTotal / handlerCount)
      : 0,
    handlerCount,
    chunks: stats.chunks,
    sample: stats.sample,
  };
}

console.log("Booting React (port 5173) and Qwik (port 5174)…");

spawnChild("react", "node", ["server.js"], path.join(ROOT, "react-app"));
spawnChild(
  "qwik",
  "npx",
  ["vite", "preview", "--port", String(QWIK_PORT), "--host", "127.0.0.1"],
  path.join(ROOT, "qwik-app")
);

await Promise.all([waitForPort(REACT_PORT), waitForPort(QWIK_PORT)]);
console.log("Both apps up.");

const app = express();

app.get("/api/stats", async (_req, res) => {
  try {
    const [react, qwik] = await Promise.all([reactStats(), qwikStats()]);
    res.json({
      react: summarizeReact(react),
      qwik: summarizeQwik(qwik),
    });
  } catch (e) {
    res.status(500).json({ error: String(e) });
  }
});

app.use(express.static(__dirname));

app.listen(DASH_PORT, () => {
  console.log(`\n  Dashboard ready → http://localhost:${DASH_PORT}\n`);
});

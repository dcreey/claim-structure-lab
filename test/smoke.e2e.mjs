#!/usr/bin/env node
// End-to-end Chrome-over-pipe smoke tests for Claim Structure Lab (lab rule 26).
// Serves dist/ locally and drives real user workflows in headless Google Chrome with zero external npm dependencies:
//   1. Browse & filter claims with URL state persistence
//   2. Side-by-side comparison updates URL and renders all 7 CONSPIR traits + AI copy box
//   3. Paste a claim on /analyze/ stays off URLs and outbound Ask links (copy-first)
//   4. Open a claim detail page & verify open data downloads (/data/claims.json, .csv, .schema.json)
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIST = path.resolve(process.argv[2] || path.join(ROOT, "dist"));

if (!fs.existsSync(path.join(DIST, "index.html"))) {
  console.error(`Missing built site at ${DIST}. Run "sh build.sh" first.`);
  process.exit(1);
}

const claims = JSON.parse(fs.readFileSync(path.join(DIST, "data/claims.json"), "utf8"));

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".csv": "text/csv; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
};

function resolveFile(urlPath) {
  const base = path.join(DIST, path.normalize(decodeURIComponent(urlPath)).replace(/^(\.\.[/\\])+/, ""));
  if (!base.startsWith(DIST)) return null;
  for (const f of [base, base + ".html", path.join(base, "index.html")]) {
    try {
      if (fs.statSync(f).isFile()) return f;
    } catch {
      /* next */
    }
  }
  return null;
}

const server = http.createServer((req, res) => {
  const f = resolveFile(new URL(req.url, "http://x").pathname);
  if (!f) {
    res.writeHead(404, { "content-type": "text/plain" });
    res.end("not found");
    return;
  }
  res.writeHead(200, { "content-type": TYPES[path.extname(f).toLowerCase()] || "application/octet-stream" });
  fs.createReadStream(f).pipe(res);
});
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const ORIGIN = `http://127.0.0.1:${server.address().port}`;

const chromePath =
  process.env.CHROME ||
  (process.platform === "darwin" ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" : "google-chrome");
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "csl-smoke-"));
const flags = [
  "--headless=new",
  "--remote-debugging-pipe",
  `--user-data-dir=${profile}`,
  "--no-first-run",
  "--no-default-browser-check",
  "--disable-gpu",
  "--disable-extensions",
  "--mute-audio",
  "about:blank",
];
if (process.env.CI) flags.unshift("--no-sandbox");

const chrome = spawn(chromePath, flags, { stdio: ["ignore", "ignore", "pipe", "pipe", "pipe"] });
let nextId = 1;
let buf = "";
const waiting = new Map();
const listeners = new Set();

chrome.stdio[4].on("data", (d) => {
  buf += d;
  let i;
  while ((i = buf.indexOf("\0")) >= 0) {
    const msg = JSON.parse(buf.slice(0, i));
    buf = buf.slice(i + 1);
    if (msg.id && waiting.has(msg.id)) {
      const { ok, fail } = waiting.get(msg.id);
      waiting.delete(msg.id);
      if (msg.error) fail(new Error(msg.error.message));
      else ok(msg.result);
    } else {
      for (const l of listeners) l(msg);
    }
  }
});

function send(method, params = {}, sessionId) {
  const id = nextId++;
  chrome.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + "\0");
  return new Promise((ok, fail) => {
    const t = setTimeout(() => {
      waiting.delete(id);
      fail(new Error(`${method} timed out`));
    }, 20000);
    waiting.set(id, {
      ok: (r) => {
        clearTimeout(t);
        ok(r);
      },
      fail: (e) => {
        clearTimeout(t);
        fail(e);
      },
    });
  });
}

const waitEvent = (sessionId, method, ms = 15000) =>
  new Promise((ok) => {
    const l = (m) => {
      if (m.sessionId === sessionId && m.method === method) {
        listeners.delete(l);
        clearTimeout(t);
        ok(true);
      }
    };
    const t = setTimeout(() => {
      listeners.delete(l);
      ok(false);
    }, ms);
    listeners.add(l);
  });

async function runInPage(urlPath, fnSource, width) {
  const { targetId } = await send("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
  try {
    await send("Page.enable", {}, sessionId);
    if (width) await send("Emulation.setDeviceMetricsOverride", { width, height: 844, deviceScaleFactor: 1, mobile: true }, sessionId);
    const loaded = waitEvent(sessionId, "Page.loadEventFired");
    await send("Page.navigate", { url: ORIGIN + urlPath }, sessionId);
    assert.ok(await loaded, `page ${urlPath} failed to load`);
    const { result, exceptionDetails } = await send(
      "Runtime.evaluate",
      { expression: `(${fnSource})()`, awaitPromise: true, returnByValue: true },
      sessionId
    );
    if (exceptionDetails) {
      throw new Error(`${urlPath}: ${exceptionDetails.exception?.description || exceptionDetails.text}`);
    }
    return result.value;
  } finally {
    await send("Target.closeTarget", { targetId }).catch(() => {});
  }
}

try {
  // 1. Browse & filter claims with URL state
  const browse = await runInPage("/", async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    await wait(350);
    const initialVisible = document.querySelectorAll("li.claim-card:not([hidden])").length;
    const takeawaysCount = document.querySelectorAll("li.claim-card .takeaway").length;
    const cat = document.getElementById("category");
    cat.value = "proven_conspiracy";
    cat.dispatchEvent(new Event("change", { bubbles: true }));
    await wait(150);
    const provenVisible = document.querySelectorAll("li.claim-card:not([hidden])").length;
    const urlAfterCat = location.search;

    cat.value = "";
    cat.dispatchEvent(new Event("change", { bubbles: true }));
    const trait = document.getElementById("trait");
    trait.value = "immune_to_evidence";
    trait.dispatchEvent(new Event("change", { bubbles: true }));
    await wait(150);
    const traitVisible = document.querySelectorAll("li.claim-card:not([hidden])").length;
    const urlAfterTrait = location.search;
    const hasAiBox = Boolean(document.querySelector("#browse-ai .ai-copy"));
    return { initialVisible, takeawaysCount, provenVisible, urlAfterCat, traitVisible, urlAfterTrait, hasAiBox };
  });
  assert.equal(browse.initialVisible, 10);
  assert.equal(browse.takeawaysCount, 10);
  assert.equal(browse.provenVisible, 5);
  assert.equal(browse.urlAfterCat, "?category=proven_conspiracy");
  const markedImmune = claims.filter((c) => c.traits.immune_to_evidence.status === "marked").length;
  assert.ok(markedImmune > 0);
  assert.equal(browse.traitVisible, markedImmune);
  assert.equal(browse.urlAfterTrait, "?trait=immune_to_evidence");
  assert.equal(browse.hasAiBox, true);
  console.log("ok   workflow 1: browse & filter claims with URL state");

  // 2. Compare two claims side by side
  const compare = await runInPage("/compare/?left=watergate-cover-up&right=apollo-moon-landing-hoax", async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    await wait(350);
    const initialRows = document.querySelectorAll("#compare-output tbody tr").length;
    const right = document.getElementById("right");
    right.value = "5g-causes-covid-19";
    right.dispatchEvent(new Event("change", { bubbles: true }));
    await wait(200);
    return {
      initialRows,
      search: location.search,
      text: document.getElementById("compare-output").textContent,
      dates: [...document.querySelectorAll("#compare-output .checked")].map((e) => e.textContent),
      hasAiBox: Boolean(document.querySelector("#compare-ai .ai-copy")),
    };
  });
  assert.equal(compare.initialRows, 7);
  assert.equal(compare.dates.length, 2);
  for (const d of compare.dates) assert.match(d, /^(Checked \d{4}-\d\d-\d\d by |Not checked yet)/);
  assert.match(compare.search, /right=5g-causes-covid-19/);
  assert.match(compare.text, /5G Wireless Networks/);
  assert.equal(compare.hasAiBox, true);
  console.log("ok   workflow 2: side-by-side comparison updates URL and renders 7 traits");

  // 3. Analyze your own claim locally without leaking pasted text into URLs or Ask links
  const analyze = await runInPage("/analyze/", async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    await wait(200);
    const secret = "LOCAL_SECRET_CLAIM_98765";
    const ta = document.getElementById("claim-text");
    ta.value = secret;
    ta.dispatchEvent(new Event("input", { bubbles: true }));
    await wait(150);
    const preText = document.querySelector("#analyze-ai pre")?.textContent || "";
    const links = [...document.querySelectorAll("#analyze-ai a.ai-ask")].map((a) => ({
      href: a.href,
      copyFirst: a.dataset.copyFirst,
    }));
    return { search: location.search, preText, links, secret };
  });
  assert.equal(analyze.search, "");
  assert.ok(analyze.preText.includes(analyze.secret), "prompt preview should include pasted claim");
  assert.equal(analyze.links.length, 4);
  for (const l of analyze.links) {
    assert.equal(l.copyFirst, "1", "Ask link must use copyFirst when user pasted a claim");
    assert.ok(!l.href.includes(analyze.secret), "Ask link href must never include pasted claim");
  }
  console.log("ok   workflow 3: /analyze/ keeps pasted claim off URLs and Ask links");

  // 4. Claim detail pages (proven & unproven) + open data downloads
  const detail = await runInPage("/claims/apollo-moon-landing-hoax/", async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    await wait(300);
    return {
      traitCards: document.querySelectorAll("article.trait-card").length,
      hasTakeaway: Boolean(document.querySelector(".takeaway-panel .takeaway-lead")?.textContent?.trim()),
      jumpChips: document.querySelectorAll(".takeaway-panel a.flag-chip[href^='#trait-']").length,
      firstTraitStatus: document.querySelector("article.trait-card")?.className || "",
      hasAiBox: Boolean(document.querySelector("#claim-ai-box .ai-copy")),
    };
  });
  assert.equal(detail.traitCards, 7);
  assert.equal(detail.hasTakeaway, true);
  assert.ok(detail.jumpChips >= 5, `expected clickable flagged/unclear jump chips, got ${detail.jumpChips}`);
  assert.match(detail.firstTraitStatus, /trait-st-marked/, "flagged traits should appear first");
  assert.equal(detail.hasAiBox, true);

  for (const p of ["/data/claims.json", "/data/claims.csv", "/data/claim.schema.json"]) {
    const res = await fetch(ORIGIN + p);
    assert.equal(res.status, 200, `${p} returned ${res.status}`);
    const body = await res.text();
    assert.ok(body.length > 200, `${p} unexpectedly short`);
  }
  console.log("ok   workflow 4: claim detail page & open data downloads");

  // 5. On a phone, no word is split across lines and nothing scrolls sideways
  for (const p of ["/", "/compare/", "/analyze/", "/rubric/", "/claims/climate-change-hoax/"]) {
    const phone = await runInPage(p, async () => {
      await new Promise((r) => setTimeout(r, 350));
      const split = [];
      const walk = document.createTreeWalker(document.querySelector("main"), NodeFilter.SHOW_TEXT);
      for (let n = walk.nextNode(); n; n = walk.nextNode()) {
        if (!n.parentElement.checkVisibility() || n.parentElement.closest("code, pre, option, textarea")) continue;
        for (const m of n.data.matchAll(/[A-Za-z0-9']+/g)) {
          const range = document.createRange();
          range.setStart(n, m.index);
          range.setEnd(n, m.index + m[0].length);
          if (new Set([...range.getClientRects()].map((b) => Math.round(b.top))).size > 1) split.push(m[0]);
        }
      }
      return { split, over: document.documentElement.scrollWidth - innerWidth };
    }, 390);
    assert.deepEqual(phone.split, [], `${p}: words split across lines`);
    assert.ok(phone.over <= 0, `${p} is ${phone.over}px too wide`);
  }
  console.log("ok   workflow 5: no split words or sideways scrolling at 390px");
} finally {
  const exited = new Promise((ok) => {
    chrome.once("exit", ok);
    setTimeout(ok, 5000);
  });
  chrome.kill();
  await exited;
  server.close();
  fs.rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
}

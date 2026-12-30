import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = fs.mkdtempSync(path.join(os.tmpdir(), "csl-site-"));
execFileSync("node", [path.join(ROOT, "tools/build-site.mjs"), OUT], { cwd: ROOT, stdio: "pipe" });

const read = (rel) => fs.readFileSync(path.join(OUT, rel), "utf8");
function htmlFiles(dir = OUT) {
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .flatMap((d) => (d.isDirectory() ? htmlFiles(path.join(dir, d.name)) : d.name.endsWith(".html") ? [path.join(dir, d.name)] : []));
}

test("all main pages and open data downloads are generated", () => {
  for (const rel of [
    "index.html",
    "compare/index.html",
    "analyze/index.html",
    "rubric/index.html",
    "data/index.html",
    "about/index.html",
    "404.html",
    "claims/watergate-cover-up/index.html",
    "claims/apollo-moon-landing-hoax/index.html",
    "claims/5g-causes-covid-19/index.html",
    "data/claims.json",
    "data/claims.csv",
    "data/claim.schema.json",
    "data/claims/watergate-cover-up.json",
    "sitemap.xml",
    "llms.txt",
  ]) {
    assert.ok(fs.existsSync(path.join(OUT, rel)), `missing ${rel}`);
  }
});

test("every built HTML page obeys strict CSP, viewport rule, and never displays a total score out of 7", () => {
  const files = htmlFiles();
  assert.ok(files.length >= 16, `expected >= 16 HTML pages, got ${files.length}`);
  for (const f of files) {
    const h = fs.readFileSync(f, "utf8");
    const at = path.relative(OUT, f);
    assert.match(h, /<meta name="viewport" content="width=device-width, initial-scale=1">/, `${at}: missing viewport`);
    assert.doesNotMatch(h, /<script(?![^>]*\bsrc="\/)[^>]*>/, `${at}: inline or third-party script`);
    assert.doesNotMatch(h, /\sstyle="/, `${at}: inline style`);
    assert.doesNotMatch(h, /<style/, `${at}: style tag`);
    assert.doesNotMatch(h, /cloudflareinsights/i, `${at}: forbidden cloudflareinsights`);
    assert.doesNotMatch(h, /<(link|img|iframe)[^>]+(href|src)="(https?:)?\/\/(?!claims\.usefulailab\.org)/, `${at}: loads external resource`);
    assert.doesNotMatch(h, /\b[0-7]\s*\/\s*7\b/, `${at}: must never display a X/7 total trait score`);
    assert.match(h, /usefulailab\.org\/projects\/claim-structure-lab/, `${at}: missing project link`);
  }
});

test("claims.json and claims.csv export clean open data with individual trait columns and no score/verdict", () => {
  const json = JSON.parse(read("data/claims.json"));
  assert.equal(json.length, 10);

  const csvText = read("data/claims.csv");
  const lines = csvText.trim().split(/\r?\n/);
  assert.equal(lines.length, 11); // header + 10 claims
  const header = lines[0].split(",");
  assert.ok(header.includes("trait_contradictory"));
  assert.ok(header.includes("trait_immune_to_evidence"));
  assert.ok(header.includes("review_status"));
  assert.ok(!header.includes("score"));
  assert.ok(!header.includes("total_score"));
  assert.ok(!header.includes("verdict"));
  assert.ok(!header.includes("is_true"));
});

test("sitemap.xml, llms.txt, robots.txt, and _headers are consistent and strict", () => {
  const urls = [...read("sitemap.xml").matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  assert.equal(new Set(urls).size, urls.length);
  const publicHtml = htmlFiles().filter((f) => !f.endsWith("404.html")).length;
  assert.equal(urls.length, publicHtml);
  for (const m of read("sitemap.xml").matchAll(/<lastmod>([^<]+)<\/lastmod>/g)) {
    assert.match(m[1], /^\d{4}-\d{2}-\d{2}$/);
  }
  assert.match(read("llms.txt"), /https:\/\/claims\.usefulailab\.org\/sitemap\.xml/);
  assert.match(fs.readFileSync(path.join(ROOT, "robots.txt"), "utf8"), /Sitemap: https:\/\/claims\.usefulailab\.org\/sitemap\.xml/);

  const headers = fs.readFileSync(path.join(ROOT, "_headers"), "utf8");
  assert.match(headers, /Content-Security-Policy:\s*default-src 'none'/);
  assert.doesNotMatch(headers, /cloudflareinsights/i);
  assert.match(headers, /Access-Control-Allow-Origin:\s*\*/);
});

test("client scripts use no storage/tracking and vendored kit passes integrity check", () => {
  for (const rel of ["site/app.js", "site/compare.js", "site/analyze.js", "site/claim-page.js", "site/prompt-builder.js"]) {
    const src = fs.readFileSync(path.join(ROOT, rel), "utf8");
    assert.doesNotMatch(src, /localStorage|sessionStorage|document\.cookie|navigator\.sendBeacon|XMLHttpRequest/, `${rel}: unexpected storage/tracking`);
  }
  const out = execFileSync("node", [path.join(ROOT, "tools/vendor-kit.mjs"), "--check", path.join(ROOT, "site/vendor")], {
    encoding: "utf8",
  });
  assert.match(out, /ok\s+ai-copy\.js/);
  assert.match(out, /ok\s+url-state\.js/);
});

test("no page calls a refuted claim unproven or untestable, and each shows what refutes it", () => {
  const claims = JSON.parse(read("data/claims.json"));
  for (const f of htmlFiles()) {
    if (claims.some((c) => c.category === "unproven_or_untestable")) break;
    assert.doesNotMatch(fs.readFileSync(f, "utf8"), /unproven (or|and) untestable/i, path.relative(OUT, f));
  }
  for (const c of claims.filter((x) => x.refuted_by)) {
    const h = read(`claims/${c.id}/index.html`);
    assert.match(h, /Refuted by evidence/);
    assert.match(h, /What refutes it:/);
  }
});

test("specialist words are explained where they appear, or not used", () => {
  for (const f of htmlFiles()) {
    const rel = path.relative(OUT, f);
    const h = fs.readFileSync(f, "utf8").replace(/<head>[\s\S]*?<\/head>/, "");
    assert.doesNotMatch(h, /falsifiability|inter-rater(?!-tested|\.md)/i, rel);
    if (/CONSPIR\b/.test(h)) assert.match(h, /CONSPIR, after their first letters/, rel);
  }
});

test("every entry shows its date", async () => {
  const { buildBrowseView, buildClaimView, buildCompareView, checkedText } = await import("../site/prompt-builder.js");
  // The real entries, plus one that has not been checked.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "csl-dates-"));
  const out = path.join(dir, "out");
  fs.cpSync(path.join(ROOT, "data/claims"), path.join(dir, "claims"), { recursive: true });
  const f = path.join(dir, "claims/watergate-cover-up.json");
  fs.writeFileSync(f, JSON.stringify({ ...JSON.parse(fs.readFileSync(f, "utf8")), last_checked: null, checked_by: null }));
  execFileSync("node", [path.join(ROOT, "tools/build-site.mjs"), out, path.join(dir, "claims")], { cwd: ROOT, stdio: "pipe" });
  const page = (rel) => fs.readFileSync(path.join(out, rel), "utf8");
  const claims = JSON.parse(page("data/claims.json"));
  const label = (c) => (c.last_checked ? `Checked ${c.last_checked} by ${c.checked_by}` : "Not checked yet");
  assert.equal(label(claims.find((c) => c.id === "watergate-cover-up")), "Not checked yet");

  const cards = page("index.html").split('<li class="claim-card').slice(1);
  assert.equal(cards.length, claims.length);
  const csv = page("data/claims.csv");
  const browse = JSON.stringify(buildBrowseView(claims).blocks[0].table.rows);
  for (const c of claims) {
    const shown = `<p class="checked">${label(c)}</p>`;
    assert.equal(checkedText(c), label(c));
    assert.ok(cards.find((x) => x.includes(`data-id="${c.id}"`)).includes(shown), `home: ${c.id}`);
    assert.ok(page(`claims/${c.id}/index.html`).includes(shown), `claim page: ${c.id}`);
    assert.ok(csv.split("\r\n").find((l) => l.startsWith(`${c.id},`)).includes(c.last_checked ?? "Not checked yet"), `CSV: ${c.id}`);
    assert.ok("last_checked" in JSON.parse(page(`data/claims/${c.id}.json`)), `JSON: ${c.id}`);
    assert.ok(JSON.stringify(buildClaimView(c)).includes(label(c)), `claim AI copy: ${c.id}`);
    assert.ok(JSON.stringify(buildCompareView(c, claims[1])).includes(label(c)), `compare AI copy: ${c.id}`);
  }
  assert.equal(browse.split("Checked 20").length + browse.split("Not checked yet").length - 2, claims.length);
  // The compare page as first built, then the script that redraws it.
  const compare = page("compare/index.html");
  assert.ok(compare.includes('<p class="checked">Not checked yet</p>') && /<p class="checked">Checked 20/.test(compare));
  assert.match(fs.readFileSync(path.join(ROOT, "site/compare.js"), "utf8"), /class: "checked", text: checkedText\(claim\)/);
  fs.rmSync(dir, { recursive: true, force: true });
});

test("evidence comes first, and the handbook's own warning is on every page that shows patterns", () => {
  const quote = "are not a productive way to uncover actual conspiracies";
  const claims = JSON.parse(read("data/claims.json"));
  for (const rel of ["index.html", "compare/index.html", "analyze/index.html", ...claims.map((c) => `claims/${c.id}/index.html`)]) {
    const h = read(rel);
    assert.ok(h.includes(quote), rel);
    assert.match(h, /judged the proven cases on what investigators later found, and the theories on how believers argue/, rel);
  }
  assert.ok(read("index.html").indexOf(quote) < read("index.html").indexOf('id="claim-list"'));
  assert.match(read("index.html"), /<h1>What evidence exposed real cover-ups, and does this claim have any\?<\/h1>/);
  for (const c of claims) {
    const h = read(`claims/${c.id}/index.html`);
    assert.ok(h.indexOf('id="evidence"') > 0 && h.indexOf('id="evidence"') < h.indexOf('id="takeaway-heading"'), c.id);
    for (const it of c.evidence.items) assert.ok(it.date && it.source_ids.length, c.id);
  }
});

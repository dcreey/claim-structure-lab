#!/usr/bin/env node
// Builds Claim Structure Lab into dist/ (build.sh copies static assets & vendored kit first):
//   /                      browse & filter claims by group, individual CONSPIR trait, review status, or search
//   /compare/              side-by-side comparison of any two claims
//   /analyze/              client-side prompt builder for pasting any claim into your own AI
//   /claims/<id>/          one full structural page per claim
//   /rubric/               coding rubric & inter-rater agreement guide
//   /data/                 open data downloads (claims.json, claims.csv, claim.schema.json) & CC BY 4.0 license
//   /about/                project question, methodology, limits, and $0 cost statement
//   dist/data/*            claims.json, claims.csv, claim.schema.json, claims/<id>.json
//   sitemap.xml, llms.txt  every public page (robots.txt copied by build.sh)
// Usage: node tools/build-site.mjs dist
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { TRAIT_KEYS, validateDirectory } from "./validate-claims.mjs";
import {
  CATEGORY_LABELS,
  CATEGORY_SHORT_LABELS,
  REPO,
  REVIEW_SHORT_LABELS,
  SITE,
  SIZE_ORDER_LABELS,
  STEP_STATUS_LABELS,
  TRAITS,
  TRAIT_UI_LABELS,
  EVIDENCE_KIND_LABELS,
  HANDBOOK_QUOTE,
  checkedText,
  evidenceHeading,
  summarizeSteps,
  testability,
} from "../site/prompt-builder.js";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.resolve(process.argv[2] || path.join(ROOT, "dist"));

const esc = (s) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const write = (rel, text) => {
  const f = path.join(OUT, rel);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, text);
};

const today = () => new Date().toISOString().slice(0, 10);
function gitDate(...paths) {
  try {
    return (
      execFileSync("git", ["log", "-1", "--format=%cs", "--", ...paths], {
        cwd: ROOT,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
      }).trim() || today()
    );
  } catch {
    return today();
  }
}

// ---------------------------------------------------------------- load & validate data
// Tests pass a folder of fixture claims as the second argument.
const { items, failures } = validateDirectory(process.argv[3] ? path.resolve(process.argv[3]) : undefined);
if (failures.length) {
  for (const { file, errs } of failures) {
    console.error(`Invalid claim file ${file}:`);
    for (const e of errs) console.error(`  - ${e}`);
  }
  process.exit(1);
}

// Order: proven cover-ups first, then refuted theories, then anything unresolved (each alphabetical)
const CATEGORY_ORDER = Object.keys(CATEGORY_LABELS);
const claims = items
  .map((x) => x.doc)
  .sort((a, b) => (a.category === b.category ? a.title.localeCompare(b.title) : CATEGORY_ORDER.indexOf(a.category) - CATEGORY_ORDER.indexOf(b.category)));
const byId = new Map(claims.map((c) => [c.id, c]));

const provenClaims = claims.filter((c) => c.category === "proven_conspiracy");
const refutedClaims = claims.filter((c) => c.category === "refuted_by_evidence");
const openClaims = claims.filter((c) => c.category === "unproven_or_untestable");

// ---------------------------------------------------------------- layout
function layout({ title, description, body, url, active = "", scripts = [] }) {
  const full = title === "Claim Structure Lab" ? title : `${title} | Claim Structure Lab`;
  const navItem = (href, label, key) => `<a href="${href}"${active === key ? ' aria-current="page"' : ""}>${label}</a>`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(full)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${SITE}${url}">
<meta property="og:title" content="${esc(full)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${SITE}${url}">
<meta property="og:type" content="website">
<meta name="referrer" content="no-referrer">
<link rel="stylesheet" href="/style.css">
${scripts.map((s) => `<script ${s.module ? 'type="module" ' : ""}src="${s.src}"${s.module ? "" : " defer"}></script>`).join("\n")}
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header class="site">
  <a class="brand" href="/">Claim Structure Lab</a>
  <nav aria-label="Main">
    ${navItem("/", "Browse claims", "home")}
    ${navItem("/compare/", "Compare side by side", "compare")}
    ${navItem("/analyze/", "Check a claim with AI", "analyze")}
    ${navItem("/rubric/", "How we mark", "rubric")}
    ${navItem("/data/", "Open data", "data")}
    ${navItem("/about/", "About", "about")}
  </nav>
</header>
<main id="main">
${body}
</main>
<footer class="site">
  <p>MIT open-source code (<a href="${REPO}" rel="noopener">GitHub</a>) · Claim dataset licensed <a href="/data/#license">CC BY 4.0</a> · Seven argument patterns from <a href="https://skepticalscience.com/docs/ConspiracyTheoryHandbook.pdf" rel="noopener">The Conspiracy Theory Handbook</a> (Lewandowsky &amp; Cook, 2020).</p>
  <p>A <a href="https://usefulailab.org/projects/claim-structure-lab" rel="noopener">Useful AI Lab</a> project. $0 running cost. No ads, no tracking and no total scores.</p>
</footer>
</body>
</html>
`;
}

const pages = [];
function page(url, html, lastmod, title) {
  write(url === "/" ? "index.html" : `${url.replace(/^\//, "")}index.html`, html);
  pages.push({ url, lastmod, title });
}

// ---------------------------------------------------------------- fragments
function flagSummary(claim, { linkToSection = false } = {}) {
  const marked = TRAITS.filter((t) => claim.traits[t.key].status === "marked");
  const unclear = TRAITS.filter((t) => claim.traits[t.key].status === "unclear");
  const chip = (t, cls) =>
    linkToSection
      ? `<a class="flag-chip ${cls}" href="#trait-${esc(t.key)}" title="${esc(t.question)}">${esc(t.name)}</a>`
      : `<span class="flag-chip ${cls}" title="${esc(t.question)}">${esc(t.name)}</span>`;

  if (marked.length === 0 && unclear.length === 0) {
    return `<div class="flag-summary" aria-label="Argument patterns">
  <span class="flag-label">Argument patterns found:</span>
  <span class="flag-chip st-not_marked">None of the seven patterns flagged</span>
  ${linkToSection ? '<a class="flag-jump" href="#patterns">See all seven checked individually</a>' : ""}
</div>`;
  }

  return `<div class="flag-summary" aria-label="Argument patterns">
  ${
    marked.length
      ? `<span class="flag-label">Argument patterns found:</span>
  <span class="flag-chips">${marked.map((t) => chip(t, "st-marked")).join(" ")}</span>`
      : `<span class="flag-label">Argument patterns found:</span>
  <span class="flag-chip st-not_marked">None flagged</span>`
  }
  ${
    unclear.length
      ? `<span class="flag-unclear"><span class="flag-label-muted">Unclear:</span> ${unclear.map((t) => chip(t, "st-unclear")).join(" ")}</span>`
      : ""
  }
</div>`;
}

function stepCountChips(counts) {
  const bits = [];
  if (counts.documented) bits.push(`<span class="badge step-documented">${counts.documented} documented</span>`);
  if (counts.disputed) bits.push(`<span class="badge step-disputed">${counts.disputed} disputed</span>`);
  if (counts.refuted) bits.push(`<span class="badge step-refuted">${counts.refuted} refuted</span>`);
  if (counts.unproven) bits.push(`<span class="badge step-unproven">${counts.unproven} unproven</span>`);
  return bits.join(" ");
}

const HANDBOOK_URL = "https://skepticalscience.com/docs/ConspiracyTheoryHandbook.pdf";
const handbookWarning = () => `<aside class="notice handbook-warning" aria-label="What the argument patterns can't tell you">
  <p><strong>The argument patterns can't tell you which cover-ups are real.</strong> This site also marks seven patterns in how a claim is argued. The handbook they come from calls them CONSPIR, after their first letters, and warns:</p>
  <blockquote>"${esc(HANDBOOK_QUOTE)}" <cite><a href="${HANDBOOK_URL}" rel="noopener">The Conspiracy Theory Handbook</a>, page 10</cite></blockquote>
  <p>Our marks also aren't a fair comparison. We judged the proven cases on what investigators later found, and the theories on how believers argue. So don't use the marks to tell them apart. Look at the evidence.</p>
</aside>`;

const evidenceList = (claim, cite = () => "") => `<ul class="evidence-list">
  ${claim.evidence.items.map((it) => `<li><strong>${esc(it.date)} · ${esc(EVIDENCE_KIND_LABELS[it.kind])}:</strong> ${esc(it.what)}${cite(it.source_ids)}</li>`).join("\n  ")}
</ul>`;

const refutedLine = (claim, cite = "") =>
  claim.refuted_by ? `<p class="refuted-by"><strong>What refutes it:</strong> ${esc(claim.refuted_by.statement)}${cite}</p>` : "";

function claimCard(claim) {
  const markedKeys = TRAIT_KEYS.filter((k) => claim.traits[k].status === "marked");
  const fals = testability(claim);
  const stepSum = summarizeSteps(claim.structure.unproven_steps.steps);
  const searchBlob = [
    claim.title,
    claim.core_claim,
    claim.summary,
    claim.comparison_note,
    claim.evidence.answer,
    claim.timeframe,
    CATEGORY_LABELS[claim.category],
    CATEGORY_SHORT_LABELS[claim.category],
    ...markedKeys.map((k) => TRAITS.find((t) => t.key === k)?.name || k),
  ]
    .join(" ")
    .toLowerCase();

  return `<li class="claim-card cat-accent-${esc(claim.category)}" data-id="${esc(claim.id)}" data-category="${esc(claim.category)}" data-review="${esc(claim.review_status)}" data-marked-traits="${esc(markedKeys.join(" "))}" data-search="${esc(searchBlob)}">
  <div class="card-top">
    <div class="badge-row">
      <span class="badge cat-${esc(claim.category)}">${esc(CATEGORY_SHORT_LABELS[claim.category])}</span>
      <span class="card-time">${esc(claim.timeframe)}</span>
    </div>
    <span class="badge rev-subtle rev-${esc(claim.review_status)}" title="${esc(claim.review_notes)}">${esc(REVIEW_SHORT_LABELS[claim.review_status])}</span>
  </div>
  <h3><a href="/claims/${esc(claim.id)}/">${esc(claim.title)}</a></h3>
  <p class="checked">${esc(checkedText(claim))}</p>
  <p class="core">${esc(claim.core_claim)}</p>
  <p class="evidence-answer"><strong>${esc(evidenceHeading(claim))}</strong> ${esc(claim.evidence.answer)}</p>
  ${refutedLine(claim)}
  <p class="takeaway"><strong>Takeaway:</strong> ${esc(claim.comparison_note)}</p>
  <div class="glance-grid" aria-label="At a glance">
    <div class="glance-item">
      <span class="glance-label">Can it be disproved?</span>
      <span class="badge tone-${esc(fals.tone)}">${esc(fals.label)}</span>
    </div>
    <div class="glance-item">
      <span class="glance-label">People in the secret</span>
      <span class="glance-val">${esc(claim.structure.conspiracy_size.estimate_label)}</span>
    </div>
    <div class="glance-item">
      <span class="glance-label">Chain of steps</span>
      <span class="badge tone-${esc(stepSum.tone)}">${esc(stepSum.label)}</span>
    </div>
  </div>
  ${flagSummary(claim)}
  <p class="card-links"><a href="/claims/${esc(claim.id)}/">Read full breakdown &amp; sources</a> · <a href="/compare/?left=${esc(claim.id)}">Compare side by side</a></p>
</li>`;
}

// ---------------------------------------------------------------- pages
function homePage() {
  const body = `<h1>What evidence exposed real cover-ups, and does this claim have any?</h1>
<p class="lead">Real cover-ups happened. They came out through documents, court cases, investigations and whistleblowers. See what exposed ${provenClaims.length} of them, and whether ${refutedClaims.length} well-known theories have anything like it.</p>
<p class="notice notice-compact"><strong>Drafted by AI:</strong> No person has checked these ${claims.length} entries yet. Each shows when its sources were last opened.</p>
${handbookWarning()}

<div class="actions">
  <a class="button" href="/compare/">Compare two claims side by side</a>
  <a class="button secondary" href="/analyze/">Check your own claim with AI</a>
  <a class="button secondary" href="/data/">Download open data</a>
</div>

<section class="panel" aria-labelledby="filter-heading">
  <h2 id="filter-heading">Search &amp; filter ${claims.length} claims</h2>
  <form class="filters" id="filters" role="search" action="/" method="get">
    <div class="field field-wide">
      <label for="q">Search claims</label>
      <input id="q" name="q" type="search" autocomplete="off" placeholder="e.g. Moon, Watergate, 5G">
    </div>
    <div class="field">
      <label for="category">Type of claim</label>
      <select id="category" name="category">
        <option value="">All types (${claims.length})</option>
        <option value="proven_conspiracy">Real historical cover-ups (${provenClaims.length})</option>
        <option value="refuted_by_evidence">Theories refuted by evidence (${refutedClaims.length})</option>${openClaims.length ? `
        <option value="unproven_or_untestable">Unproven or untestable (${openClaims.length})</option>` : ""}
      </select>
    </div>
    <div class="field">
      <label for="trait">Argument pattern found</label>
      <select id="trait" name="trait">
        <option value="">Any pattern</option>
        ${TRAITS.map((t) => `<option value="${t.key}">${esc(t.name)} (${t.letter})</option>`).join("\n        ")}
      </select>
    </div>
    <div class="field">
      <label for="status">Review status</label>
      <select id="status" name="status">
        <option value="">All statuses</option>
        <option value="ai-drafted">AI-drafted</option>
        <option value="human-checked">Human-checked</option>
        <option value="inter-rater-tested">Marked by two or more people</option>
      </select>
    </div>
    <noscript><button type="submit">Filter</button></noscript>
  </form>
  <div class="filter-status">
    <p class="help" id="count" role="status" aria-live="polite">Showing ${claims.length} of ${claims.length} claims (${provenClaims.length} real historical cover-ups, ${refutedClaims.length} refuted by evidence).</p>
    <button type="button" class="link-btn" id="clear-filters" hidden>Clear filters</button>
  </div>
</section>

<ul class="claim-list" id="claim-list">
${claims.map(claimCard).join("\n")}
</ul>

<div class="panel" id="empty-state" hidden>
  <p>No claims match those filters.</p>
  <button type="button" class="secondary" id="reset-filters">Reset filters</button>
</div>

<section aria-labelledby="browse-ai-heading">
  <h2 id="browse-ai-heading">Take this view to your own AI</h2>
  <p class="help">Copies the currently filtered comparison set with sources and the no-score, no-verdict rubric. Nothing is sent anywhere unless you choose to open your own AI chat.</p>
  <div id="browse-ai">
    <p class="help">Enable JavaScript to copy this filtered view for AI, or download <a href="/data/claims.json">claims.json</a>.</p>
  </div>
</section>`;

  page(
    "/",
    layout({
      title: "Claim Structure Lab",
      url: "/",
      active: "home",
      description:
        "The documents, court cases, investigations and whistleblowers that exposed real cover-ups, and whether well-known theories have any evidence like it.",
      body,
      scripts: [{ src: "/vendor/ai-copy.js" }, { src: "/vendor/url-state.js" }, { src: "/app.js", module: true }],
    }),
    gitDate("site", "data/claims", "tools/build-site.mjs"),
    "Claim Structure Lab"
  );
}

function comparePage() {
  const left = byId.get("watergate-cover-up") || claims[0];
  const right = byId.get("apollo-moon-landing-hoax") || claims[1] || claims[0];

  const leftFals = testability(left);
  const rightFals = testability(right);
  const leftSteps = summarizeSteps(left.structure.unproven_steps.steps);
  const rightSteps = summarizeSteps(right.structure.unproven_steps.steps);

  const staticRows = TRAITS.map((t) => {
    const l = left.traits[t.key];
    const r = right.traits[t.key];
    return `<tr>
  <th scope="row"><span class="trait-letter">${t.letter}</span><span class="trait-name">${esc(t.name)}</span><div class="help">${esc(t.question)}</div></th>
  <td class="cell-st-${l.status}"><span class="cell-label">${esc(left.title)}</span><span class="badge st-${l.status}">${esc(TRAIT_UI_LABELS[l.status])}</span><p class="help">${esc(l.explanation)}</p></td>
  <td class="cell-st-${r.status}"><span class="cell-label">${esc(right.title)}</span><span class="badge st-${r.status}">${esc(TRAIT_UI_LABELS[r.status])}</span><p class="help">${esc(r.explanation)}</p></td>
</tr>`;
  }).join("\n");

  const body = `<h1>Compare two claims</h1>
<p class="lead">Put a real cover-up beside a theory. Start with the evidence: what exposed the real one, and does the theory have any?</p>
${handbookWarning()}

<section class="panel" aria-labelledby="pick-compare">
  <h2 id="pick-compare">Choose two claims</h2>
  <form class="filters" id="compare-form" action="/compare/" method="get">
    <div class="field">
      <label for="left">Claim A</label>
      <select id="left" name="left">
        ${claims.map((c) => `<option value="${esc(c.id)}"${c.id === left.id ? " selected" : ""}>${esc(c.title)} (${esc(CATEGORY_SHORT_LABELS[c.category])})</option>`).join("\n        ")}
      </select>
    </div>
    <div class="field">
      <label for="right">Claim B</label>
      <select id="right" name="right">
        ${claims.map((c) => `<option value="${esc(c.id)}"${c.id === right.id ? " selected" : ""}>${esc(c.title)} (${esc(CATEGORY_SHORT_LABELS[c.category])})</option>`).join("\n        ")}
      </select>
    </div>
    <div class="field">
      <button type="button" class="secondary" id="swap-claims">Swap A &amp; B</button>
    </div>
    <noscript><button type="submit">Compare</button></noscript>
  </form>
</section>

<div id="compare-output" aria-live="polite">
  <div class="compare-grid">
    <div class="compare-col cat-accent-${esc(left.category)}">
      <p class="eyebrow">Claim A</p>
      <h3><a href="/claims/${esc(left.id)}/">${esc(left.title)}</a></h3>
      <div class="badge-row">
        <span class="badge cat-${esc(left.category)}">${esc(CATEGORY_SHORT_LABELS[left.category])}</span>
        <span class="badge rev-subtle rev-${esc(left.review_status)}">${esc(REVIEW_SHORT_LABELS[left.review_status])}</span>
      </div>
      <p class="checked">${esc(checkedText(left))}</p>
      <h4>${esc(evidenceHeading(left))}</h4>
      <p>${esc(left.evidence.answer)}</p>
      ${evidenceList(left)}
      ${refutedLine(left)}
      <p class="takeaway-inline"><strong>Takeaway:</strong> ${esc(left.comparison_note)}</p>
      <dl class="facts">
        <dt>Can it be disproved?</dt><dd><span class="badge tone-${esc(leftFals.tone)}">${esc(leftFals.label)}</span> ${esc(left.structure.falsifiability.what_could_disprove)}</dd>
        <dt>People in the secret</dt><dd>${esc(left.structure.conspiracy_size.estimate_label)}</dd>
        <dt>Chain of steps</dt><dd><span class="badge tone-${esc(leftSteps.tone)}">${esc(leftSteps.label)}</span> ${esc(left.structure.unproven_steps.summary)}</dd>
      </dl>
    </div>
    <div class="compare-col cat-accent-${esc(right.category)}">
      <p class="eyebrow">Claim B</p>
      <h3><a href="/claims/${esc(right.id)}/">${esc(right.title)}</a></h3>
      <div class="badge-row">
        <span class="badge cat-${esc(right.category)}">${esc(CATEGORY_SHORT_LABELS[right.category])}</span>
        <span class="badge rev-subtle rev-${esc(right.review_status)}">${esc(REVIEW_SHORT_LABELS[right.review_status])}</span>
      </div>
      <p class="checked">${esc(checkedText(right))}</p>
      <h4>${esc(evidenceHeading(right))}</h4>
      <p>${esc(right.evidence.answer)}</p>
      ${evidenceList(right)}
      ${refutedLine(right)}
      <p class="takeaway-inline"><strong>Takeaway:</strong> ${esc(right.comparison_note)}</p>
      <dl class="facts">
        <dt>Can it be disproved?</dt><dd><span class="badge tone-${esc(rightFals.tone)}">${esc(rightFals.label)}</span> ${esc(right.structure.falsifiability.what_could_disprove)}</dd>
        <dt>People in the secret</dt><dd>${esc(right.structure.conspiracy_size.estimate_label)}</dd>
        <dt>Chain of steps</dt><dd><span class="badge tone-${esc(rightSteps.tone)}">${esc(rightSteps.label)}</span> ${esc(right.structure.unproven_steps.summary)}</dd>
      </dl>
    </div>
  </div>
  <h2>Seven argument patterns side by side</h2>
  <p class="help">Each pattern is checked on its own, never added up, and never used to decide whether a claim is true.</p>
  <div class="table-wrap">
    <table class="compare-table">
      <thead>
        <tr>
          <th scope="col">Argument pattern</th>
          <th scope="col">${esc(left.title)}</th>
          <th scope="col">${esc(right.title)}</th>
        </tr>
      </thead>
      <tbody>
        ${staticRows}
      </tbody>
    </table>
  </div>
</div>

<section aria-labelledby="compare-ai-heading">
  <h2 id="compare-ai-heading">Discuss this comparison with your AI</h2>
  <div id="compare-ai">
    <p class="help">Enable JavaScript to copy this side-by-side comparison for your own AI chat.</p>
  </div>
</section>`;

  page(
    "/compare/",
    layout({
      title: "Compare claims side by side",
      url: "/compare/",
      active: "compare",
      description:
        "Compare any two claims in Claim Structure Lab side by side: whether they can be disproved, how many people would have to know, what is proven, and how each is argued.",
      body,
      scripts: [{ src: "/vendor/ai-copy.js" }, { src: "/vendor/url-state.js" }, { src: "/compare.js", module: true }],
    }),
    gitDate("site/compare.js", "data/claims", "tools/build-site.mjs"),
    "Compare claims side by side"
  );
}

function analyzePage() {
  const body = `<h1>Check a claim with your AI</h1>
<p class="lead">Paste a claim from a headline, a post or a conversation. You get a ready-made question to copy into the AI assistant you already use. It asks what the evidence says, whether independent sources confirm or refute the claim, and how the claim is argued.</p>
<p class="privacy"><strong>Stays on your device:</strong> This site runs no AI and has no server. What you paste is never saved, never sent to us and never put in a link. The Ask buttons copy the question first, and you paste it into the chat yourself.</p>
${handbookWarning()}
<p class="help">AI assistants make mistakes. Open the links it gives you before you rely on the answer.</p>

<section class="panel" aria-labelledby="paste-heading">
  <h2 id="paste-heading">1. Paste the claim locally</h2>
  <div class="field">
    <label for="claim-text">Claim or argument to examine</label>
    <textarea id="claim-text" placeholder="Paste the claim here (stays in your browser only)..."></textarea>
  </div>
  <div class="field">
    <label for="context-text">Optional source excerpt, quote, or context</label>
    <textarea id="context-text" placeholder="Optional: paste a quote or link you want your AI to check..."></textarea>
  </div>
  <div class="field check">
    <label for="opt-steps"><input id="opt-steps" type="checkbox" checked> Ask what has to be true, step by step</label>
  </div>
  <div class="field check">
    <label for="opt-compare"><input id="opt-compare" type="checkbox" checked> Ask how its evidence compares with a proven cover-up</label>
  </div>
  <div class="actions">
    <button type="button" class="secondary" id="clear-claim">Clear text</button>
  </div>
</section>

<section aria-labelledby="prompt-heading">
  <h2 id="prompt-heading">2. Copy or open in your AI chat</h2>
  <p class="help">The question asks your AI to look for evidence on both sides, link its sources and say how sure it is. It asks it not to judge the claim by how it is argued.</p>
  <div id="analyze-ai">
    <p class="help">Enable JavaScript to build and copy your custom prompt, or read the <a href="/rubric/">coding rubric</a> to apply the framework yourself.</p>
  </div>
</section>`;

  page(
    "/analyze/",
    layout({
      title: "Check a claim with your AI",
      url: "/analyze/",
      active: "analyze",
      description:
        "Paste any claim and get a question for Claude, ChatGPT, Grok or Perplexity that asks what the evidence says and whether independent sources confirm or refute it. Private and free.",
      body,
      scripts: [{ src: "/vendor/ai-copy.js" }, { src: "/analyze.js", module: true }],
    }),
    gitDate("site/analyze.js", "site/prompt-builder.js", "tools/build-site.mjs"),
    "Check a claim with your AI"
  );
}

function claimPage(claim) {
  const sourceMap = new Map(claim.sources.map((s, idx) => [s.id, { ...s, num: idx + 1 }]));
  const citeLinks = (ids) =>
    (ids || [])
      .map((id) => {
        const s = sourceMap.get(id);
        return s ? `<a href="#src-${esc(s.id)}" title="${esc(s.title)}">[${s.num}]</a>` : "";
      })
      .filter(Boolean)
      .join(" ");

  const peer =
    claim.category === "proven_conspiracy"
      ? refutedClaims[0]
      : provenClaims[0];

  const fals = testability(claim);
  const stepSum = summarizeSteps(claim.structure.unproven_steps.steps);

  const markedTraits = TRAITS.filter((t) => claim.traits[t.key].status === "marked");
  const unclearTraits = TRAITS.filter((t) => claim.traits[t.key].status === "unclear");
  const notMarkedTraits = TRAITS.filter((t) => claim.traits[t.key].status === "not_marked");

  const renderTraitCard = (t) => {
    const tr = claim.traits[t.key];
    return `  <article class="trait-card trait-st-${esc(tr.status)}" id="trait-${esc(t.key)}">
    <div class="trait-head">
      <div>
        <h3><span class="trait-letter">${t.letter}</span>${esc(t.name)}</h3>
        <p class="trait-q">${esc(t.question)}</p>
      </div>
      <span class="badge st-${esc(tr.status)}">${esc(TRAIT_UI_LABELS[tr.status])}</span>
    </div>
    <p class="trait-body">${esc(tr.explanation)}</p>
    ${tr.quote ? `<blockquote>"${esc(tr.quote)}"</blockquote>` : ""}
    ${tr.evidence ? `<p class="trait-evidence"><strong>Source evidence:</strong> ${esc(tr.evidence)} ${citeLinks(tr.source_ids)}</p>` : tr.source_ids?.length ? `<p class="help">Sources: ${citeLinks(tr.source_ids)}</p>` : ""}
  </article>`;
  };

  const traitGroups = [
    markedTraits.length
      ? `<h3 class="trait-group-heading group-marked">Flagged in this claim</h3>
<div class="trait-cards">
${markedTraits.map(renderTraitCard).join("\n")}
</div>`
      : "",
    unclearTraits.length
      ? `<h3 class="trait-group-heading group-unclear">Unclear from published sources</h3>
<div class="trait-cards">
${unclearTraits.map(renderTraitCard).join("\n")}
</div>`
      : "",
    notMarkedTraits.length
      ? `<h3 class="trait-group-heading group-clear">${markedTraits.length === 0 && unclearTraits.length === 0 ? "Checked individually — none flagged" : "Not flagged in this claim"}</h3>
<div class="trait-cards">
${notMarkedTraits.map(renderTraitCard).join("\n")}
</div>`
      : "",
  ]
    .filter(Boolean)
    .join("\n");

  const body = `<p class="crumbs"><a href="/">Browse claims</a> › ${esc(CATEGORY_SHORT_LABELS[claim.category])}</p>
<h1>${esc(claim.title)}</h1>
<div class="badge-row">
  <span class="badge cat-${esc(claim.category)}">${esc(CATEGORY_SHORT_LABELS[claim.category])}</span>
  <span class="badge">${esc(claim.timeframe)}</span>
  <span class="badge rev-subtle rev-${esc(claim.review_status)}">${esc(REVIEW_SHORT_LABELS[claim.review_status])}</span>
</div>
<p class="checked">${esc(checkedText(claim))}</p>
<p class="lead">${esc(claim.core_claim)}</p>
${refutedLine(claim, claim.refuted_by ? ` ${citeLinks(claim.refuted_by.source_ids)}` : "")}

<h2 id="evidence">${esc(evidenceHeading(claim))}</h2>
<section class="structure-card">
  <p>${esc(claim.evidence.answer)}</p>
  ${evidenceList(claim, (ids) => ` ${citeLinks(ids)}`)}
</section>

<section class="takeaway-panel cat-accent-${esc(claim.category)}" aria-labelledby="takeaway-heading">
  <p class="eyebrow" id="takeaway-heading">Key takeaway</p>
  <p class="takeaway-lead">${esc(claim.comparison_note)}</p>
  <div class="glance-grid">
    <div class="glance-item">
      <span class="glance-label">Can it be disproved?</span>
      <span class="badge tone-${esc(fals.tone)}">${esc(fals.label)}</span>
      <span class="glance-hint">${esc(fals.hint)}</span>
      <a class="glance-jump" href="#disprove">See what would settle it</a>
    </div>
    <div class="glance-item">
      <span class="glance-label">People in the secret</span>
      <span class="glance-val">${esc(claim.structure.conspiracy_size.estimate_label)}</span>
      <span class="glance-hint">${esc(SIZE_ORDER_LABELS[claim.structure.conspiracy_size.order_of_magnitude])}</span>
      <a class="glance-jump" href="#size">See who would need to know</a>
    </div>
    <div class="glance-item">
      <span class="glance-label">Chain of steps</span>
      <span class="badge tone-${esc(stepSum.tone)}">${esc(stepSum.label)}</span>
      <span class="step-chips">${stepCountChips(stepSum.counts)}</span>
      <a class="glance-jump" href="#steps">See step-by-step chain</a>
    </div>
  </div>
  ${flagSummary(claim, { linkToSection: true })}
</section>

<p class="notice notice-compact"><strong>Review status (${esc(REVIEW_SHORT_LABELS[claim.review_status])}):</strong> ${esc(claim.review_notes)}</p>

<div class="actions">
  <a class="button" href="/compare/?left=${esc(claim.id)}&amp;right=${esc(peer.id)}">Compare with ${esc(peer.title)}</a>
  <a class="button secondary" href="/data/claims/${esc(claim.id)}.json">Download JSON</a>
</div>

<h2>Background</h2>
<p>${esc(claim.summary)}</p>

<h2 id="disprove">1. Can anything prove it wrong?</h2>
<section class="structure-card">
  <div class="structure-head">
    <span class="badge tone-${esc(fals.tone)}">${esc(fals.label)}</span>
    <span class="help">${citeLinks(claim.structure.falsifiability.source_ids)}</span>
  </div>
  <p><strong>What would settle it:</strong> ${esc(claim.structure.falsifiability.what_could_disprove)}</p>
  <p>${esc(claim.structure.falsifiability.evidence)}</p>
</section>

<h2 id="size">2. How many people would have to keep quiet?</h2>
<section class="structure-card">
  <p class="size-headline"><strong>${esc(claim.structure.conspiracy_size.estimate_label)}</strong> <span class="help">(${esc(SIZE_ORDER_LABELS[claim.structure.conspiracy_size.order_of_magnitude])}) ${citeLinks(claim.structure.conspiracy_size.source_ids)}</span></p>
  <p class="help">Who would need to be in on it:</p>
  <ul>
    ${claim.structure.conspiracy_size.who_would_need_to_know.map((w) => `<li>${esc(w)}</li>`).join("\n    ")}
  </ul>
  <p>${esc(claim.structure.conspiracy_size.notes)}</p>
</section>

<h2 id="steps">3. Step-by-step chain of the argument</h2>
<p>${esc(claim.structure.unproven_steps.summary)}</p>
<ol class="step-list">
  ${claim.structure.unproven_steps.steps
    .map(
      (st, i) => `<li class="step-card step-border-${esc(st.status)}">
    <div class="step-head">
      <span class="step-num">Step ${i + 1}</span>
      <span class="badge step-${esc(st.status)}">${esc(STEP_STATUS_LABELS[st.status] || st.status)}</span>
    </div>
    <p class="step-premise">${esc(st.step)}</p>
    <p class="step-note">${esc(st.note)} ${citeLinks(st.source_ids)}</p>
  </li>`
    )
    .join("\n  ")}
</ol>

<h2 id="patterns">4. Seven patterns in how it is argued</h2>
<p class="help">These come from <a href="https://skepticalscience.com/docs/ConspiracyTheoryHandbook.pdf" rel="noopener"><em>The Conspiracy Theory Handbook</em></a>, which calls them CONSPIR, after their first letters. Every flagged pattern must cite a published source. The patterns are never added up. See <a href="/rubric/">how we mark claims</a>.</p>
${handbookWarning()}
${traitGroups}

<h2>Copy this entry for your AI</h2>
<div id="claim-ai-box" data-claim-id="${esc(claim.id)}">
  <p class="help">Enable JavaScript to copy this entry for Claude, ChatGPT, Grok, or Perplexity, or download <a href="/data/claims/${esc(claim.id)}.json">its JSON file</a>.</p>
</div>

<h2>Published sources</h2>
<ol>
${claim.sources
  .map(
    (s) =>
      `  <li id="src-${esc(s.id)}"><a href="${esc(s.url)}" rel="noopener">${esc(s.title)}</a> — ${esc(s.publisher)} (${s.year ?? "no date given"})</li>`
  )
  .join("\n")}
</ol>`;

  page(
    `/claims/${claim.id}/`,
    layout({
      title: claim.title,
      url: `/claims/${claim.id}/`,
      description: `${claim.core_claim} Can it be disproved, how many people would have to know, and what is proven?`,
      body,
      scripts: [{ src: "/vendor/ai-copy.js" }, { src: "/claim-page.js", module: true }],
    }),
    gitDate(`data/claims/${claim.id}.json`, "tools/build-site.mjs"),
    claim.title
  );
}

function rubricPage() {
  const body = `<h1>How we mark claims, and how we test the marks</h1>
<p class="lead">If two people read the same sources, do they mark a claim the same way? We don't know yet, because no two people have tried. This page sums up the marking rules in <a href="${REPO}/blob/main/docs/RUBRIC.md" rel="noopener">docs/RUBRIC.md</a> and the steps for that test in <a href="${REPO}/blob/main/docs/INTER-RATER.md" rel="noopener">docs/INTER-RATER.md</a>.</p>

<section class="panel">
  <h2>Four rules for everyone who marks claims</h2>
  <ol>
    <li><strong>Mark how the claim is argued, not whether it is true.</strong> A real cover-up can be argued badly, and a false claim can be argued calmly.</li>
    <li><strong>Never compute a total score or verdict.</strong> Each of the seven patterns is marked and shown on its own.</li>
    <li><strong>Cite published evidence for every <code>marked</code> trait.</strong> No trait is marked from memory; every mark requires a quote or cited passage from a published source.</li>
    <li><strong>Use <code>unclear</code> honestly.</strong> When sources don't show a trait clearly, mark <code>unclear</code> instead of guessing.</li>
  </ol>
</section>

<h2>The seven argument patterns</h2>
<p class="help">From <em>The Conspiracy Theory Handbook</em> (Stephan Lewandowsky &amp; John Cook, 2020). It calls them CONSPIR, after their first letters.</p>
<div class="table-wrap">
  <table>
    <thead>
      <tr>
        <th scope="col">Pattern</th>
        <th scope="col">When to mark <code>marked</code></th>
      </tr>
    </thead>
    <tbody>
      ${TRAITS.map(
        (t) => `<tr>
        <td><span class="trait-letter">${t.letter}</span><strong>${esc(t.name)}</strong><br><code>${t.key}</code></td>
        <td>${esc(t.short)}</td>
      </tr>`
      ).join("\n      ")}
    </tbody>
  </table>
</div>

<h2>Three questions about the claim itself</h2>
<dl class="facts">
  <dt>Can it be disproved?</dt>
  <dd><code>falsifiable</code>, <code>partly_falsifiable</code>, or <code>unfalsifiable</code>, with a plain description of the evidence that would show the claim is false. "Falsifiable" means evidence could prove it wrong.</dd>
  <dt>How many people would have to know?</dt>
  <dd>From <code>tens</code> up to <code>hundreds_of_thousands_plus</code>, or <code>unknown</code> when no source gives a count, and who they would be.</dd>
  <dt>What has to be true, step by step?</dt>
  <dd>Each step is labeled <code>documented</code>, <code>disputed</code>, <code>unproven</code> or <code>refuted</code>, with links to sources.</dd>
</dl>

<h2>Testing whether people agree</h2>
<p>Two or more people mark the same claims without seeing our marks or each other's. Then they run this tool from our code:</p>
<div class="panel">
  <code>node tools/check-agreement.mjs rater-a.json rater-b.json</code>
</div>
<p>For each pattern, it shows how often people agreed, and how much better that is than agreeing by luck (two standard measures, Cohen's kappa and Fleiss' kappa). It lists each disagreement, so unclear rules can be fixed. Full instructions are in <a href="${REPO}/blob/main/docs/INTER-RATER.md" rel="noopener">docs/INTER-RATER.md</a>.</p>`;

  page(
    "/rubric/",
    layout({
      title: "How we mark claims",
      url: "/rubric/",
      active: "rubric",
      description:
        "The rules for marking claims, and how to test whether different people mark them the same way.",
      body,
    }),
    gitDate("docs/RUBRIC.md", "docs/INTER-RATER.md", "tools/build-site.mjs"),
    "How we mark claims"
  );
}

function dataPage() {
  const reviewCounts = claims.reduce((m, c) => ({ ...m, [c.review_status]: (m[c.review_status] || 0) + 1 }), {});
  const body = `<h1>Open data: Claim Structure Lab</h1>
<p class="lead">All ${claims.length} structured claim entries (${provenClaims.length} documented historical conspiracies and ${refutedClaims.length} theories refuted by evidence) are published as open data under <a href="#license">CC BY 4.0</a>.</p>

<h2>Downloads &amp; stable links</h2>
<ul>
  <li><a href="/data/claims.json" download>claims.json</a> — All ${claims.length} claim records as a single JSON array.</li>
  <li><a href="/data/claims.csv" download>claims.csv</a> — Flat CSV table (one row per claim, one column for each argument pattern, no total score).</li>
  <li><a href="/data/claim.schema.json">claim.schema.json</a> — JSON Schema (2020-12) enforced by <code>node tools/validate-claims.mjs</code>.</li>
  <li>Individual claim JSON files: ${claims.map((c) => `<a href="/data/claims/${esc(c.id)}.json">${esc(c.id)}</a>`).join(" · ")}</li>
  <li><a href="/llms.txt">llms.txt</a> — Plain-text guide to pages and data files for AI assistants.</li>
</ul>
<p class="help">All files under <code>/data/</code> are served with <code>Access-Control-Allow-Origin: *</code> so researchers, students, and scripts can fetch them directly.</p>

<h2>Honest review status counts</h2>
<div class="table-wrap">
  <table>
    <thead>
      <tr>
        <th scope="col">Review status</th>
        <th scope="col">Meaning</th>
        <th scope="col">Entries</th>
      </tr>
    </thead>
    <tbody>
      <tr><td><code>ai-drafted</code></td><td>Drafted by AI from published sources; not yet checked by a human reviewer.</td><td>${reviewCounts["ai-drafted"] || 0}</td></tr>
      <tr><td><code>human-checked</code></td><td>Verified against cited published sources by a human reviewer.</td><td>${reviewCounts["human-checked"] || 0}</td></tr>
      <tr><td><code>inter-rater-tested</code></td><td>Marked separately by two or more people, with their agreement measured.</td><td>${reviewCounts["inter-rater-tested"] || 0}</td></tr>
    </tbody>
  </table>
</div>

<h2 id="license">Licenses &amp; attribution</h2>
<p>The curated dataset in <code>data/claims/</code> is licensed under the <a href="https://creativecommons.org/licenses/by/4.0/" rel="noopener">Creative Commons Attribution 4.0 International License (CC BY 4.0)</a>. The website, schema, validator, and agreement tool are open source under the <a href="${REPO}/blob/main/LICENSE" rel="noopener">MIT License</a>. The seven argument patterns come from <a href="https://skepticalscience.com/docs/ConspiracyTheoryHandbook.pdf" rel="noopener"><em>The Conspiracy Theory Handbook</em></a> by Stephan Lewandowsky and John Cook (2020).</p>`;

  page(
    "/data/",
    layout({
      title: "Open data",
      url: "/data/",
      active: "data",
      description: `Download all ${claims.length} Claim Structure Lab entries as JSON or CSV, plus the JSON Schema (2020-12), under CC BY 4.0.`,
      body,
    }),
    gitDate("data", "tools/build-site.mjs"),
    "Open data"
  );
}

function aboutPage() {
  const body = `<h1>About Claim Structure Lab</h1>
<p class="lead"><strong>The question:</strong> What evidence exposed real cover-ups, and does this claim have any?</p>

<h2>Why it's hard to answer today</h2>
<p>Fact-checks usually rule on whether one specific claim is true or false. That helps for a single headline, but it doesn't show you the underlying structure of an argument—and people rightly point out that real conspiracies (such as Watergate, Tuskegee, MKUltra, COINTELPRO, and coordinated tobacco disinformation) really happened.</p>

<h2>How Claim Structure Lab goes about it</h2>
<p>Each claim starts with its evidence: the documents, court cases, investigations and whistleblowers that exposed it, with dates, or a plain note that we found none.</p>
<p>Instead of a "conspiracy score," this free static site breaks claims down by structure: whether anything could disprove them, how many people would have to keep the secret, how unproven steps stack up, and which of the seven argument patterns from <a href="https://skepticalscience.com/docs/ConspiracyTheoryHandbook.pdf" rel="noopener"><em>The Conspiracy Theory Handbook</em></a> (Stephan Lewandowsky &amp; John Cook, 2020) show up in published accounts. Real historical conspiracies sit side by side with theories refuted by evidence so you can compare them yourself.</p>
<p>Every marked trait requires a quote or published source. Each trait is shown on its own—never summed into a total score—because a true claim can be argued badly and a false claim can be argued well.</p>

${handbookWarning()}

<h2>What we know so far, and what we don't know yet</h2>
<p>All ${provenClaims.length} proven cases here came out through records that others could check. We found nothing like that for the ${refutedClaims.length} theories in the sources we read. ${claims.length} cases are too few to prove a rule.</p>
<p>We have an open schema, an automated validator, ${claims.length} initial AI-drafted claim entries grounded in primary government, court, and peer-reviewed sources, a coding rubric, and a tool that measures whether people agree (<code>tools/check-agreement.mjs</code>). <strong>What we don't know yet:</strong> whether different people using these rules will mark the same claims the same way. Until human reviewers check every entry and mark the claims without seeing ours, all initial entries remain clearly labeled <code>ai-drafted</code>.</p>

<h2>Privacy &amp; cost ($0)</h2>
<ul>
  <li><strong>No running cost ($0):</strong> Static HTML, CSS, JavaScript, and open JSON/CSV files hosted on Cloudflare's free tier with zero runtime dependencies and no servers.</li>
  <li><strong>No tracking and no built-in AI:</strong> No analytics, no ads, no third-party scripts or fonts. On <a href="/analyze/">Check a claim with your AI</a>, anything you paste stays on your device and never enters a URL or link.</li>
  <li><strong>Open source:</strong> Code is <a href="${REPO}/blob/main/LICENSE" rel="noopener">MIT-licensed</a>; claim data is <a href="/data/#license">CC BY 4.0</a>. Part of the <a href="https://usefulailab.org/projects/claim-structure-lab" rel="noopener">Useful AI Lab</a>.</li>
</ul>

<h2>Related research</h2>
<ul>
  <li><a href="https://skepticalscience.com/docs/ConspiracyTheoryHandbook.pdf" rel="noopener">The Conspiracy Theory Handbook</a> — Stephan Lewandowsky &amp; John Cook (2020).</li>
  <li><a href="https://aclanthology.org/2026.tacl-1.96/" rel="noopener">ConspirED</a> — research dataset labeled with six of the same seven patterns.</li>
  <li><a href="https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0147905" rel="noopener">On the Viability of Conspiratorial Beliefs</a> — David Robert Grimes (2016, <em>PLOS ONE</em>).</li>
</ul>`;

  page(
    "/about/",
    layout({
      title: "About",
      url: "/about/",
      active: "about",
      description:
        "Why Claim Structure Lab exists, why it never turns argument patterns into a score, what hasn't been human-reviewed yet, and its $0 privacy-first architecture.",
      body,
    }),
    gitDate("tools/build-site.mjs", "README.md"),
    "About"
  );
}

// ---------------------------------------------------------------- CSV export (never includes a total score or verdict)
function buildCsv(list) {
  const cols = [
    "id",
    "title",
    "timeframe",
    "category",
    "review_status",
    "last_checked",
    "checked_by",
    "core_claim",
    "evidence",
    "falsifiability_level",
    "what_could_disprove",
    "conspiracy_size_order",
    "conspiracy_size_estimate",
    "unproven_steps_summary",
    ...TRAIT_KEYS.map((k) => `trait_${k}`),
    "source_urls",
  ];
  const cell = (v) => {
    const s = v == null ? "" : Array.isArray(v) ? v.join("; ") : String(v);
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const rows = list.map((c) => [
    c.id,
    c.title,
    c.timeframe,
    c.category,
    c.review_status,
    c.last_checked ?? "Not checked yet",
    c.checked_by,
    c.core_claim,
    [c.evidence.answer, ...c.evidence.items.map((it) => `${it.date}: ${it.what}`)].join(" "),
    c.structure.falsifiability.level,
    c.structure.falsifiability.what_could_disprove,
    c.structure.conspiracy_size.order_of_magnitude,
    c.structure.conspiracy_size.estimate_label,
    c.structure.unproven_steps.summary,
    ...TRAIT_KEYS.map((k) => c.traits[k].status),
    c.sources.map((s) => s.url),
  ]);
  return [cols, ...rows].map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}

// ---------------------------------------------------------------- sitemap.xml & llms.txt
function buildSitemap() {
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${pages.map((p) => `  <url><loc>${SITE}${p.url}</loc><lastmod>${p.lastmod}</lastmod></url>`).join("\n")}
</urlset>
`;
}

function buildLlms() {
  return `# Claim Structure Lab

> What evidence exposed real cover-ups, and does this claim have any? Shows the documents, court cases, investigations and whistleblowers behind ${provenClaims.length} proven cover-ups, beside ${refutedClaims.length} theories refuted by evidence.

Claim Structure Lab is part of the [Useful AI Lab](https://usefulailab.org): free ($0 to run), open source (MIT code, CC BY 4.0 data), no ads or tracking, and no server or built-in AI. Anything a person pastes on /analyze/ stays in their browser and never goes in a URL or link. Project page: https://usefulailab.org/projects/claim-structure-lab. Source: ${REPO}

## Pages

- [Browse & filter claims](${SITE}/): browse all ${claims.length} claims; URL filters \`category\`, \`trait\`, \`status\`, \`q\`.
- [Compare side by side](${SITE}/compare/): compare any two claims side by side; URL params \`left\` and \`right\` (e.g. \`?left=watergate-cover-up&right=apollo-moon-landing-hoax\`).
- [Check a claim with your AI](${SITE}/analyze/): paste a claim and get a prompt that asks what the evidence says, whether independent sources confirm or refute it, and how it is argued.
- Claim pages: \`${SITE}/claims/<id>/\`, including [Watergate](${SITE}/claims/watergate-cover-up/) and [Apollo Moon Landing Hoax](${SITE}/claims/apollo-moon-landing-hoax/).
- [How we mark claims](${SITE}/rubric/): the marking rules, and how to test whether people agree.
- [Open data](${SITE}/data/): JSON, CSV, and JSON Schema downloads under CC BY 4.0.
- [About](${SITE}/about/): methodology, limits, and $0 cost statement.
- [Sitemap](${SITE}/sitemap.xml): every public page.

## Data (CC BY 4.0)

- [All claims, JSON](${SITE}/data/claims.json): ${claims.length} structured claim records.
- [All claims, CSV](${SITE}/data/claims.csv): flat CSV with one column for each argument pattern (no total score).
- [JSON Schema](${SITE}/data/claim.schema.json): JSON Schema (2020-12) validated by \`tools/validate-claims.mjs\`.
- Per-claim JSON: \`${SITE}/data/claims/<id>.json\`.

## Using it with an AI

Browse, compare, and individual claim views include "Copy for AI" and Ask Claude / ChatGPT / Grok / Perplexity buttons carrying the structured data and published sources. On /analyze/, pasted text stays local and uses copy-first so personal or pasted text never enters a URL or link.

## Keep in mind

- The seven argument patterns can't tell a real cover-up from a false claim. The handbook they come from says so (page 10): "${HANDBOOK_QUOTE}" Proven cases here were marked on what investigators later found, and theories on how believers argue, so the marks are not comparable.
- Every trait is shown on its own; there is never a total score, and the traits never decide whether a claim is true. \`refuted_by_evidence\` comes from the cited source in \`refuted_by\`.
- Check each entry's \`review_status\`: initial entries are marked \`ai-drafted\` until human reviewers check the sources and two or more people have marked them separately.
- Every marked trait must cite published sources and grounded evidence.

## The lab

- [Useful AI Lab](https://usefulailab.org): every project, its principles and costs
- [Principles](https://usefulailab.org/principles)
- [All lab sites, for AI tools](https://usefulailab.org/llms.txt)
`;
}

// ---------------------------------------------------------------- run
fs.mkdirSync(OUT, { recursive: true });
homePage();
comparePage();
analyzePage();
for (const c of claims) claimPage(c);
rubricPage();
dataPage();
aboutPage();

write(
  "404.html",
  layout({
    title: "Page not found",
    url: "/404",
    description: "Page not found.",
    body: '<h1>Page not found</h1><p><a href="/">Browse claims</a>, <a href="/compare/">compare two claims side by side</a>, or <a href="/analyze/">check a claim with your AI</a>.</p>',
  })
);

write("data/claims.json", JSON.stringify(claims, null, 2) + "\n");
write("data/claims.csv", buildCsv(claims));
write("data/claim.schema.json", fs.readFileSync(path.join(ROOT, "data/schema/claim.schema.json"), "utf8"));
for (const c of claims) {
  write(`data/claims/${c.id}.json`, JSON.stringify(c, null, 2) + "\n");
}
write("sitemap.xml", buildSitemap());
write("llms.txt", buildLlms());

console.log(`Built ${pages.length} pages (${claims.length} claims) into ${path.relative(ROOT, OUT) || "."}`);

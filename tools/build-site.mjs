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
const { items, failures } = validateDirectory();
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
    ${navItem("/analyze/", "Analyze with your AI", "analyze")}
    ${navItem("/rubric/", "Rubric & agreement", "rubric")}
    ${navItem("/data/", "Open data", "data")}
    ${navItem("/about/", "About", "about")}
  </nav>
</header>
<main id="main">
${body}
</main>
<footer class="site">
  <p>MIT open-source code (<a href="${REPO}" rel="noopener">GitHub</a>) · Claim dataset licensed <a href="/data/#license">CC BY 4.0</a> · Seven CONSPIR traits from <a href="https://skepticalscience.com/docs/ConspiracyTheoryHandbook.pdf" rel="noopener">The Conspiracy Theory Handbook</a> (Lewandowsky &amp; Cook, 2020).</p>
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
    return `<div class="flag-summary" aria-label="CONSPIR argument patterns">
  <span class="flag-label">Red flags noted:</span>
  <span class="flag-chip st-not_marked">None of the seven CONSPIR patterns flagged</span>
  ${linkToSection ? '<a class="flag-jump" href="#patterns">See all seven checked individually</a>' : ""}
</div>`;
  }

  return `<div class="flag-summary" aria-label="CONSPIR argument patterns">
  ${
    marked.length
      ? `<span class="flag-label">Red flags noted:</span>
  <span class="flag-chips">${marked.map((t) => chip(t, "st-marked")).join(" ")}</span>`
      : `<span class="flag-label">Red flags noted:</span>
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
  <p class="core">${esc(claim.core_claim)}</p>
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
  const body = `<h1>See how a claim is argued, and what the evidence says</h1>
<p class="lead">Compare real historical cover-ups beside theories the evidence refutes. For each claim, see at a glance whether anything could prove it wrong, how many people would have to keep quiet, where the chain of steps holds up or breaks, and which specific argument patterns show up.</p>
<p class="notice notice-compact"><strong>No score:</strong> Each argument pattern is shown on its own and never decides whether a claim is true, because a true claim can be argued badly and a false one argued well. "Refuted by evidence" comes from the sources, not from the patterns. All ${claims.length} entries are currently <strong>AI-drafted</strong> and awaiting human source checks and inter-rater testing.</p>

<div class="actions">
  <a class="button" href="/compare/">Compare two claims side by side</a>
  <a class="button secondary" href="/analyze/">Analyze your own claim with AI</a>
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
      <label for="trait">Red flag shown</label>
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
        <option value="inter-rater-tested">Inter-rater tested</option>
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
        "Compare how documented cover-ups and theories refuted by evidence are argued using the seven CONSPIR traits, falsifiability, conspiracy size, and unproven steps. No total score.",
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
  <td class="cell-st-${l.status}"><span class="badge st-${l.status}">${esc(TRAIT_UI_LABELS[l.status])}</span><p class="help">${esc(l.explanation)}</p></td>
  <td class="cell-st-${r.status}"><span class="badge st-${r.status}">${esc(TRAIT_UI_LABELS[r.status])}</span><p class="help">${esc(r.explanation)}</p></td>
</tr>`;
  }).join("\n");

  const body = `<h1>Compare two claims side by side</h1>
<p class="lead">Put a real historical cover-up beside a theory the evidence refutes, or compare any two claims, across whether it can be disproved, how many people would have to keep quiet, how steps stack up, and each argument pattern.</p>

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
      ${refutedLine(right)}
      <p class="takeaway-inline"><strong>Takeaway:</strong> ${esc(right.comparison_note)}</p>
      <dl class="facts">
        <dt>Can it be disproved?</dt><dd><span class="badge tone-${esc(rightFals.tone)}">${esc(rightFals.label)}</span> ${esc(right.structure.falsifiability.what_could_disprove)}</dd>
        <dt>People in the secret</dt><dd>${esc(right.structure.conspiracy_size.estimate_label)}</dd>
        <dt>Chain of steps</dt><dd><span class="badge tone-${esc(rightSteps.tone)}">${esc(rightSteps.label)}</span> ${esc(right.structure.unproven_steps.summary)}</dd>
      </dl>
    </div>
  </div>
  <h2>Seven CONSPIR argument patterns side by side (no total score)</h2>
  <p class="help">Each pattern is checked on its own, never added up, and never used to decide whether a claim is true.</p>
  <div class="table-wrap">
    <table>
      <thead>
        <tr>
          <th scope="col">Argument pattern (checked individually)</th>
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
        "Compare any two claims in Claim Structure Lab side by side across falsifiability, conspiracy size, unproven steps, and each individual CONSPIR trait.",
      body,
      scripts: [{ src: "/vendor/ai-copy.js" }, { src: "/vendor/url-state.js" }, { src: "/compare.js", module: true }],
    }),
    gitDate("site/compare.js", "data/claims", "tools/build-site.mjs"),
    "Compare claims side by side"
  );
}

function analyzePage() {
  const body = `<h1>Analyze a claim with your AI</h1>
<p class="lead">Paste any claim you want to examine—from a headline, a post, or a conversation—and get a structured prompt based on the seven CONSPIR traits, falsifiability, conspiracy size, and unproven steps to copy into the AI assistant you already use.</p>
<p class="privacy"><strong>Stays on your device:</strong> This site runs no AI and has no server. Anything you paste stays only in your browser memory—it is never saved, never logged, never put in the page URL, and never placed in outbound Ask links (clicking Ask Claude / ChatGPT / Grok / Perplexity copies the prompt to your clipboard first for you to paste).</p>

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
    <label for="opt-steps"><input id="opt-steps" type="checkbox" checked> Ask AI to break down the chain of documented, disputed, and unproven steps</label>
  </div>
  <div class="field check">
    <label for="opt-compare"><input id="opt-compare" type="checkbox" checked> Ask AI to compare secrecy size and falsifiability with a documented historical conspiracy</label>
  </div>
  <div class="actions">
    <button type="button" class="secondary" id="clear-claim">Clear text</button>
  </div>
</section>

<section aria-labelledby="prompt-heading">
  <h2 id="prompt-heading">2. Copy or open in your AI chat</h2>
  <p class="help">The prompt explicitly instructs your AI to evaluate each CONSPIR trait individually with quotes or sources, and never compute a total score or declare the claim true or false.</p>
  <div id="analyze-ai">
    <p class="help">Enable JavaScript to build and copy your custom prompt, or read the <a href="/rubric/">coding rubric</a> to apply the framework yourself.</p>
  </div>
</section>`;

  page(
    "/analyze/",
    layout({
      title: "Analyze a claim with your AI",
      url: "/analyze/",
      active: "analyze",
      description:
        "Paste any claim locally in your browser to build a structured CONSPIR and falsifiability prompt for Claude, ChatGPT, Grok, or Perplexity—private, free, and with no total score or true/false verdict.",
      body,
      scripts: [{ src: "/vendor/ai-copy.js" }, { src: "/analyze.js", module: true }],
    }),
    gitDate("site/analyze.js", "site/prompt-builder.js", "tools/build-site.mjs"),
    "Analyze a claim with your AI"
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
  <span class="badge rev-subtle rev-${esc(claim.review_status)}">${esc(REVIEW_SHORT_LABELS[claim.review_status])} · checked ${esc(claim.last_checked)}</span>
</div>
<p class="lead">${esc(claim.core_claim)}</p>
${refutedLine(claim, claim.refuted_by ? ` ${citeLinks(claim.refuted_by.source_ids)}` : "")}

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

<h2 id="patterns">4. Seven CONSPIR argument patterns (each on its own; no total score)</h2>
<p class="help">Every flagged pattern must cite a published source. We never add patterns up or use them to decide whether a claim is true. See the <a href="/rubric/">coding rubric</a>.</p>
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
      description: `${claim.core_claim} Structural analysis across falsifiability, conspiracy size, unproven steps, and each individual CONSPIR trait.`,
      body,
      scripts: [{ src: "/vendor/ai-copy.js" }, { src: "/claim-page.js", module: true }],
    }),
    gitDate(`data/claims/${claim.id}.json`, "tools/build-site.mjs"),
    claim.title
  );
}

function rubricPage() {
  const body = `<h1>Coding rubric &amp; inter-rater agreement</h1>
<p class="lead">The core test of Claim Structure Lab is whether different people reading the same sources mark the same claims the same way. This page summarizes the rubric in <a href="${REPO}/blob/main/docs/RUBRIC.md" rel="noopener">docs/RUBRIC.md</a> and the multi-rater agreement protocol in <a href="${REPO}/blob/main/docs/INTER-RATER.md" rel="noopener">docs/INTER-RATER.md</a>.</p>

<section class="panel">
  <h2>Four rules every rater follows</h2>
  <ol>
    <li><strong>Code how the claim is argued, not whether it is true.</strong> A real cover-up can be argued badly, and a false claim can be argued calmly.</li>
    <li><strong>Never compute a total score or verdict.</strong> Each of the seven CONSPIR traits is evaluated and displayed on its own.</li>
    <li><strong>Cite published evidence for every <code>marked</code> trait.</strong> No trait is marked from memory; every mark requires a quote or cited passage from a published source.</li>
    <li><strong>Use <code>unclear</code> honestly.</strong> When sources don't show a trait clearly, mark <code>unclear</code> instead of guessing.</li>
  </ol>
</section>

<h2>The seven CONSPIR traits</h2>
<p class="help">Adapted from <em>The Conspiracy Theory Handbook</em> (Stephan Lewandowsky &amp; John Cook, 2020).</p>
<div class="table-wrap">
  <table>
    <thead>
      <tr>
        <th scope="col">Trait</th>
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

<h2>Three structural properties</h2>
<dl class="facts">
  <dt>Falsifiability</dt>
  <dd><code>falsifiable</code>, <code>partly_falsifiable</code>, or <code>unfalsifiable</code>, paired with a plain-language statement of what concrete evidence could disprove the claim.</dd>
  <dt>Conspiracy size</dt>
  <dd>Estimated number of insiders required to keep the secret (<code>tens</code>, <code>hundreds</code>, <code>thousands</code>, <code>tens_of_thousands</code>, or <code>hundreds_of_thousands_plus</code>) and the specific roles involved.</dd>
  <dt>Unproven steps</dt>
  <dd>Explicit chain of premises required for the claim to hold, labeling each step <code>documented</code>, <code>disputed</code>, or <code>unproven</code> with source links.</dd>
</dl>

<h2>Testing whether different raters agree</h2>
<p>Two or more people code the same claims blind (without seeing existing trait marks or each other's files) and run the repository's zero-dependency CLI:</p>
<div class="panel">
  <code>node tools/check-agreement.mjs rater-a.json rater-b.json</code>
</div>
<p>The tool reports <strong>per-trait</strong> percent agreement, unanimous agreement, Cohen's kappa (for 2 raters), and Fleiss' kappa (for 2 or more raters), flagging specific disagreements so the rubric can be clarified wherever raters diverge. Full instructions and the rater JSON format are in <a href="${REPO}/blob/main/docs/INTER-RATER.md" rel="noopener">docs/INTER-RATER.md</a>.</p>`;

  page(
    "/rubric/",
    layout({
      title: "Coding rubric & inter-rater agreement",
      url: "/rubric/",
      active: "rubric",
      description:
        "How raters code claims on the seven CONSPIR traits and structural properties, plus how Claim Structure Lab tests inter-rater agreement with Cohen's and Fleiss' kappa.",
      body,
    }),
    gitDate("docs/RUBRIC.md", "docs/INTER-RATER.md", "tools/build-site.mjs"),
    "Coding rubric & inter-rater agreement"
  );
}

function dataPage() {
  const reviewCounts = claims.reduce((m, c) => ({ ...m, [c.review_status]: (m[c.review_status] || 0) + 1 }), {});
  const body = `<h1>Open data: Claim Structure Lab</h1>
<p class="lead">All ${claims.length} structured claim entries (${provenClaims.length} documented historical conspiracies and ${refutedClaims.length} theories refuted by evidence) are published as open data under <a href="#license">CC BY 4.0</a>.</p>

<h2>Downloads &amp; stable links</h2>
<ul>
  <li><a href="/data/claims.json" download>claims.json</a> — All ${claims.length} claim records as a single JSON array.</li>
  <li><a href="/data/claims.csv" download>claims.csv</a> — Flat CSV table (one row per claim, individual columns for each CONSPIR trait, no total score or verdict column).</li>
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
      <tr><td><code>inter-rater-tested</code></td><td>Independently coded by 2+ people with measured agreement.</td><td>${reviewCounts["inter-rater-tested"] || 0}</td></tr>
    </tbody>
  </table>
</div>

<h2 id="license">Licenses &amp; attribution</h2>
<p>The curated dataset in <code>data/claims/</code> is licensed under the <a href="https://creativecommons.org/licenses/by/4.0/" rel="noopener">Creative Commons Attribution 4.0 International License (CC BY 4.0)</a>. The website, schema, validator, and inter-rater agreement CLI are open source under the <a href="${REPO}/blob/main/LICENSE" rel="noopener">MIT License</a>. The seven CONSPIR traits come from <a href="https://skepticalscience.com/docs/ConspiracyTheoryHandbook.pdf" rel="noopener"><em>The Conspiracy Theory Handbook</em></a> by Stephan Lewandowsky and John Cook (2020).</p>`;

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
<p class="lead"><strong>The question:</strong> How can I tell a real cover-up from a conspiracy theory?</p>

<h2>Why it's hard to answer today</h2>
<p>Fact-checks usually rule on whether one specific claim is true or false. That helps for a single headline, but it doesn't show you the underlying structure of an argument—and people rightly point out that real conspiracies (such as Watergate, Tuskegee, MKUltra, COINTELPRO, and coordinated tobacco disinformation) really happened.</p>

<h2>How Claim Structure Lab goes about it</h2>
<p>Instead of a "conspiracy score," this free static site breaks claims down by structure: whether anything could disprove them, how many people would have to keep the secret, how unproven steps stack up, and how each of the seven CONSPIR traits from <a href="https://skepticalscience.com/docs/ConspiracyTheoryHandbook.pdf" rel="noopener"><em>The Conspiracy Theory Handbook</em></a> (Stephan Lewandowsky &amp; John Cook, 2020) appears in published accounts. Real historical conspiracies sit side by side with theories refuted by evidence so you can compare them yourself.</p>
<p>Every marked trait requires a quote or published source. Each trait is shown on its own—never summed into a total score—because a true claim can be argued badly and a false claim can be argued well.</p>

<h2>What we know so far, and what we don't know yet</h2>
<p>We have an open schema, an automated validator, ${claims.length} initial AI-drafted claim entries grounded in primary government, court, and peer-reviewed sources, a coding rubric, and an inter-rater agreement tool (<code>tools/check-agreement.mjs</code>). <strong>What we don't know yet:</strong> whether independent human raters using this rubric will mark the same claims the same way, or whether argument structure alone tells real cover-ups from false theories. Until human reviewers check every entry and complete blind inter-rater coding, all initial entries remain clearly labeled <code>ai-drafted</code>.</p>

<h2>Privacy &amp; cost ($0)</h2>
<ul>
  <li><strong>No running cost ($0):</strong> Static HTML, CSS, JavaScript, and open JSON/CSV files hosted on Cloudflare's free tier with zero runtime dependencies and no servers.</li>
  <li><strong>No tracking and no built-in AI:</strong> No analytics, no ads, no third-party scripts or fonts. On <a href="/analyze/">Analyze with your AI</a>, anything you paste stays on your device and never enters a URL or link.</li>
  <li><strong>Open source:</strong> Code is <a href="${REPO}/blob/main/LICENSE" rel="noopener">MIT-licensed</a>; claim data is <a href="/data/#license">CC BY 4.0</a>. Part of the <a href="https://usefulailab.org/projects/claim-structure-lab" rel="noopener">Useful AI Lab</a>.</li>
</ul>

<h2>Related research</h2>
<ul>
  <li><a href="https://skepticalscience.com/docs/ConspiracyTheoryHandbook.pdf" rel="noopener">The Conspiracy Theory Handbook</a> — Stephan Lewandowsky &amp; John Cook (2020).</li>
  <li><a href="https://aclanthology.org/2026.tacl-1.96/" rel="noopener">ConspirED</a> — research dataset labeled with six of the CONSPIR traits.</li>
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
    "core_claim",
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
    c.last_checked,
    c.core_claim,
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

> See how a claim is argued, and what the evidence says. Compares documented historical conspiracies beside theories refuted by evidence across falsifiability, conspiracy size, unproven steps, and each of the seven CONSPIR traits from The Conspiracy Theory Handbook (Lewandowsky & Cook, 2020), with no total score.

Claim Structure Lab is part of the [Useful AI Lab](https://usefulailab.org): free ($0 to run), open source (MIT code, CC BY 4.0 data), no ads or tracking, and no server or built-in AI. Anything a person pastes on /analyze/ stays in their browser and never goes in a URL or link. Project page: https://usefulailab.org/projects/claim-structure-lab. Source: ${REPO}

## Pages

- [Browse & filter claims](${SITE}/): browse all ${claims.length} claims; URL filters \`category\`, \`trait\`, \`status\`, \`q\`.
- [Compare side by side](${SITE}/compare/): compare any two claims side by side; URL params \`left\` and \`right\` (e.g. \`?left=watergate-cover-up&right=apollo-moon-landing-hoax\`).
- [Analyze with your AI](${SITE}/analyze/): paste a claim locally in your browser to build a structured CONSPIR and falsifiability prompt for Claude, ChatGPT, Grok, or Perplexity.
- Claim pages: \`${SITE}/claims/<id>/\`, including [Watergate](${SITE}/claims/watergate-cover-up/) and [Apollo Moon Landing Hoax](${SITE}/claims/apollo-moon-landing-hoax/).
- [Coding rubric & inter-rater agreement](${SITE}/rubric/): how raters code claims and measure agreement with Cohen's and Fleiss' kappa.
- [Open data](${SITE}/data/): JSON, CSV, and JSON Schema downloads under CC BY 4.0.
- [About](${SITE}/about/): methodology, limits, and $0 cost statement.
- [Sitemap](${SITE}/sitemap.xml): every public page.

## Data (CC BY 4.0)

- [All claims, JSON](${SITE}/data/claims.json): ${claims.length} structured claim records.
- [All claims, CSV](${SITE}/data/claims.csv): flat CSV with individual columns for each CONSPIR trait (no total score or verdict).
- [JSON Schema](${SITE}/data/claim.schema.json): JSON Schema (2020-12) validated by \`tools/validate-claims.mjs\`.
- Per-claim JSON: \`${SITE}/data/claims/<id>.json\`.

## Using it with an AI

Browse, compare, and individual claim views include "Copy for AI" and Ask Claude / ChatGPT / Grok / Perplexity buttons carrying the structured data and published sources. On /analyze/, pasted text stays local and uses copy-first so personal or pasted text never enters a URL or link.

## Keep in mind

- Every trait is shown on its own; there is never a total score, and the traits never decide whether a claim is true. \`refuted_by_evidence\` comes from the cited source in \`refuted_by\`.
- Check each entry's \`review_status\`: initial entries are marked \`ai-drafted\` until human reviewers check the sources and complete independent inter-rater testing.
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
    body: '<h1>Page not found</h1><p><a href="/">Browse claims</a>, <a href="/compare/">compare two claims side by side</a>, or <a href="/analyze/">analyze a claim with your AI</a>.</p>',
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

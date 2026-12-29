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
  FALSIFIABILITY_LABELS,
  REPO,
  REVIEW_LABELS,
  SITE,
  SIZE_ORDER_LABELS,
  TRAITS,
  TRAIT_STATUS_LABELS,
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

// Order: proven conspiracies first (alphabetical), then unproven/untestable (alphabetical)
const claims = items
  .map((x) => x.doc)
  .sort((a, b) => (a.category === b.category ? a.title.localeCompare(b.title) : a.category === "proven_conspiracy" ? -1 : 1));
const byId = new Map(claims.map((c) => [c.id, c]));

const provenClaims = claims.filter((c) => c.category === "proven_conspiracy");
const unprovenClaims = claims.filter((c) => c.category === "unproven_or_untestable");
const maxChecked = claims.reduce((m, c) => (c.last_checked > m ? c.last_checked : m), "2026-01-01");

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
  <p>A <a href="https://usefulailab.org/projects/claim-structure-lab" rel="noopener">Useful AI Lab</a> project. $0 running cost. No ads, no tracking, no total scores, and no true/false verdicts.</p>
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
function traitPillList(claim) {
  return `<ul class="trait-strip" aria-label="Individual CONSPIR traits">
${TRAITS.map((t) => {
  const st = claim.traits[t.key].status;
  return `  <li class="trait-pill st-${st}" title="${esc(`${t.name}: ${TRAIT_STATUS_LABELS[st]}`)}"><strong>${t.letter}</strong> ${esc(TRAIT_STATUS_LABELS[st])}</li>`;
}).join("\n")}
</ul>`;
}

function claimCard(claim) {
  const markedKeys = TRAIT_KEYS.filter((k) => claim.traits[k].status === "marked");
  const searchBlob = [
    claim.title,
    claim.core_claim,
    claim.summary,
    claim.comparison_note,
    claim.timeframe,
    CATEGORY_LABELS[claim.category],
  ]
    .join(" ")
    .toLowerCase();

  return `<li class="claim-card" data-id="${esc(claim.id)}" data-category="${esc(claim.category)}" data-review="${esc(claim.review_status)}" data-marked-traits="${esc(markedKeys.join(" "))}" data-search="${esc(searchBlob)}">
  <h3><a href="/claims/${esc(claim.id)}/">${esc(claim.title)}</a> <span class="help">(${esc(claim.timeframe)})</span></h3>
  <div class="badge-row">
    <span class="badge cat-${esc(claim.category)}">${esc(CATEGORY_LABELS[claim.category])}</span>
    <span class="badge rev-${esc(claim.review_status)}">${esc(REVIEW_LABELS[claim.review_status])}</span>
  </div>
  <p class="core">${esc(claim.core_claim)}</p>
  <div class="claim-meta">
    <span><strong>Falsifiability:</strong> ${esc(FALSIFIABILITY_LABELS[claim.structure.falsifiability.level])}</span>
    <span><strong>Conspiracy size:</strong> ${esc(SIZE_ORDER_LABELS[claim.structure.conspiracy_size.order_of_magnitude])}</span>
  </div>
  ${traitPillList(claim)}
  <p class="help"><a href="/claims/${esc(claim.id)}/">Read full structure &amp; sources</a> · <a href="/compare/?left=${esc(claim.id)}">Compare with another claim</a></p>
</li>`;
}

// ---------------------------------------------------------------- pages
function homePage() {
  const body = `<h1>See how a claim is argued, without being told whether it's true</h1>
<p class="lead">Fact-checks tell you whether one claim is true. Claim Structure Lab shows how a claim is built instead: whether anything could prove it wrong, how many people would have to be in on it, how unproven steps stack up, and how each of the seven CONSPIR traits appears—placing documented historical conspiracies beside unproven and untestable theories.</p>
<p class="notice"><strong>No total score, no verdict—and honest review status:</strong> Each trait is shown on its own because a total reads like a verdict, a true claim can be argued badly, and a false claim can be argued well. All ${claims.length} initial entries are marked <strong>AI-drafted</strong> until human reviewers check every source and independent raters test whether people mark the same claims the same way.</p>

<div class="actions">
  <a class="button" href="/compare/">Compare two claims side by side</a>
  <a class="button secondary" href="/analyze/">Analyze your own claim with AI</a>
  <a class="button secondary" href="/data/">Download open data</a>
</div>

<section class="panel" aria-labelledby="filter-heading">
  <h2 id="filter-heading">Browse &amp; filter ${claims.length} claims</h2>
  <form class="filters" id="filters" role="search" action="/" method="get">
    <div class="field">
      <label for="category">Record group</label>
      <select id="category" name="category">
        <option value="">All groups (${claims.length})</option>
        <option value="proven_conspiracy">Documented historical conspiracies (${provenClaims.length})</option>
        <option value="unproven_or_untestable">Unproven or untestable theories (${unprovenClaims.length})</option>
      </select>
    </div>
    <div class="field">
      <label for="trait">Trait marked</label>
      <select id="trait" name="trait">
        <option value="">Any trait</option>
        ${TRAITS.map((t) => `<option value="${t.key}">${t.letter}: ${esc(t.name)}</option>`).join("\n        ")}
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
    <div class="field">
      <label for="q">Search text</label>
      <input id="q" name="q" type="search" autocomplete="off" placeholder="e.g. tapes, penicillin, 5G">
    </div>
    <noscript><button type="submit">Filter</button></noscript>
  </form>
  <p class="help" id="count" role="status" aria-live="polite">Showing ${claims.length} of ${claims.length} claims (${provenClaims.length} documented historical, ${unprovenClaims.length} unproven or untestable).</p>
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
        "Compare how documented historical conspiracies and unproven or untestable theories are argued using the seven CONSPIR traits, falsifiability, conspiracy size, and unproven steps—with no total score and no true/false verdict.",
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

  const staticRows = TRAITS.map((t) => {
    const l = left.traits[t.key];
    const r = right.traits[t.key];
    return `<tr>
  <th scope="row"><span class="trait-letter">${t.letter}</span>${esc(t.name)}</th>
  <td><span class="badge st-${l.status}">${esc(TRAIT_STATUS_LABELS[l.status])}</span><p class="help">${esc(l.evidence || l.explanation)}</p></td>
  <td><span class="badge st-${r.status}">${esc(TRAIT_STATUS_LABELS[r.status])}</span><p class="help">${esc(r.evidence || r.explanation)}</p></td>
</tr>`;
  }).join("\n");

  const body = `<h1>Compare two claims side by side</h1>
<p class="lead">Put a documented historical conspiracy beside an unproven or untestable theory—or compare any two claims—across falsifiability, conspiracy size, unproven steps, and each individual CONSPIR trait.</p>

<section class="panel" aria-labelledby="pick-compare">
  <h2 id="pick-compare">Choose two claims</h2>
  <form class="filters" id="compare-form" action="/compare/" method="get">
    <div class="field">
      <label for="left">Claim A</label>
      <select id="left" name="left">
        ${claims.map((c) => `<option value="${esc(c.id)}"${c.id === left.id ? " selected" : ""}>${esc(c.title)} (${c.category === "proven_conspiracy" ? "Historical" : "Unproven/untestable"})</option>`).join("\n        ")}
      </select>
    </div>
    <div class="field">
      <label for="right">Claim B</label>
      <select id="right" name="right">
        ${claims.map((c) => `<option value="${esc(c.id)}"${c.id === right.id ? " selected" : ""}>${esc(c.title)} (${c.category === "proven_conspiracy" ? "Historical" : "Unproven/untestable"})</option>`).join("\n        ")}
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
    <div class="compare-col">
      <p class="help">Claim A</p>
      <h3><a href="/claims/${esc(left.id)}/">${esc(left.title)}</a></h3>
      <div class="badge-row">
        <span class="badge cat-${esc(left.category)}">${esc(CATEGORY_LABELS[left.category])}</span>
        <span class="badge rev-${esc(left.review_status)}">${esc(REVIEW_LABELS[left.review_status])}</span>
      </div>
      <p>${esc(left.core_claim)}</p>
      <dl class="facts">
        <dt>Falsifiability</dt><dd>${esc(FALSIFIABILITY_LABELS[left.structure.falsifiability.level])} — ${esc(left.structure.falsifiability.what_could_disprove)}</dd>
        <dt>Conspiracy size</dt><dd>${esc(left.structure.conspiracy_size.estimate_label)} (${esc(SIZE_ORDER_LABELS[left.structure.conspiracy_size.order_of_magnitude])})</dd>
        <dt>Unproven steps</dt><dd>${esc(left.structure.unproven_steps.summary)}</dd>
      </dl>
    </div>
    <div class="compare-col">
      <p class="help">Claim B</p>
      <h3><a href="/claims/${esc(right.id)}/">${esc(right.title)}</a></h3>
      <div class="badge-row">
        <span class="badge cat-${esc(right.category)}">${esc(CATEGORY_LABELS[right.category])}</span>
        <span class="badge rev-${esc(right.review_status)}">${esc(REVIEW_LABELS[right.review_status])}</span>
      </div>
      <p>${esc(right.core_claim)}</p>
      <dl class="facts">
        <dt>Falsifiability</dt><dd>${esc(FALSIFIABILITY_LABELS[right.structure.falsifiability.level])} — ${esc(right.structure.falsifiability.what_could_disprove)}</dd>
        <dt>Conspiracy size</dt><dd>${esc(right.structure.conspiracy_size.estimate_label)} (${esc(SIZE_ORDER_LABELS[right.structure.conspiracy_size.order_of_magnitude])})</dd>
        <dt>Unproven steps</dt><dd>${esc(right.structure.unproven_steps.summary)}</dd>
      </dl>
    </div>
  </div>
  <h2>Seven CONSPIR traits side by side (no total score)</h2>
  <p class="help">Each trait is shown on its own with its grounded explanation or evidence. Do not add traits up into a score or verdict.</p>
  <div class="table-wrap">
    <table>
      <thead>
        <tr>
          <th scope="col">CONSPIR trait (individual)</th>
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
      ? unprovenClaims[0]
      : provenClaims[0];

  const body = `<p class="crumbs"><a href="/">Browse claims</a> › ${esc(CATEGORY_LABELS[claim.category])}</p>
<h1>${esc(claim.title)}</h1>
<div class="badge-row">
  <span class="badge cat-${esc(claim.category)}">${esc(CATEGORY_LABELS[claim.category])}</span>
  <span class="badge rev-${esc(claim.review_status)}">${esc(REVIEW_LABELS[claim.review_status])}</span>
  <span class="badge">Timeframe: ${esc(claim.timeframe)}</span>
</div>
<p class="lead">${esc(claim.core_claim)}</p>
<p class="notice"><strong>Review status (${esc(claim.review_status)}):</strong> ${esc(claim.review_notes)} Last checked ${esc(claim.last_checked)}.</p>
<p>${esc(claim.summary)}</p>
<p><strong>Why compare this claim:</strong> ${esc(claim.comparison_note)}</p>
<div class="actions">
  <a class="button" href="/compare/?left=${esc(claim.id)}&amp;right=${esc(peer.id)}">Compare with ${esc(peer.title)}</a>
  <a class="button secondary" href="/data/claims/${esc(claim.id)}.json">Download JSON</a>
</div>

<h2>Structural properties</h2>
<dl class="facts">
  <dt>Falsifiability</dt>
  <dd>
    <strong>${esc(FALSIFIABILITY_LABELS[claim.structure.falsifiability.level])}</strong> ${citeLinks(claim.structure.falsifiability.source_ids)}<br>
    <em>What could disprove it:</em> ${esc(claim.structure.falsifiability.what_could_disprove)}<br>
    ${esc(claim.structure.falsifiability.evidence)}
  </dd>
  <dt>Conspiracy size</dt>
  <dd>
    <strong>${esc(claim.structure.conspiracy_size.estimate_label)}</strong> (${esc(SIZE_ORDER_LABELS[claim.structure.conspiracy_size.order_of_magnitude])}) ${citeLinks(claim.structure.conspiracy_size.source_ids)}
    <ul>
      ${claim.structure.conspiracy_size.who_would_need_to_know.map((w) => `<li>${esc(w)}</li>`).join("\n      ")}
    </ul>
    <p>${esc(claim.structure.conspiracy_size.notes)}</p>
  </dd>
  <dt>Unproven steps</dt>
  <dd>${esc(claim.structure.unproven_steps.summary)}</dd>
</dl>

<div class="table-wrap">
  <table>
    <thead>
      <tr>
        <th scope="col">#</th>
        <th scope="col">Status</th>
        <th scope="col">Premise in the chain</th>
        <th scope="col">Documented evidence or gap</th>
      </tr>
    </thead>
    <tbody>
      ${claim.structure.unproven_steps.steps
        .map(
          (st, i) => `<tr>
        <td>${i + 1}</td>
        <td><span class="badge step-${esc(st.status)}">${esc(st.status)}</span></td>
        <td>${esc(st.step)}</td>
        <td>${esc(st.note)} ${citeLinks(st.source_ids)}</td>
      </tr>`
        )
        .join("\n      ")}
    </tbody>
  </table>
</div>

<h2>Seven CONSPIR traits (each shown on its own; no total score)</h2>
<p class="help">Every marked trait must cite a published source and grounded evidence. We never sum traits into a score or true/false verdict. See the <a href="/rubric/">coding rubric</a>.</p>
<div class="trait-cards">
${TRAITS.map((t) => {
  const tr = claim.traits[t.key];
  return `  <article class="trait-card">
    <div class="trait-head">
      <h3><span class="trait-letter">${t.letter}</span>${esc(t.name)}</h3>
      <span class="badge st-${esc(tr.status)}">${esc(TRAIT_STATUS_LABELS[tr.status])}</span>
    </div>
    <p class="help">${esc(t.short)}</p>
    <p>${esc(tr.explanation)}</p>
    ${tr.quote ? `<blockquote>"${esc(tr.quote)}"</blockquote>` : ""}
    ${tr.evidence ? `<p><strong>Cited evidence:</strong> ${esc(tr.evidence)} ${citeLinks(tr.source_ids)}</p>` : tr.source_ids?.length ? `<p class="help">Sources: ${citeLinks(tr.source_ids)}</p>` : ""}
  </article>`;
}).join("\n")}
</div>

<h2>Copy this entry for your AI</h2>
<div id="claim-ai-box" data-claim-id="${esc(claim.id)}">
  <p class="help">Enable JavaScript to copy this entry for Claude, ChatGPT, Grok, or Perplexity, or download <a href="/data/claims/${esc(claim.id)}.json">its JSON file</a>.</p>
</div>

<h2>Published sources</h2>
<ol>
${claim.sources
  .map(
    (s) =>
      `  <li id="src-${esc(s.id)}"><a href="${esc(s.url)}" rel="noopener">${esc(s.title)}</a> — ${esc(s.publisher)} (${s.year}) <span class="help">[${esc(s.type)}]</span></li>`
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
    claim.last_checked,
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
<p class="lead">All ${claims.length} structured claim entries (${provenClaims.length} documented historical conspiracies and ${unprovenClaims.length} unproven or untestable theories) are published as open data under <a href="#license">CC BY 4.0</a>.</p>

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
    maxChecked,
    "Open data"
  );
}

function aboutPage() {
  const body = `<h1>About Claim Structure Lab</h1>
<p class="lead"><strong>The question:</strong> How can I tell a real cover-up from a conspiracy theory?</p>

<h2>Why it's hard to answer today</h2>
<p>Fact-checks usually rule on whether one specific claim is true or false. That helps for a single headline, but it doesn't show you the underlying structure of an argument—and people rightly point out that real conspiracies (such as Watergate, Tuskegee, MKUltra, COINTELPRO, and coordinated tobacco disinformation) really happened.</p>

<h2>How Claim Structure Lab goes about it</h2>
<p>Instead of issuing true/false verdicts or a "conspiracy score," this free static site breaks claims down by structure: whether anything could disprove them, how many people would have to keep the secret, how unproven steps stack up, and how each of the seven CONSPIR traits from <a href="https://skepticalscience.com/docs/ConspiracyTheoryHandbook.pdf" rel="noopener"><em>The Conspiracy Theory Handbook</em></a> (Stephan Lewandowsky &amp; John Cook, 2020) appears in published accounts. Real historical conspiracies sit side by side with unproven and untestable theories so you can compare them yourself.</p>
<p>Every marked trait requires a quote or published source. Each trait is shown on its own—never summed into a total score—because a true claim can be argued badly and a false claim can be argued well.</p>

<h2>What we know so far, and what we don't know yet</h2>
<p>We have an open schema, an automated validator, ${claims.length} initial AI-drafted claim entries grounded in primary government, court, and peer-reviewed sources, a coding rubric, and an inter-rater agreement tool (<code>tools/check-agreement.mjs</code>). <strong>What we don't know yet:</strong> whether independent human raters using this rubric will mark the same claims the same way, or whether argument structure alone reliably distinguishes real cover-ups from untestable theories. Until human reviewers check every entry and complete blind inter-rater coding, all initial entries remain clearly labeled <code>ai-drafted</code>.</p>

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
        "Why Claim Structure Lab exists, why it never computes a total score or true/false verdict, what hasn't been human-reviewed yet, and its $0 privacy-first architecture.",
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

> See how a claim is argued, without being told whether it's true. Compares documented historical conspiracies beside unproven and untestable theories across falsifiability, conspiracy size, unproven steps, and each of the seven CONSPIR traits from The Conspiracy Theory Handbook (Lewandowsky & Cook, 2020), with no total score and no true/false verdict.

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

- Every trait is shown on its own; there is never a total score or true/false verdict.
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

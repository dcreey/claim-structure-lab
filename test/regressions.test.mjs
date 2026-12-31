import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import "../site/vendor/ai-copy.js";
import { buildAnalyzePrompt, summarizeSteps } from "../site/prompt-builder.js";
import { TRAIT_LABELS, cohensKappa } from "../tools/check-agreement.mjs";
import { validateClaim } from "../tools/validate-claims.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const readClaim = (id) => JSON.parse(fs.readFileSync(path.join(ROOT, `data/claims/${id}.json`), "utf8"));

test("summarizeSteps distinguishes empty, disputed-only, and documented+disputed chains accurately", () => {
  assert.equal(summarizeSteps([]).label, "No steps listed");
  assert.equal(summarizeSteps([{ status: "disputed" }, { status: "disputed" }]).label, "Key steps disputed");
  assert.equal(
    summarizeSteps([{ status: "documented" }, { status: "disputed" }]).label,
    "Mix of documented & disputed steps"
  );
  assert.equal(
    summarizeSteps([{ status: "documented" }, { status: "unproven" }]).label,
    "Mix of documented & unproven steps"
  );
  const tuskegee = readClaim("tuskegee-syphilis-study");
  assert.equal(summarizeSteps(tuskegee.structure.unproven_steps.steps).label, "Mix of documented & disputed steps");
});

test("cohensKappa rejects unknown labels and handles empty pairs", () => {
  assert.equal(cohensKappa([], TRAIT_LABELS).kappa, null);
  assert.throws(() => cohensKappa([["marked", "bogus"]], TRAIT_LABELS), /Unknown label "bogus"/);
  assert.throws(() => cohensKappa([["bogus", "marked"]], TRAIT_LABELS), /Unknown label "bogus"/);
});

test("validateClaim enforces exact cited-source tracking and nested additionalProperties", () => {
  const sample = readClaim("watergate-cover-up");
  // A source whose id matches an enum string ("court-case") is still uncited if absent from all source_ids arrays.
  const uncitedEnumId = structuredClone(sample);
  uncitedEnumId.sources.push({ ...sample.sources[0], id: "court-case" });
  assert.ok(
    validateClaim(uncitedEnumId, "watergate-cover-up.json").some((e) => e.includes('"court-case" is listed but never cited'))
  );

  const extraNested = structuredClone(readClaim("apollo-moon-landing-hoax"));
  extraNested.refuted_by.extra = "nope";
  extraNested.evidence.extra = "nope";
  extraNested.evidence.items[0].extra = "nope";
  extraNested.structure.falsifiability = [];
  const errs = validateClaim(extraNested, "apollo-moon-landing-hoax.json");
  assert.ok(errs.some((e) => e.includes("refuted_by: unknown key")));
  assert.ok(errs.some((e) => e.includes("evidence: unknown key")));
  assert.ok(errs.some((e) => e.includes("evidence.items[0]: unknown key")));
  assert.ok(errs.some((e) => e.includes("structure.falsifiability: expected object")));
});

test("build-site handles a single-category fixture directory without crashing", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "csl-single-cat-"));
  try {
    const claimsDir = path.join(dir, "claims");
    const outDir = path.join(dir, "out");
    fs.mkdirSync(claimsDir);
    fs.copyFileSync(path.join(ROOT, "data/claims/watergate-cover-up.json"), path.join(claimsDir, "watergate-cover-up.json"));
    execFileSync("node", [path.join(ROOT, "tools/build-site.mjs"), outDir, claimsDir], { cwd: ROOT, stdio: "pipe" });
    assert.ok(fs.existsSync(path.join(outDir, "claims/watergate-cover-up/index.html")));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("LabAiCopy box without `get` keeps personal copyFirst intact across copy clicks and details toggles", () => {
  // Minimal DOM stub matching the subset used by LabAiCopy.box().
  const makeEl = (tag) => {
    const listeners = new Map();
    const node = {
      tagName: tag.toUpperCase(),
      className: "",
      textContent: "",
      href: "",
      open: false,
      style: {},
      dataset: {},
      children: [],
      attributes: {},
      setAttribute(k, v) {
        this.attributes[k] = v;
      },
      append(...items) {
        this.children.push(...items);
      },
      addEventListener(type, fn) {
        listeners.set(type, [...(listeners.get(type) || []), fn]);
      },
      dispatch(type) {
        for (const fn of listeners.get(type) || []) fn();
      },
    };
    return node;
  };

  const prevDoc = globalThis.document;
  const prevNav = globalThis.navigator;
  try {
    globalThis.document = { createElement: makeEl, body: makeEl("body") };
    Object.defineProperty(globalThis, "navigator", {
      value: { clipboard: { writeText: () => Promise.resolve() } },
      configurable: true,
    });

    const secret = "PRIVATE_CLAIM_NEVER_IN_URL_777";
    const prompt = buildAnalyzePrompt({ claimText: secret });
    const box = globalThis.LabAiCopy.box({
      site: "Claim Structure Lab",
      url: "https://claims.usefulailab.org/analyze/",
      short: "Copied prompt follows.",
    });
    box.update(prompt, true);

    const row = box.children[0];
    const det = box.children[2];
    const btn = row.children[0];
    const anchors = row.children.slice(1, 5);

    // Trigger both Copy click and <details> toggle, which previously clobbered personal=true when `get` was set.
    btn.dispatch("click");
    det.open = true;
    det.dispatch("toggle");

    for (const a of anchors) {
      assert.equal(a.dataset.copyFirst, "1");
      assert.ok(!a.href.includes(secret), `link leaked secret: ${a.href}`);
      assert.ok(!a.href.includes(encodeURIComponent(secret)), `link leaked encoded secret: ${a.href}`);
    }
  } finally {
    globalThis.document = prevDoc;
    if (prevNav === undefined) delete globalThis.navigator;
    else Object.defineProperty(globalThis, "navigator", { value: prevNav, configurable: true });
  }

  // Ensure analyze.js and app.js never pass `get:` to LabAiCopy.box().
  for (const rel of ["site/analyze.js", "site/app.js"]) {
    const src = fs.readFileSync(path.join(ROOT, rel), "utf8");
    assert.doesNotMatch(src, /\bget\s*:/, `${rel} must not pass get: to LabAiCopy.box`);
  }
});

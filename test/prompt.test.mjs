import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import "../site/vendor/ai-copy.js";
import {
  TRAITS,
  buildAnalyzePrompt,
  buildBrowseView,
  buildClaimView,
  buildCompareView,
} from "../site/prompt-builder.js";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const LabAiCopy = globalThis.LabAiCopy;

const watergate = JSON.parse(fs.readFileSync(path.join(ROOT, "data/claims/watergate-cover-up.json"), "utf8"));
const apollo = JSON.parse(fs.readFileSync(path.join(ROOT, "data/claims/apollo-moon-landing-hoax.json"), "utf8"));

test("buildClaimView builds a capped, sourced LabAiCopy text with all 7 traits individually and no score/verdict", () => {
  const view = buildClaimView(watergate);
  const text = LabAiCopy.build(view);
  assert.ok(text.length > 500 && text.length <= LabAiCopy.MAX_TEXT);
  assert.match(text, /Watergate Break-In and White House Cover-Up/);
  assert.match(text, /AI-drafted \(not yet human-checked\)/);
  assert.match(text, /no total score/i);
  for (const t of TRAITS) assert.match(text, new RegExp(t.name));
  for (const s of watergate.sources) assert.ok(text.includes(s.url), `missing source url ${s.url}`);
  assert.doesNotMatch(text, /\b\d+\s*\/\s*7\b/);
});

test("buildCompareView compares two claims side by side without any total score or truth verdict", () => {
  const view = buildCompareView(watergate, apollo);
  const text = LabAiCopy.build(view);
  assert.match(text, /Watergate Break-In and White House Cover-Up/);
  assert.match(text, /Apollo Moon Landings Were Staged on Earth/);
  assert.match(text, /Falsifiability/);
  assert.match(text, /Conspiracy size/);
  assert.match(text, /without calculating a total score or ruling either true or false/i);
  assert.doesNotMatch(text, /\b\d+\s*\/\s*7\b/);
});

test("buildBrowseView reflects active filters cleanly", () => {
  const view = buildBrowseView([watergate, apollo], { category: "proven_conspiracy", q: "tapes" });
  const text = LabAiCopy.build(view);
  assert.match(text, /filtered by/);
  assert.match(text, /Watergate/);
  assert.match(text, /Apollo/);
});

test("buildAnalyzePrompt includes all 7 CONSPIR traits, enforces no total score/verdict, and stays out of Ask URLs when personal", () => {
  const secretClaim = "UNIQUE_USER_PASTED_CLAIM_4242";
  const prompt = buildAnalyzePrompt({
    claimText: secretClaim,
    contextText: "Heard from a neighbor on Tuesday",
    includeUnprovenSteps: true,
    includeComparison: true,
  });

  assert.ok(prompt.includes(secretClaim));
  assert.ok(prompt.includes("Heard from a neighbor on Tuesday"));
  assert.match(prompt, /NEVER add them into a total score/i);
  assert.match(prompt, /NOT whether it is true or false/i);
  for (const t of TRAITS) assert.ok(prompt.includes(t.name), `missing trait ${t.name}`);

  // When passed with personal: true (as site/analyze.js does whenever text is entered),
  // LabAiCopy.links MUST use copyFirst=true and NEVER put the pasted text in any link href!
  const links = LabAiCopy.links(prompt, { personal: true, site: "Claim Structure Lab" });
  assert.equal(links.length, 4);
  for (const link of links) {
    assert.equal(link.copyFirst, true, `${link.name} must copyFirst when user entered a claim`);
    assert.ok(!link.href.includes(secretClaim), `${link.name} href leaked pasted claim text`);
    assert.ok(!link.href.includes(encodeURIComponent(secretClaim)), `${link.name} href leaked encoded claim text`);
  }

  // Toggle options off
  const shorter = buildAnalyzePrompt({ claimText: "", includeUnprovenSteps: false, includeComparison: false });
  assert.ok(shorter.includes("[Paste the claim you want to examine here]"));
  assert.doesNotMatch(shorter, /Unproven steps stacked:/);
  assert.doesNotMatch(shorter, /Structural comparison:/);
});

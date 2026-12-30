import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { TRAIT_KEYS, validateClaim, validateDirectory } from "../tools/validate-claims.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

test("claim.schema.json is valid JSON Schema 2020-12 requiring all 7 CONSPIR traits and disallowing extra keys", () => {
  const schema = JSON.parse(fs.readFileSync(path.join(ROOT, "data/schema/claim.schema.json"), "utf8"));
  assert.equal(schema.$schema, "https://json-schema.org/draft/2020-12/schema");
  assert.equal(schema.additionalProperties, false);
  assert.deepEqual(schema.properties.traits.required, TRAIT_KEYS);
  assert.equal(schema.properties.traits.additionalProperties, false);
  assert.deepEqual(schema.properties.review_status.enum, ["ai-drafted", "human-checked", "inter-rater-tested"]);
});

test("all curated claims in data/claims/ pass validation and cover both comparison groups", () => {
  const { count, items, failures } = validateDirectory();
  assert.deepEqual(failures, []);
  assert.ok(count >= 8, `expected at least 8 claims, got ${count}`);

  const proven = items.filter(({ doc }) => doc.category === "proven_conspiracy");
  const refuted = items.filter(({ doc }) => doc.category === "refuted_by_evidence");
  assert.ok(proven.length >= 4, `expected at least 4 proven conspiracies, got ${proven.length}`);
  assert.ok(refuted.length >= 4, `expected at least 4 refuted theories, got ${refuted.length}`);

  for (const { file, doc } of items) {
    assert.equal(doc.review_status, "ai-drafted", `${file}: initial unreviewed entries must honestly stay ai-drafted`);
    for (const key of TRAIT_KEYS) {
      const tr = doc.traits[key];
      if (tr.status === "marked") {
        assert.ok(tr.evidence && tr.evidence.length >= 15, `${file} ${key}: marked trait needs grounded evidence`);
        assert.ok(Array.isArray(tr.source_ids) && tr.source_ids.length >= 1, `${file} ${key}: marked trait needs source_ids`);
      }
    }
  }
});

test("validator rejects a marked trait without source_ids or grounded evidence", () => {
  const sample = JSON.parse(fs.readFileSync(path.join(ROOT, "data/claims/apollo-moon-landing-hoax.json"), "utf8"));
  const broken = structuredClone(sample);
  broken.traits.immune_to_evidence.status = "marked";
  broken.traits.immune_to_evidence.source_ids = [];
  delete broken.traits.immune_to_evidence.evidence;
  const errs = validateClaim(broken, "apollo-moon-landing-hoax.json");
  assert.ok(errs.some((e) => e.includes("traits.immune_to_evidence") && e.includes("evidence")));
  assert.ok(errs.some((e) => e.includes("traits.immune_to_evidence") && e.includes("source_id")));
});

test("validator rejects forbidden total-score or true/false verdict keys", () => {
  const sample = JSON.parse(fs.readFileSync(path.join(ROOT, "data/claims/watergate-cover-up.json"), "utf8"));
  const withScore = { ...structuredClone(sample), total_score: 0, verdict: "true" };
  const errs = validateClaim(withScore, "watergate-cover-up.json");
  assert.ok(errs.some((e) => e.includes("total_score") && e.includes("forbidden")));
  assert.ok(errs.some((e) => e.includes("verdict") && e.includes("forbidden")));
});

test("validator rejects dangling source_ids and mismatched filenames", () => {
  const sample = JSON.parse(fs.readFileSync(path.join(ROOT, "data/claims/watergate-cover-up.json"), "utf8"));
  const badRef = structuredClone(sample);
  badRef.structure.falsifiability.source_ids = ["nonexistent-source"];
  const errs = validateClaim(badRef, "wrong-name.json");
  assert.ok(errs.some((e) => e.includes("does not match filename")));
  assert.ok(errs.some((e) => e.includes('unknown source_id "nonexistent-source"')));
});

test("validator rejects a bare-homepage source and a source nothing cites", () => {
  const sample = JSON.parse(fs.readFileSync(path.join(ROOT, "data/claims/cia-mkultra.json"), "utf8"));
  sample.sources[0].url = "https://www.govinfo.gov/";
  sample.sources.push({ ...sample.sources[1], id: "never-cited" });
  const errs = validateClaim(sample, "cia-mkultra.json");
  assert.ok(errs.some((e) => e.includes("bare homepage")));
  assert.ok(errs.some((e) => e.includes('"never-cited" is listed but never cited')));
});

test("an unchecked entry says null, and a checked one names who checked it", () => {
  const sample = JSON.parse(fs.readFileSync(path.join(ROOT, "data/claims/cia-mkultra.json"), "utf8"));
  assert.deepEqual(validateClaim({ ...sample, last_checked: null, checked_by: null }, "cia-mkultra.json"), []);
  assert.ok(validateClaim({ ...sample, checked_by: null }, "cia-mkultra.json").some((e) => e.includes("checked_by")));
});

test("facts the December 2026 audit found wrong stay out of the data", () => {
  const all = Object.fromEntries(validateDirectory().items.map(({ doc }) => [doc.id, JSON.stringify(doc)]));
  const gone = {
    "5g-causes-covid-19": [/handbook/i, /censorship confirming/i, /maps comparing/i],
    "apollo-moon-landing-hoax": [/handbook/i, /foreign tracking/i],
    "flat-earth-nasa-coverup": [/mac\.v8i2\.2853/, /cloud-pattern/i, /handbook/i],
    "chemtrails-geoengineering": [/ballast/i, /handbook/i],
    "cia-mkultra": [/20,000/, /Canadian subjects/i],
    "watergate-cover-up": [/48 convictions/, /officials directed/i],
    "tuskegee-syphilis-study": [/handbook/i, /"order_of_magnitude":"hundreds"/],
    "climate-change-hoax": [/total secrecy/i],
  };
  for (const [id, patterns] of Object.entries(gone)) for (const re of patterns) assert.doesNotMatch(all[id], re, `${id}: ${re}`);
  // The 2016 secrecy study's own caveats travel with its numbers.
  assert.match(all["climate-change-hoax"], /29,083/);
  assert.match(all["climate-change-hoax"], /26\.77/);
  assert.match(all["climate-change-hoax"], /PRISM/);
  assert.match(all["tuskegee-syphilis-study"], /6,700/);
});

test("a claim the evidence refutes says so, with a source, and is never called unproven or untestable", () => {
  for (const { doc } of validateDirectory().items) {
    if (doc.category === "proven_conspiracy") continue;
    const steps = doc.structure.unproven_steps.steps;
    if (steps.some((s) => s.status === "refuted")) assert.equal(doc.category, "refuted_by_evidence", doc.id);
    assert.notEqual(doc.structure.falsifiability.level, "unfalsifiable", doc.id);
  }
  const flat = JSON.parse(fs.readFileSync(path.join(ROOT, "data/claims/flat-earth-nasa-coverup.json"), "utf8"));
  assert.equal(flat.category, "refuted_by_evidence");
  assert.ok(validateClaim({ ...flat, refuted_by: undefined }, "flat-earth-nasa-coverup.json").some((e) => e.includes("refuted_by")));
  assert.ok(validateClaim({ ...flat, refuted_by: { ...flat.refuted_by, source_ids: [] } }, "flat-earth-nasa-coverup.json").some((e) => e.includes("refuted_by")));
});

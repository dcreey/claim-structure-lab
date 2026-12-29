import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
  TRAIT_LABELS,
  cohensKappa,
  evaluateAgreement,
  fleissKappa,
  formatReport,
} from "../tools/check-agreement.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

test("cohensKappa handles perfect agreement, partial agreement, negative agreement, and zero-variance", () => {
  // Perfect agreement across mixed categories
  const perf = cohensKappa(
    [
      ["marked", "marked"],
      ["not_marked", "not_marked"],
      ["marked", "marked"],
      ["unclear", "unclear"],
    ],
    TRAIT_LABELS
  );
  assert.equal(perf.observed, 1);
  assert.equal(perf.kappa, 1);

  // Known partial agreement: 4 pairs: (M,M), (M,N), (N,N), (N,N)
  // po = 3/4 = 0.75; pA(M)=0.5, pA(N)=0.5; pB(M)=0.25, pB(N)=0.75; pe = 0.125 + 0.375 = 0.5
  // kappa = (0.75 - 0.5) / (1 - 0.5) = 0.5
  const part = cohensKappa(
    [
      ["marked", "marked"],
      ["marked", "not_marked"],
      ["not_marked", "not_marked"],
      ["not_marked", "not_marked"],
    ],
    TRAIT_LABELS
  );
  assert.equal(part.observed, 0.75);
  assert.equal(part.expected, 0.5);
  assert.equal(part.kappa, 0.5);

  // Systematic disagreement -> negative kappa
  const neg = cohensKappa(
    [
      ["marked", "not_marked"],
      ["not_marked", "marked"],
    ],
    TRAIT_LABELS
  );
  assert.equal(neg.observed, 0);
  assert.equal(neg.expected, 0.5);
  assert.equal(neg.kappa, -1);

  // Zero-variance single category -> kappa is null (never NaN)
  const zv = cohensKappa(
    [
      ["not_marked", "not_marked"],
      ["not_marked", "not_marked"],
    ],
    TRAIT_LABELS
  );
  assert.equal(zv.observed, 1);
  assert.equal(zv.kappa, null);
  assert.match(zv.note, /zero variance/i);
});

test("fleissKappa computes exact multi-rater pairwise agreement, unanimous rate, and Fleiss kappa", () => {
  // 3 raters, 4 items:
  // item 1: M, M, M -> Pi = 1
  // item 2: N, N, N -> Pi = 1
  // item 3: M, M, N -> Pi = (4 + 1 - 3) / 6 = 1/3
  // item 4: U, U, U -> Pi = 1
  // P_bar = (1 + 1 + 1/3 + 1) / 4 = 10/12 = 0.833333...
  // Totals across 12 ratings: M=5, N=4, U=3
  // Pe = (5/12)^2 + (4/12)^2 + (3/12)^2 = (25 + 16 + 9)/144 = 50/144 = 0.347222...
  // kappa = (10/12 - 50/144) / (1 - 50/144) = (70/144) / (94/144) = 70/94 = 0.74468... -> 0.7447
  const res = fleissKappa(
    [
      ["marked", "marked", "marked"],
      ["not_marked", "not_marked", "not_marked"],
      ["marked", "marked", "not_marked"],
      ["unclear", "unclear", "unclear"],
    ],
    TRAIT_LABELS
  );
  assert.equal(res.n, 4);
  assert.equal(res.raters, 3);
  assert.equal(res.percent_agreement, 0.8333);
  assert.equal(res.unanimous_agreement, 0.75);
  assert.equal(res.expected_agreement, 0.3472);
  assert.equal(res.fleiss_kappa, 0.7447);
});

test("evaluateAgreement and CLI work on synthetic 2-rater and 3-rater fixture files", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "csl-agreement-"));
  const makeTraits = (overrides = {}) => ({
    contradictory: "not_marked",
    overriding_suspicion: "not_marked",
    nefarious_intent: "not_marked",
    something_must_be_wrong: "not_marked",
    persecuted_victim: "not_marked",
    immune_to_evidence: "not_marked",
    reinterpreting_randomness: "not_marked",
    ...overrides,
  });

  const raterA = {
    rater_id: "alice",
    ratings: {
      "claim-1": { traits: makeTraits(), falsifiability: "falsifiable", conspiracy_size_order: "tens" },
      "claim-2": {
        traits: makeTraits({ overriding_suspicion: "marked", immune_to_evidence: "marked", persecuted_victim: "unclear" }),
        falsifiability: "unfalsifiable",
        conspiracy_size_order: "hundreds_of_thousands_plus",
      },
      "claim-3": {
        traits: makeTraits({ overriding_suspicion: "marked", immune_to_evidence: "marked", persecuted_victim: "marked" }),
        falsifiability: "partly_falsifiable",
        conspiracy_size_order: "thousands",
      },
    },
  };

  const raterB = {
    rater_id: "bob",
    ratings: {
      "claim-1": { traits: makeTraits(), falsifiability: "falsifiable", conspiracy_size_order: "tens" },
      "claim-2": {
        traits: makeTraits({ overriding_suspicion: "marked", immune_to_evidence: "marked", persecuted_victim: "marked" }),
        falsifiability: "unfalsifiable",
        conspiracy_size_order: "hundreds_of_thousands_plus",
      },
      "claim-3": {
        traits: makeTraits({ overriding_suspicion: "marked", immune_to_evidence: "unclear", persecuted_victim: "marked" }),
        falsifiability: "partly_falsifiable",
        conspiracy_size_order: "thousands",
      },
    },
  };

  const raterC = {
    rater_id: "carol",
    ratings: {
      "claim-1": { traits: makeTraits(), falsifiability: "falsifiable", conspiracy_size_order: "tens" },
      "claim-2": {
        traits: makeTraits({ overriding_suspicion: "marked", immune_to_evidence: "marked", persecuted_victim: "marked" }),
        falsifiability: "unfalsifiable",
        conspiracy_size_order: "hundreds_of_thousands_plus",
      },
      "claim-3": {
        traits: makeTraits({ overriding_suspicion: "marked", immune_to_evidence: "marked", persecuted_victim: "marked" }),
        falsifiability: "partly_falsifiable",
        conspiracy_size_order: "thousands",
      },
    },
  };

  const fA = path.join(dir, "alice.json");
  const fB = path.join(dir, "bob.json");
  const fC = path.join(dir, "carol.json");
  fs.writeFileSync(fA, JSON.stringify(raterA));
  fs.writeFileSync(fB, JSON.stringify(raterB));
  fs.writeFileSync(fC, JSON.stringify(raterC));

  // 2-rater evaluation includes Cohen's kappa and Fleiss' kappa
  const res2 = evaluateAgreement([raterA, raterB]);
  assert.equal(res2.rater_count, 2);
  assert.equal(res2.shared_claims.length, 3);
  assert.equal(res2.traits.overriding_suspicion.percent_agreement, 1);
  assert.equal(res2.traits.overriding_suspicion.cohens_kappa, 1);
  assert.equal(res2.traits.immune_to_evidence.disagreements.length, 1);
  assert.equal(res2.traits.immune_to_evidence.disagreements[0].claim_id, "claim-3");
  assert.equal(res2.structure.falsifiability.cohens_kappa, 1);

  const report = formatReport(res2);
  assert.match(report, /no combined score/i);
  assert.match(report, /Cohen's k=1\.000/);

  // 3-rater CLI invocation with --json
  const stdout = execFileSync("node", [path.join(ROOT, "tools/check-agreement.mjs"), "--json", fA, fB, fC], {
    encoding: "utf8",
  });
  const parsed = JSON.parse(stdout);
  assert.equal(parsed.rater_count, 3);
  assert.equal(parsed.traits.overriding_suspicion.fleiss_kappa, 1);
  assert.equal(parsed.traits.persecuted_victim.disagreements.length, 1);
  assert.equal(parsed.traits.contradictory.fleiss_kappa, null);
  assert.equal(parsed.traits.contradictory.percent_agreement, 1);

  fs.rmSync(dir, { recursive: true, force: true });
});

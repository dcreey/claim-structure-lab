#!/usr/bin/env node
// Inter-rater agreement calculator for Claim Structure Lab (zero runtime dependencies).
// Reads 2+ independent rater JSON files (see docs/INTER-RATER.md) and computes per-trait:
//   - Pairwise percent agreement & unanimous agreement
//   - Cohen's kappa (for exactly 2 raters)
//   - Fleiss' kappa (for 2 or more raters)
// Also checks optional structural categorical fields (falsifiability, conspiracy_size_order).
// Never collapses traits into a single "conspiracy score."
//
// Usage:
//   node tools/check-agreement.mjs rater-a.json rater-b.json [rater-c.json ...]
//   node tools/check-agreement.mjs --json rater-a.json rater-b.json
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { TRAIT_KEYS, TRAIT_META } from "./validate-claims.mjs";

export const TRAIT_LABELS = ["marked", "not_marked", "unclear"];
export const FALSIFIABILITY_LABELS = ["falsifiable", "partly_falsifiable", "unfalsifiable"];
export const SIZE_ORDER_LABELS = ["tens", "hundreds", "thousands", "tens_of_thousands", "hundreds_of_thousands_plus", "unknown"];

const round = (x) => (x == null || !Number.isFinite(x) ? null : Math.round(x * 10000) / 10000);

/**
 * Computes Cohen's kappa for 2 raters over aligned label pairs: [[a1, b1], [a2, b2], ...].
 */
export function cohensKappa(pairs, categories) {
  const n = pairs.length;
  if (n === 0) return { kappa: null, observed: null, expected: null, note: "no rated items" };
  let agree = 0;
  const countA = Object.fromEntries(categories.map((c) => [c, 0]));
  const countB = Object.fromEntries(categories.map((c) => [c, 0]));
  for (const [a, b] of pairs) {
    if (a === b) agree++;
    if (a in countA) countA[a]++;
    if (b in countB) countB[b]++;
  }
  const po = agree / n;
  let pe = 0;
  for (const c of categories) {
    pe += (countA[c] / n) * (countB[c] / n);
  }
  if (Math.abs(1 - pe) < 1e-12) {
    return {
      kappa: null,
      observed: round(po),
      expected: round(pe),
      note: "undefined (zero variance: expected chance agreement is 1.0)",
    };
  }
  return {
    kappa: round((po - pe) / (1 - pe)),
    observed: round(po),
    expected: round(pe),
    note: null,
  };
}

/**
 * Computes Fleiss' kappa for k >= 2 raters over a matrix rows[itemIndex] = [label_r1, label_r2, ..., label_rk].
 * Also returns mean pairwise percent agreement and unanimous agreement rate.
 */
export function fleissKappa(rows, categories) {
  const N = rows.length;
  if (N === 0) {
    return {
      n: 0,
      raters: 0,
      percent_agreement: null,
      unanimous_agreement: null,
      fleiss_kappa: null,
      expected_agreement: null,
      note: "no rated items",
    };
  }
  const k = rows[0].length;
  if (k < 2) throw new Error("At least 2 raters are required");

  const catTotals = Object.fromEntries(categories.map((c) => [c, 0]));
  let sumPi = 0;
  let unanimous = 0;

  for (const row of rows) {
    if (row.length !== k) throw new Error("Every item must be rated by the same number of raters");
    const counts = Object.fromEntries(categories.map((c) => [c, 0]));
    for (const label of row) {
      if (!(label in counts)) throw new Error(`Unknown label "${label}" (expected one of: ${categories.join(", ")})`);
      counts[label]++;
      catTotals[label]++;
    }
    let sumSq = 0;
    let maxCount = 0;
    for (const c of categories) {
      const n_ij = counts[c];
      sumSq += n_ij * n_ij;
      if (n_ij > maxCount) maxCount = n_ij;
    }
    const pi = (sumSq - k) / (k * (k - 1));
    sumPi += pi;
    if (maxCount === k) unanimous++;
  }

  const pBar = sumPi / N;
  const totalRatings = N * k;
  let pe = 0;
  for (const c of categories) {
    const pj = catTotals[c] / totalRatings;
    pe += pj * pj;
  }

  let kappa = null;
  let note = null;
  if (Math.abs(1 - pe) < 1e-12) {
    note = "undefined (zero variance: all raters chose the same single category)";
  } else {
    kappa = round((pBar - pe) / (1 - pe));
  }

  return {
    n: N,
    raters: k,
    percent_agreement: round(pBar),
    unanimous_agreement: round(unanimous / N),
    fleiss_kappa: kappa,
    expected_agreement: round(pe),
    note,
  };
}

/**
 * Evaluates inter-rater agreement across parsed rater documents.
 * Each rater doc: { rater_id, ratings: { [claimId]: { traits: { [trait]: status }, falsifiability?, conspiracy_size_order? } } }
 */
export function evaluateAgreement(raterDocs) {
  if (!Array.isArray(raterDocs) || raterDocs.length < 2) {
    throw new Error("Provide at least 2 rater files to compute agreement.");
  }
  const raterIds = raterDocs.map((d, i) => d.rater_id || `rater-${i + 1}`);

  // Find claims rated by all raters
  const claimSets = raterDocs.map((d) => new Set(Object.keys(d.ratings || {})));
  const sharedClaims = [...claimSets[0]].filter((id) => claimSets.every((s) => s.has(id))).sort();
  if (sharedClaims.length === 0) {
    throw new Error("No shared claim IDs found across all rater files.");
  }

  const traits = {};
  for (const key of TRAIT_KEYS) {
    const rows = [];
    const disagreements = [];
    for (const claimId of sharedClaims) {
      const row = raterDocs.map((d) => d.ratings[claimId]?.traits?.[key]);
      if (row.some((v) => v == null)) continue;
      rows.push(row);
      if (new Set(row).size > 1) {
        disagreements.push({
          claim_id: claimId,
          labels: Object.fromEntries(raterIds.map((rid, idx) => [rid, row[idx]])),
        });
      }
    }
    const fl = fleissKappa(rows, TRAIT_LABELS);
    const ck = raterDocs.length === 2 ? cohensKappa(rows, TRAIT_LABELS) : null;
    traits[key] = {
      name: TRAIT_META[key].name,
      n: fl.n,
      percent_agreement: fl.percent_agreement,
      unanimous_agreement: fl.unanimous_agreement,
      cohens_kappa: ck ? ck.kappa : null,
      fleiss_kappa: fl.fleiss_kappa,
      note: fl.note || (ck && ck.note) || null,
      disagreements,
    };
  }

  // Optional structural fields if all raters supplied them on at least one shared claim
  const structure = {};
  for (const [field, labels] of [
    ["falsifiability", FALSIFIABILITY_LABELS],
    ["conspiracy_size_order", SIZE_ORDER_LABELS],
  ]) {
    const rows = [];
    const disagreements = [];
    for (const claimId of sharedClaims) {
      const row = raterDocs.map((d) => d.ratings[claimId]?.[field]);
      if (row.some((v) => v == null)) continue;
      rows.push(row);
      if (new Set(row).size > 1) {
        disagreements.push({
          claim_id: claimId,
          labels: Object.fromEntries(raterIds.map((rid, idx) => [rid, row[idx]])),
        });
      }
    }
    if (rows.length > 0) {
      const fl = fleissKappa(rows, labels);
      const ck = raterDocs.length === 2 ? cohensKappa(rows, labels) : null;
      structure[field] = {
        n: fl.n,
        percent_agreement: fl.percent_agreement,
        unanimous_agreement: fl.unanimous_agreement,
        cohens_kappa: ck ? ck.kappa : null,
        fleiss_kappa: fl.fleiss_kappa,
        note: fl.note || (ck && ck.note) || null,
        disagreements,
      };
    }
  }

  return {
    rater_ids: raterIds,
    rater_count: raterDocs.length,
    shared_claims: sharedClaims,
    traits,
    structure,
  };
}

export function formatReport(res) {
  const pct = (v) => (v == null ? "n/a" : `${(v * 100).toFixed(1)}%`);
  const kap = (v) => (v == null ? "n/a" : v.toFixed(3));
  const lines = [
    `Inter-rater agreement (${res.rater_count} raters: ${res.rater_ids.join(", ")})`,
    `Shared claims (${res.shared_claims.length}): ${res.shared_claims.join(", ")}`,
    "",
    "CONSPIR traits (each reported individually; no combined score):",
  ];
  for (const key of TRAIT_KEYS) {
    const t = res.traits[key];
    const kPart =
      res.rater_count === 2
        ? `Cohen's k=${kap(t.cohens_kappa)} | Fleiss' k=${kap(t.fleiss_kappa)}`
        : `Fleiss' k=${kap(t.fleiss_kappa)}`;
    lines.push(
      `  ${TRAIT_META[key].letter}  ${t.name.padEnd(26)} n=${String(t.n).padStart(2)} | agree=${pct(t.percent_agreement).padStart(6)} | unanimous=${pct(t.unanimous_agreement).padStart(6)} | ${kPart}${t.note ? ` [${t.note}]` : ""}`
    );
  }
  const structKeys = Object.keys(res.structure);
  if (structKeys.length) {
    lines.push("", "Structural fields:");
    for (const key of structKeys) {
      const s = res.structure[key];
      const kPart =
        res.rater_count === 2
          ? `Cohen's k=${kap(s.cohens_kappa)} | Fleiss' k=${kap(s.fleiss_kappa)}`
          : `Fleiss' k=${kap(s.fleiss_kappa)}`;
      lines.push(
        `     ${key.padEnd(26)} n=${String(s.n).padStart(2)} | agree=${pct(s.percent_agreement).padStart(6)} | unanimous=${pct(s.unanimous_agreement).padStart(6)} | ${kPart}${s.note ? ` [${s.note}]` : ""}`
      );
    }
  }
  return lines.join("\n");
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const asJson = args.includes("--json");
  const files = args.filter((a) => a !== "--json");
  if (files.length < 2) {
    console.error("Usage: node tools/check-agreement.mjs [--json] <rater1.json> <rater2.json> [rater3.json ...]");
    process.exit(2);
  }
  const docs = files.map((f) => JSON.parse(fs.readFileSync(path.resolve(f), "utf8")));
  const result = evaluateAgreement(docs);
  console.log(asJson ? JSON.stringify(result, null, 2) : formatReport(result));
}

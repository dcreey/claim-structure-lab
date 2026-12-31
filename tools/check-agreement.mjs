#!/usr/bin/env node
// Inter-rater agreement calculator (per-trait percent agreement, Cohen's kappa, Fleiss' kappa; never a combined score).
// Usage: node tools/check-agreement.mjs [--json] rater-a.json rater-b.json [rater-c.json ...]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  FALSIFIABILITY_UI,
  SIZE_ORDER_LABELS as SIZE_ORDER_MAP,
  TRAITS,
  TRAIT_STATUS_LABELS,
} from "../site/prompt-builder.js";

export const TRAIT_LABELS = Object.keys(TRAIT_STATUS_LABELS);
export const FALSIFIABILITY_LABELS = Object.keys(FALSIFIABILITY_UI);
export const SIZE_ORDER_LABELS = Object.keys(SIZE_ORDER_MAP);

const round = (x) => (x == null || !Number.isFinite(x) ? null : Math.round(x * 10000) / 10000);

export function cohensKappa(pairs, categories) {
  const n = pairs.length;
  if (n === 0) return { kappa: null, observed: null, expected: null, note: "no rated items" };
  let agree = 0;
  const countA = Object.fromEntries(categories.map((c) => [c, 0]));
  const countB = Object.fromEntries(categories.map((c) => [c, 0]));
  for (const [a, b] of pairs) {
    if (!(a in countA)) throw new Error(`Unknown label "${a}" (expected one of: ${categories.join(", ")})`);
    if (!(b in countB)) throw new Error(`Unknown label "${b}" (expected one of: ${categories.join(", ")})`);
    if (a === b) agree++;
    countA[a]++;
    countB[b]++;
  }
  const po = agree / n;
  const pe = categories.reduce((sum, c) => sum + (countA[c] / n) * (countB[c] / n), 0);
  if (Math.abs(1 - pe) < 1e-12) {
    return {
      kappa: null,
      observed: round(po),
      expected: round(pe),
      note: "undefined (zero variance: expected chance agreement is 1.0)",
    };
  }
  return { kappa: round((po - pe) / (1 - pe)), observed: round(po), expected: round(pe), note: null };
}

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
      const nIj = counts[c];
      sumSq += nIj * nIj;
      if (nIj > maxCount) maxCount = nIj;
    }
    sumPi += (sumSq - k) / (k * (k - 1));
    if (maxCount === k) unanimous++;
  }

  const pBar = sumPi / N;
  const totalRatings = N * k;
  const pe = categories.reduce((sum, c) => sum + (catTotals[c] / totalRatings) ** 2, 0);
  const zeroVariance = Math.abs(1 - pe) < 1e-12;

  return {
    n: N,
    raters: k,
    percent_agreement: round(pBar),
    unanimous_agreement: round(unanimous / N),
    fleiss_kappa: zeroVariance ? null : round((pBar - pe) / (1 - pe)),
    expected_agreement: round(pe),
    note: zeroVariance ? "undefined (zero variance: all raters chose the same single category)" : null,
  };
}

function summarizeField(sharedClaims, raterDocs, raterIds, getter, labels) {
  const rows = [];
  const disagreements = [];
  for (const claimId of sharedClaims) {
    const row = raterDocs.map((d) => getter(d.ratings[claimId]));
    if (row.some((v) => v == null)) continue;
    rows.push(row);
    if (new Set(row).size > 1) {
      disagreements.push({
        claim_id: claimId,
        labels: Object.fromEntries(raterIds.map((rid, idx) => [rid, row[idx]])),
      });
    }
  }
  const fl = fleissKappa(rows, labels);
  const ck = raterDocs.length === 2 ? cohensKappa(rows, labels) : null;
  return {
    n: fl.n,
    percent_agreement: fl.percent_agreement,
    unanimous_agreement: fl.unanimous_agreement,
    cohens_kappa: ck ? ck.kappa : null,
    fleiss_kappa: fl.fleiss_kappa,
    note: fl.note || ck?.note || null,
    disagreements,
  };
}

export function evaluateAgreement(raterDocs) {
  if (!Array.isArray(raterDocs) || raterDocs.length < 2) {
    throw new Error("Provide at least 2 rater files to compute agreement.");
  }
  const raterIds = raterDocs.map((d, i) => d.rater_id || `rater-${i + 1}`);
  const claimSets = raterDocs.map((d) => new Set(Object.keys(d.ratings || {})));
  const sharedClaims = [...claimSets[0]].filter((id) => claimSets.every((s) => s.has(id))).sort();
  if (sharedClaims.length === 0) {
    throw new Error("No shared claim IDs found across all rater files.");
  }

  const traits = {};
  for (const t of TRAITS) {
    traits[t.key] = {
      name: t.name,
      ...summarizeField(sharedClaims, raterDocs, raterIds, (r) => r?.traits?.[t.key], TRAIT_LABELS),
    };
  }

  const structure = {};
  for (const [field, labels] of [
    ["falsifiability", FALSIFIABILITY_LABELS],
    ["conspiracy_size_order", SIZE_ORDER_LABELS],
  ]) {
    const stats = summarizeField(sharedClaims, raterDocs, raterIds, (r) => r?.[field], labels);
    if (stats.n > 0) structure[field] = stats;
  }

  return { rater_ids: raterIds, rater_count: raterDocs.length, shared_claims: sharedClaims, traits, structure };
}

export function formatReport(res) {
  const pct = (v) => (v == null ? "n/a" : `${(v * 100).toFixed(1)}%`);
  const kap = (v) => (v == null ? "n/a" : v.toFixed(3));
  const row = (prefix, label, stats) => {
    const kPart =
      res.rater_count === 2
        ? `Cohen's k=${kap(stats.cohens_kappa)} | Fleiss' k=${kap(stats.fleiss_kappa)}`
        : `Fleiss' k=${kap(stats.fleiss_kappa)}`;
    return `  ${prefix}  ${label.padEnd(26)} n=${String(stats.n).padStart(2)} | agree=${pct(stats.percent_agreement).padStart(6)} | unanimous=${pct(stats.unanimous_agreement).padStart(6)} | ${kPart}${stats.note ? ` [${stats.note}]` : ""}`;
  };

  const lines = [
    `Inter-rater agreement (${res.rater_count} raters: ${res.rater_ids.join(", ")})`,
    `Shared claims (${res.shared_claims.length}): ${res.shared_claims.join(", ")}`,
    "",
    "CONSPIR traits (each reported individually; no combined score):",
    ...TRAITS.map((t) => row(t.letter, res.traits[t.key].name, res.traits[t.key])),
  ];
  const structKeys = Object.keys(res.structure);
  if (structKeys.length) {
    lines.push("", "Structural fields:", ...structKeys.map((k) => row(" ", k, res.structure[k])));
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

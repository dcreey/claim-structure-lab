#!/usr/bin/env node
// Validates every claim JSON file in data/claims/ against Claim Structure Lab's schema and core rules:
//   - Matches data/schema/claim.schema.json structure, enums, and required fields
//   - Filename matches doc.id (<id>.json)
//   - All 7 CONSPIR traits are present with valid statuses
//   - Every "marked" trait MUST include grounded evidence AND at least one valid source_id
//   - Every source_id referenced anywhere resolves to an entry in doc.sources
//   - No total-score or true/false-verdict fields exist anywhere in the record
// Usage: node tools/validate-claims.mjs [data/claims]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const DEFAULT_DIR = path.join(ROOT, "data/claims");

export const TRAIT_KEYS = [
  "contradictory",
  "overriding_suspicion",
  "nefarious_intent",
  "something_must_be_wrong",
  "persecuted_victim",
  "immune_to_evidence",
  "reinterpreting_randomness",
];

export const TRAIT_META = {
  contradictory: {
    letter: "C",
    name: "Contradictory",
    short: "Holds mutually incompatible ideas about the plot at the same time.",
  },
  overriding_suspicion: {
    letter: "O",
    name: "Overriding suspicion",
    short: "Blanket dismissal of official or independent accounts purely because they come from institutions.",
  },
  nefarious_intent: {
    letter: "N",
    name: "Nefarious intent",
    short: "Assumes purely malevolent motives rather than incompetence, error, or narrow self-interest.",
  },
  something_must_be_wrong: {
    letter: "S",
    name: "Something must be wrong",
    short: "Keeps the overarching conclusion even when specific sub-claims are disproved or abandoned.",
  },
  persecuted_victim: {
    letter: "P",
    name: "Persecuted victim",
    short: "Casts proponents as heroic truth-tellers persecuted by sinister forces, treating pushback as proof.",
  },
  immune_to_evidence: {
    letter: "I",
    name: "Immune to evidence",
    short: "Re-interprets counter-evidence or lack of evidence as further proof of a cover-up.",
  },
  reinterpreting_randomness: {
    letter: "R",
    name: "Re-interpreting randomness",
    short: "Treats coincidences, ordinary physical artifacts, or noise as deliberate sinister patterns.",
  },
};

const CATEGORIES = new Set(["proven_conspiracy", "refuted_by_evidence", "unproven_or_untestable"]);
const REVIEW_STATUSES = new Set(["ai-drafted", "human-checked", "inter-rater-tested"]);
const EVIDENCE_KINDS = new Set(["document", "court-case", "investigation", "whistleblower", "arrest", "official-admission", "measurement", "records", "expert-finding"]);
const FALSIFIABILITY_LEVELS = new Set(["falsifiable", "partly_falsifiable", "unfalsifiable"]);
const SIZE_ORDERS = new Set(["tens", "hundreds", "thousands", "tens_of_thousands", "hundreds_of_thousands_plus", "unknown"]);
const STEP_STATUSES = new Set(["documented", "disputed", "unproven", "refuted"]);
const TRAIT_STATUSES = new Set(["marked", "not_marked", "unclear"]);
const SOURCE_TYPES = new Set([
  "government-report",
  "court-record",
  "archive",
  "peer-reviewed",
  "handbook",
  "scientific-agency",
  "preprint",
  "university",
  "museum",
  "fact-check",
]);
const TOP_KEYS = new Set([
  "id",
  "title",
  "timeframe",
  "category",
  "core_claim",
  "summary",
  "comparison_note",
  "review_status",
  "review_notes",
  "last_checked",
  "checked_by",
  "evidence",
  "structure",
  "traits",
  "sources",
]);
const FORBIDDEN_VERDICT_KEYS = new Set([
  "score",
  "total_score",
  "conspir_score",
  "trait_count",
  "marked_count",
  "verdict",
  "is_true",
  "truth_rating",
  "rating",
]);
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const HTTPS_RE = /^https:\/\/[^\s]+$/;

function checkStr(val, min, max, field, errs) {
  if (typeof val !== "string") {
    errs.push(`${field}: expected string`);
    return;
  }
  const len = val.trim().length;
  if (len < min) errs.push(`${field}: too short (min ${min} chars)`);
  if (len > max) errs.push(`${field}: too long (max ${max} chars)`);
}

function checkNoForbiddenKeys(obj, prefix, errs) {
  if (!obj || typeof obj !== "object") return;
  if (Array.isArray(obj)) {
    obj.forEach((item, idx) => checkNoForbiddenKeys(item, `${prefix}[${idx}]`, errs));
    return;
  }
  for (const [k, v] of Object.entries(obj)) {
    const loc = prefix ? `${prefix}.${k}` : k;
    if (FORBIDDEN_VERDICT_KEYS.has(k.toLowerCase())) {
      errs.push(`${loc}: forbidden score/verdict key (never store a total score or true/false verdict)`);
    }
    checkNoForbiddenKeys(v, loc, errs);
  }
}

export function validateClaim(doc, filename = null) {
  const errs = [];
  if (!doc || typeof doc !== "object" || Array.isArray(doc)) {
    return ["root: expected JSON object"];
  }

  checkNoForbiddenKeys(doc, "", errs);

  for (const k of Object.keys(doc)) {
    if (!TOP_KEYS.has(k) && k !== "refuted_by") errs.push(`unknown top-level key "${k}"`);
  }
  for (const k of TOP_KEYS) {
    if (!(k in doc)) errs.push(`missing required key "${k}"`);
  }

  if (typeof doc.id !== "string" || !SLUG_RE.test(doc.id)) {
    errs.push(`id: must be kebab-case matching ${SLUG_RE}`);
  } else if (filename && path.basename(filename, ".json") !== doc.id) {
    errs.push(`id "${doc.id}" does not match filename "${path.basename(filename)}"`);
  }

  checkStr(doc.title, 3, 140, "title", errs);
  checkStr(doc.timeframe, 4, 60, "timeframe", errs);
  if (!CATEGORIES.has(doc.category)) errs.push(`category: invalid value "${doc.category}"`);
  checkStr(doc.core_claim, 20, 500, "core_claim", errs);
  checkStr(doc.summary, 40, 1200, "summary", errs);
  checkStr(doc.comparison_note, 30, 800, "comparison_note", errs);
  if (!REVIEW_STATUSES.has(doc.review_status)) errs.push(`review_status: invalid value "${doc.review_status}"`);
  checkStr(doc.review_notes, 15, 600, "review_notes", errs);
  if (doc.last_checked === null) {
    if (doc.checked_by !== null) errs.push("checked_by: must be null when last_checked is null");
  } else {
    if (typeof doc.last_checked !== "string" || !DATE_RE.test(doc.last_checked)) {
      errs.push("last_checked: expected YYYY-MM-DD, or null for not checked yet");
    }
    checkStr(doc.checked_by, 2, 120, "checked_by (who or what checked it)", errs);
  }

  // Sources
  const sourceIds = new Set();
  if (!Array.isArray(doc.sources) || doc.sources.length < 2) {
    errs.push("sources: must be an array of at least 2 published sources");
  } else {
    doc.sources.forEach((s, i) => {
      const p = `sources[${i}]`;
      if (!s || typeof s !== "object" || Array.isArray(s)) {
        errs.push(`${p}: expected object`);
        return;
      }
      const allowed = new Set(["id", "title", "publisher", "year", "url", "type"]);
      for (const k of Object.keys(s)) if (!allowed.has(k)) errs.push(`${p}: unknown key "${k}"`);
      if (typeof s.id !== "string" || !SLUG_RE.test(s.id)) errs.push(`${p}.id: invalid kebab-case id`);
      else if (sourceIds.has(s.id)) errs.push(`${p}.id: duplicate source id "${s.id}"`);
      else sourceIds.add(s.id);
      checkStr(s.title, 4, 240, `${p}.title`, errs);
      checkStr(s.publisher, 2, 160, `${p}.publisher`, errs);
      if (s.year !== null && (!Number.isInteger(s.year) || s.year < 1900 || s.year > 2100)) errs.push(`${p}.year: expected integer 1900-2100, or null when the page gives no date`);
      if (typeof s.url !== "string" || !HTTPS_RE.test(s.url)) errs.push(`${p}.url: must be a valid https:// URL`);
      if (!SOURCE_TYPES.has(s.type)) errs.push(`${p}.type: invalid value "${s.type}"`);
    });
  }

  const checkSourceRefs = (refs, field, minItems = 1) => {
    if (!Array.isArray(refs) || refs.length < minItems) {
      errs.push(`${field}: must list at least ${minItems} source_id(s)`);
      return;
    }
    for (const ref of refs) {
      if (typeof ref !== "string" || !sourceIds.has(ref)) {
        errs.push(`${field}: unknown source_id "${ref}"`);
      }
    }
  };

  // "Refuted" is the sources' finding, never ours: no source, no label.
  if (doc.category === "refuted_by_evidence") {
    checkStr(doc.refuted_by?.statement, 20, 300, "refuted_by.statement", errs);
    checkSourceRefs(doc.refuted_by?.source_ids, "refuted_by.source_ids", 1);
  } else if (doc.refuted_by !== undefined) {
    errs.push("refuted_by: only for claims in refuted_by_evidence");
  }

  // What exposed it (or what the evidence shows): shown first on every claim.
  checkStr(doc.evidence?.answer, 20, 300, "evidence.answer", errs);
  if (!Array.isArray(doc.evidence?.items) || !doc.evidence.items.length) errs.push("evidence.items: expected at least one item");
  else
    doc.evidence.items.forEach((it, i) => {
      checkStr(it?.date, 4, 40, `evidence.items[${i}].date`, errs);
      checkStr(it?.what, 20, 300, `evidence.items[${i}].what`, errs);
      if (!EVIDENCE_KINDS.has(it?.kind)) errs.push(`evidence.items[${i}].kind: invalid "${it?.kind}"`);
      checkSourceRefs(it?.source_ids, `evidence.items[${i}].source_ids`, 1);
    });

  // Structure
  if (!doc.structure || typeof doc.structure !== "object" || Array.isArray(doc.structure)) {
    errs.push("structure: expected object");
  } else {
    const sk = new Set(["falsifiability", "conspiracy_size", "unproven_steps"]);
    for (const k of Object.keys(doc.structure)) if (!sk.has(k)) errs.push(`structure: unknown key "${k}"`);

    const fals = doc.structure.falsifiability;
    if (!fals || typeof fals !== "object") {
      errs.push("structure.falsifiability: expected object");
    } else {
      const fk = new Set(["level", "what_could_disprove", "evidence", "source_ids"]);
      for (const k of Object.keys(fals)) if (!fk.has(k)) errs.push(`structure.falsifiability: unknown key "${k}"`);
      if (!FALSIFIABILITY_LEVELS.has(fals.level)) errs.push(`structure.falsifiability.level: invalid "${fals.level}"`);
      checkStr(fals.what_could_disprove, 20, 600, "structure.falsifiability.what_could_disprove", errs);
      checkStr(fals.evidence, 20, 800, "structure.falsifiability.evidence", errs);
      checkSourceRefs(fals.source_ids, "structure.falsifiability.source_ids", 1);
    }

    const size = doc.structure.conspiracy_size;
    if (!size || typeof size !== "object") {
      errs.push("structure.conspiracy_size: expected object");
    } else {
      const ck = new Set(["estimate_label", "order_of_magnitude", "who_would_need_to_know", "notes", "source_ids"]);
      for (const k of Object.keys(size)) if (!ck.has(k)) errs.push(`structure.conspiracy_size: unknown key "${k}"`);
      checkStr(size.estimate_label, 5, 160, "structure.conspiracy_size.estimate_label", errs);
      if (!SIZE_ORDERS.has(size.order_of_magnitude)) errs.push(`structure.conspiracy_size.order_of_magnitude: invalid "${size.order_of_magnitude}"`);
      if (!Array.isArray(size.who_would_need_to_know) || size.who_would_need_to_know.length < 1) {
        errs.push("structure.conspiracy_size.who_would_need_to_know: need at least 1 group");
      } else {
        size.who_would_need_to_know.forEach((g, i) => checkStr(g, 2, 160, `structure.conspiracy_size.who_would_need_to_know[${i}]`, errs));
      }
      checkStr(size.notes, 20, 800, "structure.conspiracy_size.notes", errs);
      checkSourceRefs(size.source_ids, "structure.conspiracy_size.source_ids", 1);
    }

    const stepsObj = doc.structure.unproven_steps;
    if (!stepsObj || typeof stepsObj !== "object") {
      errs.push("structure.unproven_steps: expected object");
    } else {
      const uk = new Set(["summary", "steps"]);
      for (const k of Object.keys(stepsObj)) if (!uk.has(k)) errs.push(`structure.unproven_steps: unknown key "${k}"`);
      checkStr(stepsObj.summary, 20, 600, "structure.unproven_steps.summary", errs);
      if (!Array.isArray(stepsObj.steps) || stepsObj.steps.length < 2) {
        errs.push("structure.unproven_steps.steps: must have at least 2 steps");
      } else {
        stepsObj.steps.forEach((st, i) => {
          const p = `structure.unproven_steps.steps[${i}]`;
          if (!st || typeof st !== "object") {
            errs.push(`${p}: expected object`);
            return;
          }
          const stk = new Set(["step", "status", "note", "source_ids"]);
          for (const k of Object.keys(st)) if (!stk.has(k)) errs.push(`${p}: unknown key "${k}"`);
          checkStr(st.step, 10, 300, `${p}.step`, errs);
          if (!STEP_STATUSES.has(st.status)) errs.push(`${p}.status: invalid "${st.status}"`);
          checkStr(st.note, 10, 500, `${p}.note`, errs);
          checkSourceRefs(st.source_ids, `${p}.source_ids`, 1);
        });
      }
    }
  }

  // Traits
  if (!doc.traits || typeof doc.traits !== "object" || Array.isArray(doc.traits)) {
    errs.push("traits: expected object");
  } else {
    const allowedTraitKeys = new Set(TRAIT_KEYS);
    for (const k of Object.keys(doc.traits)) {
      if (!allowedTraitKeys.has(k)) errs.push(`traits: unknown trait "${k}"`);
    }
    for (const key of TRAIT_KEYS) {
      const t = doc.traits[key];
      const p = `traits.${key}`;
      if (!t || typeof t !== "object" || Array.isArray(t)) {
        errs.push(`${p}: missing or invalid trait object`);
        continue;
      }
      const tk = new Set(["status", "explanation", "quote", "evidence", "source_ids"]);
      for (const k of Object.keys(t)) if (!tk.has(k)) errs.push(`${p}: unknown key "${k}"`);
      if (!TRAIT_STATUSES.has(t.status)) errs.push(`${p}.status: invalid "${t.status}"`);
      checkStr(t.explanation, 20, 700, `${p}.explanation`, errs);
      if (t.quote !== undefined) checkStr(t.quote, 10, 500, `${p}.quote`, errs);
      if (t.evidence !== undefined) checkStr(t.evidence, 15, 700, `${p}.evidence`, errs);
      if (t.source_ids !== undefined) {
        if (!Array.isArray(t.source_ids)) errs.push(`${p}.source_ids: expected array`);
        else {
          for (const ref of t.source_ids) {
            if (typeof ref !== "string" || !sourceIds.has(ref)) errs.push(`${p}.source_ids: unknown source_id "${ref}"`);
          }
        }
      }
      if (t.status === "marked") {
        if (typeof t.evidence !== "string" || t.evidence.trim().length < 15) {
          errs.push(`${p}: marked trait MUST include a grounded evidence string (quote or cited passage)`);
        }
        if (!Array.isArray(t.source_ids) || t.source_ids.length < 1) {
          errs.push(`${p}: marked trait MUST cite at least one source_id`);
        }
      }
    }
  }

  // A source nobody cites is a credit for nothing; a bare homepage can't show a fact.
  if (Array.isArray(doc.sources)) {
    const cited = new Set([...JSON.stringify([doc.refuted_by, doc.structure, doc.traits, doc.evidence]).matchAll(/"([a-z0-9]+(?:-[a-z0-9]+)*)"/g)].map((m) => m[1]));
    for (const s of doc.sources) {
      if (!s || typeof s.id !== "string" || typeof s.url !== "string") continue;
      if (!cited.has(s.id)) errs.push(`sources: "${s.id}" is listed but never cited`);
      if (/^https:\/\/[^/]+\/?$/.test(s.url)) errs.push(`sources: "${s.id}" links to a bare homepage, not the page with the fact`);
    }
  }

  return errs;
}

export function loadAll(dir = DEFAULT_DIR) {
  const files = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .sort();
  return files.map((file) => {
    const full = path.join(dir, file);
    const doc = JSON.parse(fs.readFileSync(full, "utf8"));
    return { file, path: full, doc };
  });
}

export function validateDirectory(dir = DEFAULT_DIR) {
  const items = loadAll(dir);
  const seenIds = new Set();
  const failures = [];
  for (const { file, doc } of items) {
    const errs = validateClaim(doc, file);
    if (doc && doc.id) {
      if (seenIds.has(doc.id)) errs.push(`duplicate claim id "${doc.id}"`);
      seenIds.add(doc.id);
    }
    if (errs.length) failures.push({ file, errs });
  }
  return { count: items.length, items, failures };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dir = path.resolve(process.argv[2] || DEFAULT_DIR);
  const { count, failures } = validateDirectory(dir);
  if (count === 0) {
    console.error(`No claim JSON files found in ${dir}`);
    process.exit(1);
  }
  if (failures.length) {
    for (const { file, errs } of failures) {
      console.error(`FAIL ${file}:`);
      for (const e of errs) console.error(`  - ${e}`);
    }
    process.exit(1);
  }
  console.log(`OK: ${count} claim files in ${path.relative(ROOT, dir) || "."} match schema and evidence rules.`);
}

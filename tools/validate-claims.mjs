#!/usr/bin/env node
// Validates claim JSON files in data/claims/ against claim.schema.json and evidence rules.
// Usage: node tools/validate-claims.mjs [data/claims]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  CATEGORY_LABELS,
  EVIDENCE_KIND_LABELS,
  FALSIFIABILITY_UI,
  REVIEW_LABELS,
  SIZE_ORDER_LABELS,
  STEP_STATUS_LABELS,
  TRAITS,
  TRAIT_STATUS_LABELS,
} from "../site/prompt-builder.js";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const DEFAULT_DIR = path.join(ROOT, "data/claims");

export const TRAIT_KEYS = TRAITS.map((t) => t.key);

const CATEGORIES = new Set(Object.keys(CATEGORY_LABELS));
const REVIEW_STATUSES = new Set(Object.keys(REVIEW_LABELS));
const EVIDENCE_KINDS = new Set(Object.keys(EVIDENCE_KIND_LABELS));
const FALSIFIABILITY_LEVELS = new Set(Object.keys(FALSIFIABILITY_UI));
const SIZE_ORDERS = new Set(Object.keys(SIZE_ORDER_LABELS));
const STEP_STATUSES = new Set(Object.keys(STEP_STATUS_LABELS));
const TRAIT_STATUSES = new Set(Object.keys(TRAIT_STATUS_LABELS));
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
const ALLOWED_TOP_KEYS = new Set([...TOP_KEYS, "refuted_by"]);
const SOURCE_KEYS = new Set(["id", "title", "publisher", "year", "url", "type"]);
const REFUTED_KEYS = new Set(["statement", "source_ids"]);
const EVIDENCE_KEYS = new Set(["answer", "items"]);
const EVIDENCE_ITEM_KEYS = new Set(["date", "kind", "what", "source_ids"]);
const STRUCTURE_KEYS = new Set(["falsifiability", "conspiracy_size", "unproven_steps"]);
const FALS_KEYS = new Set(["level", "what_could_disprove", "evidence", "source_ids"]);
const SIZE_KEYS = new Set(["estimate_label", "order_of_magnitude", "who_would_need_to_know", "notes", "source_ids"]);
const STEPS_OBJ_KEYS = new Set(["summary", "steps"]);
const STEP_KEYS = new Set(["step", "status", "note", "source_ids"]);
const TRAIT_KEY_SET = new Set(TRAIT_KEYS);
const TRAIT_OBJ_KEYS = new Set(["status", "explanation", "quote", "evidence", "source_ids"]);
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
const BARE_HOME_RE = /^https:\/\/[^/]+\/?$/;

const isObj = (v) => Boolean(v && typeof v === "object" && !Array.isArray(v));

function checkKeys(obj, allowed, field, errs) {
  for (const k of Object.keys(obj)) {
    if (!allowed.has(k)) errs.push(field ? `${field}: unknown key "${k}"` : `unknown top-level key "${k}"`);
  }
}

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
  if (!isObj(doc)) return ["root: expected JSON object"];

  checkNoForbiddenKeys(doc, "", errs);
  checkKeys(doc, ALLOWED_TOP_KEYS, "", errs);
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

  const sourceIds = new Set();
  const citedIds = new Set();
  if (!Array.isArray(doc.sources) || doc.sources.length < 2) {
    errs.push("sources: must be an array of at least 2 published sources");
  } else {
    doc.sources.forEach((s, i) => {
      const p = `sources[${i}]`;
      if (!isObj(s)) {
        errs.push(`${p}: expected object`);
        return;
      }
      checkKeys(s, SOURCE_KEYS, p, errs);
      if (typeof s.id !== "string" || !SLUG_RE.test(s.id)) errs.push(`${p}.id: invalid kebab-case id`);
      else if (sourceIds.has(s.id)) errs.push(`${p}.id: duplicate source id "${s.id}"`);
      else sourceIds.add(s.id);
      checkStr(s.title, 4, 240, `${p}.title`, errs);
      checkStr(s.publisher, 2, 160, `${p}.publisher`, errs);
      if (s.year !== null && (!Number.isInteger(s.year) || s.year < 1900 || s.year > 2100)) {
        errs.push(`${p}.year: expected integer 1900-2100, or null when the page gives no date`);
      }
      if (typeof s.url !== "string" || !HTTPS_RE.test(s.url)) errs.push(`${p}.url: must be a valid https:// URL`);
      if (!SOURCE_TYPES.has(s.type)) errs.push(`${p}.type: invalid value "${s.type}"`);
    });
  }

  const checkSourceRefs = (refs, field, minItems = 1) => {
    if (!Array.isArray(refs)) {
      errs.push(minItems > 0 ? `${field}: must list at least ${minItems} source_id(s)` : `${field}: expected array`);
      return;
    }
    if (refs.length < minItems) {
      errs.push(`${field}: must list at least ${minItems} source_id(s)`);
      return;
    }
    for (const ref of refs) {
      if (typeof ref !== "string" || !sourceIds.has(ref)) errs.push(`${field}: unknown source_id "${ref}"`);
      else citedIds.add(ref);
    }
  };

  // "Refuted" is the sources' finding, never ours: no source, no label.
  if (doc.category === "refuted_by_evidence") {
    if (!isObj(doc.refuted_by)) {
      errs.push("refuted_by: expected object");
    } else {
      checkKeys(doc.refuted_by, REFUTED_KEYS, "refuted_by", errs);
      checkStr(doc.refuted_by.statement, 20, 300, "refuted_by.statement", errs);
      checkSourceRefs(doc.refuted_by.source_ids, "refuted_by.source_ids", 1);
    }
  } else if (doc.refuted_by !== undefined) {
    errs.push("refuted_by: only for claims in refuted_by_evidence");
  }

  if (!isObj(doc.evidence)) {
    errs.push("evidence: expected object");
  } else {
    checkKeys(doc.evidence, EVIDENCE_KEYS, "evidence", errs);
    checkStr(doc.evidence.answer, 20, 300, "evidence.answer", errs);
    if (!Array.isArray(doc.evidence.items) || !doc.evidence.items.length) {
      errs.push("evidence.items: expected at least one item");
    } else {
      doc.evidence.items.forEach((it, i) => {
        const p = `evidence.items[${i}]`;
        if (!isObj(it)) {
          errs.push(`${p}: expected object`);
          return;
        }
        checkKeys(it, EVIDENCE_ITEM_KEYS, p, errs);
        checkStr(it.date, 4, 40, `${p}.date`, errs);
        checkStr(it.what, 20, 300, `${p}.what`, errs);
        if (!EVIDENCE_KINDS.has(it.kind)) errs.push(`${p}.kind: invalid "${it.kind}"`);
        checkSourceRefs(it.source_ids, `${p}.source_ids`, 1);
      });
    }
  }

  if (!isObj(doc.structure)) {
    errs.push("structure: expected object");
  } else {
    checkKeys(doc.structure, STRUCTURE_KEYS, "structure", errs);

    const fals = doc.structure.falsifiability;
    if (!isObj(fals)) {
      errs.push("structure.falsifiability: expected object");
    } else {
      checkKeys(fals, FALS_KEYS, "structure.falsifiability", errs);
      if (!FALSIFIABILITY_LEVELS.has(fals.level)) errs.push(`structure.falsifiability.level: invalid "${fals.level}"`);
      checkStr(fals.what_could_disprove, 20, 600, "structure.falsifiability.what_could_disprove", errs);
      checkStr(fals.evidence, 20, 800, "structure.falsifiability.evidence", errs);
      checkSourceRefs(fals.source_ids, "structure.falsifiability.source_ids", 1);
    }

    const size = doc.structure.conspiracy_size;
    if (!isObj(size)) {
      errs.push("structure.conspiracy_size: expected object");
    } else {
      checkKeys(size, SIZE_KEYS, "structure.conspiracy_size", errs);
      checkStr(size.estimate_label, 5, 160, "structure.conspiracy_size.estimate_label", errs);
      if (!SIZE_ORDERS.has(size.order_of_magnitude)) {
        errs.push(`structure.conspiracy_size.order_of_magnitude: invalid "${size.order_of_magnitude}"`);
      }
      if (!Array.isArray(size.who_would_need_to_know) || size.who_would_need_to_know.length < 1) {
        errs.push("structure.conspiracy_size.who_would_need_to_know: need at least 1 group");
      } else {
        size.who_would_need_to_know.forEach((g, i) =>
          checkStr(g, 2, 160, `structure.conspiracy_size.who_would_need_to_know[${i}]`, errs)
        );
      }
      checkStr(size.notes, 20, 800, "structure.conspiracy_size.notes", errs);
      checkSourceRefs(size.source_ids, "structure.conspiracy_size.source_ids", 1);
    }

    const stepsObj = doc.structure.unproven_steps;
    if (!isObj(stepsObj)) {
      errs.push("structure.unproven_steps: expected object");
    } else {
      checkKeys(stepsObj, STEPS_OBJ_KEYS, "structure.unproven_steps", errs);
      checkStr(stepsObj.summary, 20, 600, "structure.unproven_steps.summary", errs);
      if (!Array.isArray(stepsObj.steps) || stepsObj.steps.length < 2) {
        errs.push("structure.unproven_steps.steps: must have at least 2 steps");
      } else {
        stepsObj.steps.forEach((st, i) => {
          const p = `structure.unproven_steps.steps[${i}]`;
          if (!isObj(st)) {
            errs.push(`${p}: expected object`);
            return;
          }
          checkKeys(st, STEP_KEYS, p, errs);
          checkStr(st.step, 10, 300, `${p}.step`, errs);
          if (!STEP_STATUSES.has(st.status)) errs.push(`${p}.status: invalid "${st.status}"`);
          checkStr(st.note, 10, 500, `${p}.note`, errs);
          checkSourceRefs(st.source_ids, `${p}.source_ids`, 1);
        });
      }
    }
  }

  if (!isObj(doc.traits)) {
    errs.push("traits: expected object");
  } else {
    for (const k of Object.keys(doc.traits)) {
      if (!TRAIT_KEY_SET.has(k)) errs.push(`traits: unknown trait "${k}"`);
    }
    for (const key of TRAIT_KEYS) {
      const t = doc.traits[key];
      const p = `traits.${key}`;
      if (!isObj(t)) {
        errs.push(`${p}: missing or invalid trait object`);
        continue;
      }
      checkKeys(t, TRAIT_OBJ_KEYS, p, errs);
      if (!TRAIT_STATUSES.has(t.status)) errs.push(`${p}.status: invalid "${t.status}"`);
      checkStr(t.explanation, 20, 700, `${p}.explanation`, errs);
      if (t.quote !== undefined) checkStr(t.quote, 10, 500, `${p}.quote`, errs);
      if (t.evidence !== undefined) checkStr(t.evidence, 15, 700, `${p}.evidence`, errs);
      if (t.source_ids !== undefined) checkSourceRefs(t.source_ids, `${p}.source_ids`, 0);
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
    for (const s of doc.sources) {
      if (!isObj(s) || typeof s.id !== "string" || typeof s.url !== "string") continue;
      if (!citedIds.has(s.id)) errs.push(`sources: "${s.id}" is listed but never cited`);
      if (BARE_HOME_RE.test(s.url)) errs.push(`sources: "${s.id}" links to a bare homepage, not the page with the fact`);
    }
  }

  return errs;
}

export function loadAll(dir = DEFAULT_DIR) {
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .sort()
    .map((file) => {
      const full = path.join(dir, file);
      return { file, path: full, doc: JSON.parse(fs.readFileSync(full, "utf8")) };
    });
}

export function validateDirectory(dir = DEFAULT_DIR) {
  const items = loadAll(dir);
  const seenIds = new Set();
  const failures = [];
  for (const { file, doc } of items) {
    const errs = validateClaim(doc, file);
    if (doc?.id) {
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

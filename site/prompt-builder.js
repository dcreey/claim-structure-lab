// Pure ES module shared by the browser pages and Node unit tests.
// Formats Claim Structure Lab views and user-entered claims into prompts for LabAiCopy (lab rule 22).
// CRITICAL: Never computes a total CONSPIR score, and never uses traits to decide whether a claim is true.

export const SITE = "https://claims.usefulailab.org";
export const REPO = "https://github.com/dcreey/claim-structure-lab";

export const TRAITS = [
  {
    key: "contradictory",
    letter: "C",
    name: "Contradictory",
    question: "Does it hold conflicting versions of the story at the same time?",
    short: "Holds mutually incompatible ideas about the plot at the same time.",
  },
  {
    key: "overriding_suspicion",
    letter: "O",
    name: "Overriding suspicion",
    question: "Does it dismiss official or independent accounts just for being official?",
    short: "Blanket dismissal of official or independent accounts purely because they come from institutions.",
  },
  {
    key: "nefarious_intent",
    letter: "N",
    name: "Nefarious intent",
    question: "Does it assume pure evil intent instead of error, incentives, or ordinary motives?",
    short: "Assumes purely malevolent motives rather than incompetence, error, or narrow self-interest.",
  },
  {
    key: "something_must_be_wrong",
    letter: "S",
    name: "Something must be wrong",
    question: "When specific claims fall apart, does the cover-up conclusion stay untouched?",
    short: "Keeps the overarching conclusion even when specific sub-claims are disproved or abandoned.",
  },
  {
    key: "persecuted_victim",
    letter: "P",
    name: "Persecuted victim",
    question: "Does it cast believers as heroic victims and treat pushback as proof?",
    short: "Casts proponents as heroic truth-tellers persecuted by sinister forces, treating pushback as proof.",
  },
  {
    key: "immune_to_evidence",
    letter: "I",
    name: "Immune to evidence",
    question: "Does it turn evidence against the claim into proof of a bigger cover-up?",
    short: "Re-interprets counter-evidence or lack of evidence as further proof of a cover-up.",
  },
  {
    key: "reinterpreting_randomness",
    letter: "R",
    name: "Re-interpreting randomness",
    question: "Does it treat ordinary coincidences or physics as deliberate hidden clues?",
    short: "Treats coincidences, ordinary physical artifacts, or noise as deliberate sinister patterns.",
  },
];

export const CATEGORY_LABELS = {
  proven_conspiracy: "Documented historical conspiracy",
  refuted_by_evidence: "Theory refuted by evidence",
  unproven_or_untestable: "Unproven or untestable theory",
};

export const CATEGORY_SHORT_LABELS = {
  proven_conspiracy: "Real historical cover-up",
  refuted_by_evidence: "Refuted by evidence",
  unproven_or_untestable: "Unproven or untestable theory",
};

export const REVIEW_LABELS = {
  "ai-drafted": "AI-drafted (not yet human-checked)",
  "human-checked": "Human-checked",
  "inter-rater-tested": "Inter-rater tested",
};

export const REVIEW_SHORT_LABELS = {
  "ai-drafted": "AI-drafted",
  "human-checked": "Human-checked",
  "inter-rater-tested": "Inter-rater tested",
};

export const FALSIFIABILITY_LABELS = {
  falsifiable: "Falsifiable",
  partly_falsifiable: "Partly falsifiable",
  unfalsifiable: "Unfalsifiable in practice",
};

export const FALSIFIABILITY_UI = {
  falsifiable: { label: "Yes — testable", tone: "good", hint: "Concrete evidence could settle it" },
  partly_falsifiable: { label: "Partly testable", tone: "warn", hint: "Some pieces can be tested, but the wider claim resists refutation" },
  unfalsifiable: { label: "Not in practice", tone: "flag", hint: "Counter-evidence is dismissed as part of the cover-up" },
};

// How the "Can it be disproved?" answer reads. A claim that was tested and failed says so.
export function testability(claim) {
  const base = FALSIFIABILITY_UI[claim.structure.falsifiability.level];
  if (claim.category !== "refuted_by_evidence") return base;
  return claim.structure.falsifiability.level === "falsifiable"
    ? { label: "Yes, and the evidence refutes it", tone: "flag", hint: "It has been tested against evidence and failed" }
    : { label: "Partly, and the evidence refutes that part", tone: "flag", hint: "What can be tested has been, and it failed" };
}

export const SIZE_ORDER_LABELS = {
  tens: "Tens (~10–99)",
  hundreds: "Hundreds (~100–999)",
  thousands: "Thousands (~1,000–9,999)",
  tens_of_thousands: "Tens of thousands (10,000+)",
  hundreds_of_thousands_plus: "Hundreds of thousands+",
  unknown: "Not known",
};

export const TRAIT_STATUS_LABELS = {
  marked: "Marked",
  not_marked: "Not marked",
  unclear: "Unclear",
};

export const TRAIT_UI_LABELS = {
  marked: "Flagged",
  not_marked: "Not flagged",
  unclear: "Unclear",
};

export const STEP_STATUS_LABELS = {
  documented: "Documented",
  disputed: "Disputed",
  unproven: "Unproven",
  refuted: "Refuted by evidence",
};

export function summarizeSteps(steps = []) {
  const counts = { documented: 0, disputed: 0, unproven: 0, refuted: 0 };
  for (const s of steps) {
    if (counts[s.status] != null) counts[s.status]++;
  }
  if (counts.refuted > 0) {
    return { label: "Key steps refuted by evidence", tone: "flag", counts };
  }
  if (counts.unproven === 0 && counts.disputed === 0 && counts.documented > 0) {
    return { label: "All key steps documented", tone: "good", counts };
  }
  if (counts.documented === 0 && counts.disputed === 0 && counts.unproven > 0) {
    return { label: "Unproven steps stacked", tone: "flag", counts };
  }
  return { label: "Mix of documented & unproven steps", tone: "warn", counts };
}

const CORE_CAVEATS = [
  "Each of the seven CONSPIR traits (Lewandowsky & Cook, 2020) is evaluated on its own. Do not add traits into a total score or use them to decide whether a claim is true: a true claim can be argued badly and a false claim can be argued well. Judge truth on the evidence.",
  "Check each entry's review_status carefully: entries marked 'ai-drafted' have not yet been verified by human reviewers or tested across independent raters.",
  "Every marked trait must be backed by a specific quote or published source.",
];

function sourceLine(s) {
  return `${s.title} (${s.publisher}, ${s.year ?? "no date given"}): ${s.url}`;
}

/**
 * Builds a LabAiCopy view object for a single claim entry.
 */
export function buildClaimView(claim, pageUrl = `${SITE}/claims/${claim.id}/`) {
  const traitRows = TRAITS.map((t) => {
    const entry = claim.traits[t.key];
    return [
      `${t.letter}: ${t.name}`,
      TRAIT_STATUS_LABELS[entry.status] || entry.status,
      entry.quote ? `"${entry.quote}" — ${entry.evidence || entry.explanation}` : entry.evidence || entry.explanation,
    ];
  });

  const stepRows = claim.structure.unproven_steps.steps.map((st, idx) => [
    String(idx + 1),
    st.status,
    st.step,
    st.note,
  ]);

  return {
    intro: `Claim structure entry for "${claim.title}" (${claim.timeframe}) from Claim Structure Lab (Useful AI Lab).`,
    url: pageUrl,
    blocks: [
      {
        heading: "Claim overview",
        lines: [
          `Historical/scientific record group: ${CATEGORY_LABELS[claim.category] || claim.category}`,
          ...(claim.refuted_by ? [`What refutes it: ${claim.refuted_by.statement}`] : []),
          `Review status: ${REVIEW_LABELS[claim.review_status] || claim.review_status} (last checked ${claim.last_checked})`,
          `Review notes: ${claim.review_notes}`,
          `Core claim: ${claim.core_claim}`,
          `Context: ${claim.summary}`,
          `Why it matters structurally: ${claim.comparison_note}`,
        ],
      },
      {
        heading: "Structural properties",
        lines: [
          `Falsifiability: ${FALSIFIABILITY_LABELS[claim.structure.falsifiability.level]} — What could disprove it: ${claim.structure.falsifiability.what_could_disprove}`,
          `Conspiracy size: ${claim.structure.conspiracy_size.estimate_label} (${SIZE_ORDER_LABELS[claim.structure.conspiracy_size.order_of_magnitude]})`,
          `Who would need to know: ${claim.structure.conspiracy_size.who_would_need_to_know.join("; ")}`,
          `Unproven steps summary: ${claim.structure.unproven_steps.summary}`,
        ],
        table: {
          head: ["Step", "Status", "Premise", "Evidence note"],
          rows: stepRows,
          noun: "steps",
        },
      },
      {
        heading: "Seven CONSPIR traits (shown individually; no total score)",
        table: {
          head: ["Trait", "Assessment", "Explanation / cited evidence"],
          rows: traitRows,
          noun: "traits",
        },
      },
    ],
    sources: claim.sources.map(sourceLine),
    caveats: CORE_CAVEATS,
    question:
      "Walk through how this claim is structured—trait by trait and step by step—pointing out where evidence is strong, where assumptions stack up, and what counter-evidence would settle it. Do not give a total score, and judge truth on the evidence, not on the traits.",
  };
}

/**
 * Builds a LabAiCopy view object for comparing two claims side by side.
 */
export function buildCompareView(left, right, pageUrl = `${SITE}/compare/?left=${left.id}&right=${right.id}`) {
  const traitRows = TRAITS.map((t) => [
    `${t.letter}: ${t.name}`,
    TRAIT_STATUS_LABELS[left.traits[t.key].status],
    TRAIT_STATUS_LABELS[right.traits[t.key].status],
  ]);

  const sources = [];
  const seen = new Set();
  for (const s of [...left.sources, ...right.sources]) {
    if (seen.has(s.url)) continue;
    seen.add(s.url);
    sources.push(sourceLine(s));
  }

  return {
    intro: `Side-by-side structural comparison of "${left.title}" and "${right.title}" from Claim Structure Lab (Useful AI Lab).`,
    url: pageUrl,
    blocks: [
      {
        heading: "Two claims compared",
        lines: [
          `Claim A: ${left.title} (${CATEGORY_LABELS[left.category]}; ${REVIEW_LABELS[left.review_status]})`,
          `  Core claim: ${left.core_claim}`,
          `  Falsifiability: ${FALSIFIABILITY_LABELS[left.structure.falsifiability.level]} — ${left.structure.falsifiability.what_could_disprove}`,
          `  Conspiracy size: ${left.structure.conspiracy_size.estimate_label}`,
          `Claim B: ${right.title} (${CATEGORY_LABELS[right.category]}; ${REVIEW_LABELS[right.review_status]})`,
          `  Core claim: ${right.core_claim}`,
          `  Falsifiability: ${FALSIFIABILITY_LABELS[right.structure.falsifiability.level]} — ${right.structure.falsifiability.what_could_disprove}`,
          `  Conspiracy size: ${right.structure.conspiracy_size.estimate_label}`,
        ],
      },
      {
        heading: "Individual CONSPIR traits side by side (no total score)",
        table: {
          head: ["Trait", left.title, right.title],
          rows: traitRows,
          noun: "traits",
        },
      },
    ],
    sources,
    caveats: CORE_CAVEATS,
    question: `Compare how "${left.title}" and "${right.title}" differ in falsifiability, how many people would have to keep the secret, how unproven steps stack up, and how each individual CONSPIR trait shows up. Do not calculate a total score, and judge truth on the evidence, not on the traits.`,
  };
}

/**
 * Builds a LabAiCopy view object for the filtered browse list on the home page.
 */
export function buildBrowseView(claims, filters = {}, pageUrl = `${SITE}/`) {
  const filterBits = [];
  if (filters.category) filterBits.push(`group=${CATEGORY_LABELS[filters.category] || filters.category}`);
  if (filters.trait) {
    const t = TRAITS.find((x) => x.key === filters.trait);
    filterBits.push(`trait marked=${t ? t.name : filters.trait}`);
  }
  if (filters.status) filterBits.push(`review=${REVIEW_LABELS[filters.status] || filters.status}`);
  if (filters.q) filterBits.push(`search="${filters.q}"`);

  const rows = claims.map((c) => [
    c.title,
    CATEGORY_LABELS[c.category] || c.category,
    FALSIFIABILITY_LABELS[c.structure.falsifiability.level],
    SIZE_ORDER_LABELS[c.structure.conspiracy_size.order_of_magnitude],
    c.review_status,
  ]);

  return {
    intro: `Claim Structure Lab comparison dataset (${claims.length} claim${claims.length === 1 ? "" : "s"}${filterBits.length ? `, filtered by ${filterBits.join(", ")}` : ""}).`,
    url: pageUrl,
    blocks: [
      {
        heading: "Claims in view",
        table: {
          head: ["Claim", "Record group", "Falsifiability", "Conspiracy size", "Review status"],
          rows,
          noun: "claims",
        },
      },
    ],
    sources: [
      "The Conspiracy Theory Handbook (Lewandowsky & Cook, 2020): https://skepticalscience.com/docs/ConspiracyTheoryHandbook.pdf",
      `Claim Structure Lab open dataset (CC BY 4.0): ${SITE}/data/claims.json`,
    ],
    caveats: CORE_CAVEATS,
    question:
      "Compare the structural patterns across these claims (falsifiability, secrecy size, and individual CONSPIR traits). Do not compute a total score, and judge truth on the evidence, not on the traits.",
  };
}

/**
 * Builds a structured prompt for a visitor's own pasted claim on /analyze/.
 * Designed to stay strictly client-side (never placed in URLs or outbound link query params).
 */
export function buildAnalyzePrompt({
  claimText = "",
  contextText = "",
  includeUnprovenSteps = true,
  includeComparison = true,
} = {}) {
  const cleanClaim = String(claimText || "").trim();
  const cleanContext = String(contextText || "").trim();

  const lines = [
    "Help me examine the structure of the claim below using the Claim Structure Lab framework (https://claims.usefulailab.org/rubric/), based on the seven CONSPIR traits from The Conspiracy Theory Handbook (Lewandowsky & Cook, 2020).",
    "",
    "IMPORTANT RULES:",
    "- Evaluate how the claim is argued, NOT whether it is true or false.",
    "- Show each of the seven CONSPIR traits individually as Marked, Not marked, or Unclear. NEVER add them into a total score, percentage, or truth verdict.",
    "- Only mark a trait as Marked if you can point to a specific quote in the claim/context below or cite a verifiable published source. If you don't have enough text to tell, say Unclear instead of guessing.",
    "- Remember: a real cover-up can be argued badly, and a false claim can be argued calmly.",
    "",
    "CLAIM TO ANALYZE:",
    cleanClaim || "[Paste the claim you want to examine here]",
  ];

  if (cleanContext) {
    lines.push("", "SOURCE OR CONTEXT PROVIDED BY ME:", cleanContext);
  }

  lines.push(
    "",
    "PLEASE BREAK IT DOWN INTO THESE SECTIONS:",
    "1. Falsifiability: What concrete, realistic evidence could disprove this claim? Would the argument as stated accept that evidence?",
    "2. Conspiracy size: If the claim were true, roughly how many people and which roles/organizations would have to know and keep the secret?",
  );

  let nextNum = 3;
  if (includeUnprovenSteps) {
    lines.push(
      `${nextNum}. Unproven steps stacked: List the chain of premises required for the claim to hold, labeling each step individually as Documented, Disputed, or Unproven.`
    );
    nextNum++;
  }

  lines.push(
    `${nextNum}. Seven CONSPIR traits (each on its own—no total score):`,
    ...TRAITS.map((t) => `   - ${t.letter} (${t.name}): ${t.short} [Marked / Not marked / Unclear + quote or source]`)
  );
  nextNum++;

  if (includeComparison) {
    lines.push(
      `${nextNum}. Structural comparison: Briefly note how this claim's falsifiability and secrecy requirements compare with a documented historical conspiracy (such as Watergate, Tuskegee, or MKUltra) without issuing a true/false verdict.`
    );
    nextNum++;
  }

  lines.push(
    `${nextNum}. What is missing: List the primary records, data, or questions I should check next to investigate this myself.`
  );

  return lines.join("\n");
}

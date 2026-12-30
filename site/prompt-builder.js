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
    short: "Believes things about the plot that can't both be true.",
  },
  {
    key: "overriding_suspicion",
    letter: "O",
    name: "Overriding suspicion",
    question: "Does it dismiss official or independent accounts just for being official?",
    short: "Rejects official or independent accounts only because of who they come from.",
  },
  {
    key: "nefarious_intent",
    letter: "N",
    name: "Nefarious intent",
    question: "Does it assume pure evil intent instead of error, incentives, or ordinary motives?",
    short: "Assumes the people behind it are purely evil, not mistaken, careless or selfish.",
  },
  {
    key: "something_must_be_wrong",
    letter: "S",
    name: "Something must be wrong",
    question: "When specific claims fall apart, does the cover-up conclusion stay untouched?",
    short: "Drops a detail once it is disproved, but stays sure there is a cover-up.",
  },
  {
    key: "persecuted_victim",
    letter: "P",
    name: "Persecuted victim",
    question: "Does it cast believers as heroic victims and treat pushback as proof?",
    short: "Shows believers as brave victims of the plot, and treats criticism as proof.",
  },
  {
    key: "immune_to_evidence",
    letter: "I",
    name: "Immune to evidence",
    question: "Does it turn evidence against the claim into proof of a bigger cover-up?",
    short: "Treats evidence against the claim, or no evidence, as proof of a cover-up.",
  },
  {
    key: "reinterpreting_randomness",
    letter: "R",
    name: "Re-interpreting randomness",
    question: "Does it treat ordinary coincidences or physics as deliberate hidden clues?",
    short: "Treats coincidences or ordinary effects as signs of a plot.",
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
  "inter-rater-tested": "Marked by two or more people",
};

export const REVIEW_SHORT_LABELS = {
  "ai-drafted": "AI-drafted",
  "human-checked": "Human-checked",
  "inter-rater-tested": "Marked by two or more people",
};

export const FALSIFIABILITY_UI = {
  falsifiable: { label: "Yes, it can be tested", tone: "good", hint: "Concrete evidence could settle it" },
  partly_falsifiable: { label: "Partly testable", tone: "warn", hint: "Some parts can be tested and some can't" },
  unfalsifiable: { label: "Not in practice", tone: "flag", hint: "No realistic evidence could show it to be wrong" },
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

export const EVIDENCE_KIND_LABELS = {
  document: "Document",
  "court-case": "Court case",
  investigation: "Investigation",
  whistleblower: "Whistleblower",
  arrest: "Arrest",
  "official-admission": "Official admission",
  measurement: "Measurement",
  records: "Records",
  "expert-finding": "Expert finding",
};

export const evidenceHeading = (claim) =>
  claim.category === "proven_conspiracy" ? "What evidence exposed it?" : "Does it have evidence like a real cover-up?";

// The handbook's own words, page 10.
export const HANDBOOK_QUOTE =
  "But the traits of conspiratorial thinking (CONSPIR) are not a productive way to uncover actual conspiracies. Rather, conventional thinking that values healthy skepticism, evidence, and consistency are necessary ingredients to uncovering real attempts to deceive the public.";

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

// Every entry shows its own date (lab rule 38). "Checked" means the sources were opened and the facts found in them.
export function checkedText(claim) {
  return claim.last_checked ? `Checked ${claim.last_checked} by ${claim.checked_by}` : "Not checked yet";
}

const CORE_CAVEATS = [
  `The argument patterns can't tell a real cover-up from a false claim. The handbook they come from says so (page 10): "${HANDBOOK_QUOTE}" Here, proven cases were marked on what investigators later found, and theories on how believers argue, so the marks are not comparable. Use the evidence.`,
  "The seven argument patterns come from The Conspiracy Theory Handbook (Lewandowsky & Cook, 2020), which calls them CONSPIR. Each is marked on its own. Do not add them into a total score or use them to decide whether a claim is true: a true claim can be argued badly and a false claim can be argued well. Judge truth on the evidence.",
  "Check each entry's review_status carefully: entries marked 'ai-drafted' have not been checked by a person, and nobody has tested whether different people would mark them the same way.",
  "Every marked pattern must be backed by a specific quote or published source.",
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
          `Type: ${CATEGORY_LABELS[claim.category] || claim.category}`,
          ...(claim.refuted_by ? [`What refutes it: ${claim.refuted_by.statement}`] : []),
          `Review status: ${REVIEW_LABELS[claim.review_status] || claim.review_status}. ${checkedText(claim)}`,
          `Review notes: ${claim.review_notes}`,
          `Core claim: ${claim.core_claim}`,
          `Context: ${claim.summary}`,
          `Takeaway: ${claim.comparison_note}`,
        ],
      },
      {
        heading: evidenceHeading(claim),
        lines: [claim.evidence.answer, ...claim.evidence.items.map((it) => `${it.date} (${EVIDENCE_KIND_LABELS[it.kind]}): ${it.what}`)],
      },
      {
        heading: "About the claim itself",
        lines: [
          `Can it be disproved? ${testability(claim).label}. What could disprove it: ${claim.structure.falsifiability.what_could_disprove}`,
          `People in the secret: ${claim.structure.conspiracy_size.estimate_label} (${SIZE_ORDER_LABELS[claim.structure.conspiracy_size.order_of_magnitude]})`,
          `Who would need to know: ${claim.structure.conspiracy_size.who_would_need_to_know.join("; ")}`,
          `Steps in the claim: ${claim.structure.unproven_steps.summary}`,
        ],
        table: {
          head: ["Step", "Status", "What has to be true", "What the sources say"],
          rows: stepRows,
          noun: "steps",
        },
      },
      {
        heading: "Seven argument patterns (each on its own, no total score)",
        table: {
          head: ["Pattern", "Our mark", "Why"],
          rows: traitRows,
          noun: "traits",
        },
      },
    ],
    sources: claim.sources.map(sourceLine),
    caveats: CORE_CAVEATS,
    question:
      "What does the evidence say about this claim, step by step? Point out where it is strong, where it is missing, and what would settle it. Then say how the claim is argued. Do not give a total score, and judge truth on the evidence, not on the argument patterns.",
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
    intro: `Side-by-side comparison of "${left.title}" and "${right.title}" from Claim Structure Lab (Useful AI Lab).`,
    url: pageUrl,
    blocks: [
      {
        heading: "Two claims compared",
        lines: [
          `Claim A: ${left.title} (${CATEGORY_LABELS[left.category]}; ${REVIEW_LABELS[left.review_status]}; ${checkedText(left)})`,
          `  Core claim: ${left.core_claim}`,
          `  ${evidenceHeading(left)} ${left.evidence.answer}`,
          `  Can it be disproved? ${testability(left).label}. ${left.structure.falsifiability.what_could_disprove}`,
          `  People in the secret: ${left.structure.conspiracy_size.estimate_label}`,
          `Claim B: ${right.title} (${CATEGORY_LABELS[right.category]}; ${REVIEW_LABELS[right.review_status]}; ${checkedText(right)})`,
          `  Core claim: ${right.core_claim}`,
          `  ${evidenceHeading(right)} ${right.evidence.answer}`,
          `  Can it be disproved? ${testability(right).label}. ${right.structure.falsifiability.what_could_disprove}`,
          `  People in the secret: ${right.structure.conspiracy_size.estimate_label}`,
        ],
      },
      {
        heading: "Argument patterns side by side (no total score)",
        table: {
          head: ["Pattern", left.title, right.title],
          rows: traitRows,
          noun: "traits",
        },
      },
    ],
    sources,
    caveats: CORE_CAVEATS,
    question: `Compare how "${left.title}" and "${right.title}" differ: what evidence each has, whether it can be disproved, how many people would have to keep the secret, and how it is argued. Do not calculate a total score, and judge truth on the evidence, not on the argument patterns.`,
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
    c.evidence.answer,
    testability(c).label,
    SIZE_ORDER_LABELS[c.structure.conspiracy_size.order_of_magnitude],
    c.review_status,
    checkedText(c),
  ]);

  return {
    intro: `Claim Structure Lab comparison dataset (${claims.length} claim${claims.length === 1 ? "" : "s"}${filterBits.length ? `, filtered by ${filterBits.join(", ")}` : ""}).`,
    url: pageUrl,
    blocks: [
      {
        heading: "Claims in view",
        table: {
          head: ["Claim", "Type", "Evidence", "Can it be disproved?", "People in the secret", "Review status", "Checked"],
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
      "Compare these claims: what evidence each has, whether it can be disproved, and how many people would have to keep the secret. Do not compute a total score, and judge truth on the evidence, not on the argument patterns.",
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
    "Help me check the claim below. First tell me what the evidence says. Then show me how the claim is argued.",
    "",
    "RULES:",
    "- Look for evidence on both sides. Use sources that don't depend on each other or on the person making the claim, and link to each one.",
    "- Never invent a source, quote, date or number. If you can't search the web, say so, and say which parts come from memory.",
    "- Say how sure you are and why. \"We don't know\" is a good answer when the evidence is missing or mixed. Finding no evidence is not the same as showing the claim is false.",
    "- Judge whether the claim is true only on the evidence, never on how it is argued. A true claim can be argued badly, and a false one calmly.",
    "",
    "CLAIM TO CHECK:",
    cleanClaim || "[Paste the claim you want to examine here]",
  ];

  if (cleanContext) {
    lines.push("", "SOURCE OR CONTEXT PROVIDED BY ME:", cleanContext);
  }

  const sections = [
    "The claim in one sentence: What exactly would have to be true? If it mixes several claims, list them and check each one.",
    "What the evidence says: Do independent sources confirm it, refute it, or neither? Give the strongest evidence for it and against it, with links and dates. End with one of these: Confirmed, Mostly supported, Mixed or unclear, Not supported, Refuted, or Not enough evidence to say. Then say how sure you are.",
    "What kind of evidence it has: Real cover-ups came out through documents, court cases, official investigations, whistleblowers and reporting that others confirmed. Does this claim have any of these? Name them, with dates, or say you found none.",
    "What could prove it wrong: What realistic evidence would show the claim is false? Has anyone looked?",
    "Who would have to know: If it were true, roughly which people or groups would have to keep the secret? This is a guess, not proof either way.",
  ];
  if (includeUnprovenSteps) {
    sections.push(
      "Step by step: List each thing that must be true for the claim to hold. Label each one Documented, Disputed, Unproven or Refuted, with a source."
    );
  }
  sections.push(
    [
      "How it is argued: Take these seven argument patterns, from The Conspiracy Theory Handbook (Lewandowsky & Cook, 2020), one at a time. The handbook itself says they are \"not a productive way to uncover actual conspiracies\", so don't add them up and don't use them to decide whether the claim is true. Mark a pattern only if you can quote the claim or a source; otherwise say Unclear.",
      ...TRAITS.map((t) => `   - ${t.name}: ${t.question} [Marked / Not marked / Unclear, with the quote]`),
    ].join("\n")
  );
  if (includeComparison) {
    sections.push(
      "Compared with a proven cover-up: How does the evidence for this claim compare with the evidence that exposed a real one, such as Watergate or the Tuskegee syphilis study?"
    );
  }
  sections.push("What to check next: Which records, data or people could settle what is still unknown?");

  lines.push("", "PLEASE ANSWER IN THESE SECTIONS:", ...sections.map((text, i) => `${i + 1}. ${text}`));

  return lines.join("\n");
}

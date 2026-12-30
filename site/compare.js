// Claim Structure Lab — side-by-side comparison page (/compare/).
// Stores selected claim IDs (left, right) in URL query params via LabUrlState (lab rule 21).
// Mounts a LabAiCopy box for comparing the two chosen claims in the user's own AI (lab rule 22).
import {
  CATEGORY_SHORT_LABELS,
  REVIEW_SHORT_LABELS,
  SITE,
  TRAITS,
  TRAIT_UI_LABELS,
  buildCompareView,
  EVIDENCE_KIND_LABELS,
  checkedText,
  evidenceHeading,
  summarizeSteps,
  testability,
} from "/prompt-builder.js";

const $ = (sel, root = document) => root.querySelector(sel);
const form = $("#compare-form");
const leftSel = $("#left");
const rightSel = $("#right");
const swapBtn = $("#swap-claims");
const mount = $("#compare-output");
const aiMount = $("#compare-ai");

function el(tag, attrs = {}, ...children) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === false || v == null) continue;
    if (k === "class") e.className = v;
    else if (k === "text") e.textContent = v;
    else e.setAttribute(k, v === true ? "" : v);
  }
  for (const c of children.flat()) if (c != null && c !== false) e.append(c);
  return e;
}

if (form && leftSel && rightSel && mount) {
  const ids = [...leftSel.options].map((o) => o.value).filter(Boolean);
  const defaultLeft = ids.includes("watergate-cover-up") ? "watergate-cover-up" : ids[0];
  const defaultRight = ids.includes("apollo-moon-landing-hoax") ? "apollo-moon-landing-hoax" : ids[1] || ids[0];

  const FIELDS = {
    left: { type: "enum", values: ids, default: defaultLeft },
    right: { type: "enum", values: ids, default: defaultRight },
  };

  let byId = null;

  function applyForm(v) {
    leftSel.value = v.left;
    rightSel.value = v.right;
  }

  function currentView() {
    return { left: leftSel.value, right: rightSel.value };
  }

  function renderCol(claim, label) {
    const fals = testability(claim);
    const stepSum = summarizeSteps(claim.structure.unproven_steps.steps);
    return el(
      "div",
      { class: `compare-col cat-accent-${claim.category}` },
      el("p", { class: "eyebrow", text: label }),
      el("h3", {}, el("a", { href: `/claims/${claim.id}/`, text: claim.title })),
      el(
        "div",
        { class: "badge-row" },
        el("span", { class: `badge cat-${claim.category}`, text: CATEGORY_SHORT_LABELS[claim.category] }),
        el("span", { class: `badge rev-subtle rev-${claim.review_status}`, text: REVIEW_SHORT_LABELS[claim.review_status] })
      ),
      el("p", { class: "checked", text: checkedText(claim) }),
      el("h4", { text: evidenceHeading(claim) }),
      el("p", { text: claim.evidence.answer }),
      el(
        "ul",
        { class: "evidence-list" },
        claim.evidence.items.map((it) =>
          el("li", {}, el("strong", { text: `${it.date} · ${EVIDENCE_KIND_LABELS[it.kind]}: ` }), it.what)
        )
      ),
      claim.refuted_by && el("p", { class: "refuted-by" }, el("strong", { text: "What refutes it: " }), claim.refuted_by.statement),
      el("p", { class: "takeaway-inline" }, el("strong", { text: "Takeaway: " }), claim.comparison_note),
      el(
        "dl",
        { class: "facts" },
        el("dt", { text: "Can it be disproved?" }),
        el("dd", {}, el("span", { class: `badge tone-${fals.tone}`, text: fals.label }), " ", claim.structure.falsifiability.what_could_disprove),
        el("dt", { text: "People in the secret" }),
        el("dd", { text: claim.structure.conspiracy_size.estimate_label }),
        el("dt", { text: "Chain of steps" }),
        el("dd", {}, el("span", { class: `badge tone-${stepSum.tone}`, text: stepSum.label }), " ", claim.structure.unproven_steps.summary)
      )
    );
  }

  function render(v) {
    if (!byId) return;
    const left = byId.get(v.left);
    const right = byId.get(v.right);
    if (!left || !right) return;

    const tbody = el("tbody");
    for (const t of TRAITS) {
      const l = left.traits[t.key];
      const r = right.traits[t.key];
      tbody.append(
        el(
          "tr",
          {},
          el(
            "th",
            { scope: "row" },
            el("span", { class: "trait-letter", text: t.letter }),
            el("span", { class: "trait-name", text: t.name }),
            el("div", { class: "help", text: t.question })
          ),
          el(
            "td",
            { class: `cell-st-${l.status}` },
            el("span", { class: "cell-label", text: left.title }),
            el("span", { class: `badge st-${l.status}`, text: TRAIT_UI_LABELS[l.status] }),
            el("p", { class: "help", text: l.explanation })
          ),
          el(
            "td",
            { class: `cell-st-${r.status}` },
            el("span", { class: "cell-label", text: right.title }),
            el("span", { class: `badge st-${r.status}`, text: TRAIT_UI_LABELS[r.status] }),
            el("p", { class: "help", text: r.explanation })
          )
        )
      );
    }

    const table = el(
      "div",
      { class: "table-wrap" },
      el(
        "table",
        { class: "compare-table" },
        el(
          "thead",
          {},
          el(
            "tr",
            {},
            el("th", { scope: "col", text: "Argument pattern" }),
            el("th", { scope: "col", text: left.title }),
            el("th", { scope: "col", text: right.title })
          )
        ),
        tbody
      )
    );

    mount.replaceChildren(
      el("div", { class: "compare-grid" }, renderCol(left, "Claim A"), renderCol(right, "Claim B")),
      el("h2", { text: "Seven argument patterns side by side" }),
      el("p", { class: "help", text: "Each pattern is checked on its own, never added up, and never used to decide whether a claim is true." }),
      table
    );

    if (aiMount && globalThis.LabAiCopy) {
      const shareUrl = `${SITE}/compare/${globalThis.LabUrlState.query(FIELDS, v)}`;
      const viewObj = buildCompareView(left, right, shareUrl);
      const text = globalThis.LabAiCopy.build(viewObj);
      const box = globalThis.LabAiCopy.box({
        site: "Claim Structure Lab",
        url: shareUrl,
        question: viewObj.question,
        get: () => text,
      });
      aiMount.replaceChildren(box);
    }
  }

  function update(push) {
    const v = currentView();
    globalThis.LabUrlState.sync(FIELDS, v, { push });
    render(v);
  }

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    update(true);
  });
  leftSel.addEventListener("change", () => update(true));
  rightSel.addEventListener("change", () => update(true));
  if (swapBtn) {
    swapBtn.addEventListener("click", () => {
      const a = leftSel.value;
      leftSel.value = rightSel.value;
      rightSel.value = a;
      update(true);
    });
  }

  globalThis.LabUrlState.onBack(FIELDS, (v) => {
    applyForm(v);
    render(v);
  });

  const initial = globalThis.LabUrlState.read(FIELDS, location.search);
  applyForm(initial);
  globalThis.LabUrlState.sync(FIELDS, initial, { push: false });

  fetch("/data/claims.json")
    .then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json();
    })
    .then((list) => {
      byId = new Map(list.map((c) => [c.id, c]));
      render(currentView());
    })
    .catch(() => {
      mount.replaceChildren(el("p", { class: "error", role: "alert", text: "Could not load claim data. Reload the page or open individual claim pages." }));
    });
}

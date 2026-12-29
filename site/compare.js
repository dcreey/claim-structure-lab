// Claim Structure Lab — side-by-side comparison page (/compare/).
// Stores selected claim IDs (left, right) in URL query params via LabUrlState (lab rule 21).
// Mounts a LabAiCopy box for comparing the two chosen claims in the user's own AI (lab rule 22).
import {
  CATEGORY_LABELS,
  FALSIFIABILITY_LABELS,
  REVIEW_LABELS,
  SITE,
  SIZE_ORDER_LABELS,
  TRAITS,
  TRAIT_STATUS_LABELS,
  buildCompareView,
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
    return el(
      "div",
      { class: "compare-col" },
      el("p", { class: "help", text: label }),
      el("h3", {}, el("a", { href: `/claims/${claim.id}/`, text: claim.title })),
      el(
        "div",
        { class: "badge-row" },
        el("span", { class: `badge cat-${claim.category}`, text: CATEGORY_LABELS[claim.category] }),
        el("span", { class: `badge rev-${claim.review_status}`, text: REVIEW_LABELS[claim.review_status] })
      ),
      el("p", { text: claim.core_claim }),
      el(
        "dl",
        { class: "facts" },
        el("dt", { text: "Falsifiability" }),
        el("dd", { text: `${FALSIFIABILITY_LABELS[claim.structure.falsifiability.level]} — ${claim.structure.falsifiability.what_could_disprove}` }),
        el("dt", { text: "Conspiracy size" }),
        el("dd", { text: `${claim.structure.conspiracy_size.estimate_label} (${SIZE_ORDER_LABELS[claim.structure.conspiracy_size.order_of_magnitude]})` }),
        el("dt", { text: "Unproven steps" }),
        el("dd", { text: claim.structure.unproven_steps.summary })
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
          el("th", { scope: "row" }, el("span", { class: "trait-letter", text: t.letter }), t.name),
          el(
            "td",
            {},
            el("span", { class: `badge st-${l.status}`, text: TRAIT_STATUS_LABELS[l.status] }),
            el("p", { class: "help", text: l.evidence || l.explanation })
          ),
          el(
            "td",
            {},
            el("span", { class: `badge st-${r.status}`, text: TRAIT_STATUS_LABELS[r.status] }),
            el("p", { class: "help", text: r.evidence || r.explanation })
          )
        )
      );
    }

    const table = el(
      "div",
      { class: "table-wrap" },
      el(
        "table",
        {},
        el(
          "thead",
          {},
          el(
            "tr",
            {},
            el("th", { scope: "col", text: "CONSPIR trait (individual)" }),
            el("th", { scope: "col", text: left.title }),
            el("th", { scope: "col", text: right.title })
          )
        ),
        tbody
      )
    );

    mount.replaceChildren(
      el("div", { class: "compare-grid" }, renderCol(left, "Claim A"), renderCol(right, "Claim B")),
      el("h2", { text: "Seven CONSPIR traits side by side (no total score)" }),
      el("p", { class: "help", text: "Each trait is shown on its own with its grounded explanation or evidence. Do not add traits up into a score or verdict." }),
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

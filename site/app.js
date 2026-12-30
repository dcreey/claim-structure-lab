// Claim Structure Lab — home page browse & filter controller.
// Keeps non-personal filter selections (category, trait, status, q) in the URL via LabUrlState (lab rule 21).
// Mounts a LabAiCopy box for the current filtered view (lab rule 22).
import { SITE, TRAITS, buildBrowseView } from "/prompt-builder.js";

const $ = (sel, root = document) => root.querySelector(sel);
const form = $("#filters");
const catEl = $("#category");
const traitEl = $("#trait");
const statusEl = $("#status");
const qEl = $("#q");
const countEl = $("#count");
const listEl = $("#claim-list");
const emptyEl = $("#empty-state");
const resetBtn = $("#reset-filters");
const clearBtn = $("#clear-filters");
const aiMount = $("#browse-ai");

if (form && listEl) {
  const FIELDS = {
    category: { type: "enum", values: [...catEl.options].map((o) => o.value), default: "" },
    trait: { type: "enum", values: ["", ...TRAITS.map((t) => t.key)], default: "" },
    status: { type: "enum", values: ["", "ai-drafted", "human-checked", "inter-rater-tested"], default: "" },
    q: { type: "string", default: "", max: 120 },
  };

  const cards = [...listEl.querySelectorAll("li.claim-card")];
  let claimsData = null;
  let aiBox = null;

  function applyForm(v) {
    catEl.value = v.category;
    traitEl.value = v.trait;
    statusEl.value = v.status;
    qEl.value = v.q;
  }

  function currentView() {
    return {
      category: catEl.value,
      trait: traitEl.value,
      status: statusEl.value,
      q: qEl.value.trim(),
    };
  }

  function matchesCard(card, v) {
    if (v.category && card.dataset.category !== v.category) return false;
    if (v.status && card.dataset.review !== v.status) return false;
    if (v.trait) {
      const marked = (card.dataset.markedTraits || "").split(" ").filter(Boolean);
      if (!marked.includes(v.trait)) return false;
    }
    if (v.q) {
      const hay = card.dataset.search || "";
      const words = v.q.toLowerCase().split(/\s+/).filter(Boolean);
      if (!words.every((w) => hay.includes(w))) return false;
    }
    return true;
  }

  function updateAiBox(v, visibleIds) {
    if (!aiMount || !claimsData || !globalThis.LabAiCopy) return;
    const subset = claimsData.filter((c) => visibleIds.has(c.id));
    const shareUrl = `${SITE}/${globalThis.LabUrlState.query(FIELDS, v)}`;
    const viewObj = buildBrowseView(subset, v, shareUrl);
    const text = globalThis.LabAiCopy.build(viewObj);
    if (!aiBox) {
      aiBox = globalThis.LabAiCopy.box({
        site: "Claim Structure Lab",
        url: shareUrl,
        question: viewObj.question,
        get: () => text,
      });
      aiMount.replaceChildren(aiBox);
    } else {
      aiBox.update(text, false);
    }
  }

  function render(v) {
    const visibleIds = new Set();
    let provenCount = 0;
    let refutedCount = 0;
    for (const card of cards) {
      const show = matchesCard(card, v);
      card.hidden = !show;
      if (show) {
        visibleIds.add(card.dataset.id);
        if (card.dataset.category === "proven_conspiracy") provenCount++;
        else if (card.dataset.category === "refuted_by_evidence") refutedCount++;
      }
    }
    const total = visibleIds.size;
    countEl.textContent = `Showing ${total} of ${cards.length} claims (${provenCount} real historical cover-ups, ${refutedCount} refuted by evidence).`;
    if (emptyEl) emptyEl.hidden = total > 0;
    if (clearBtn) clearBtn.hidden = !(v.category || v.trait || v.status || v.q);
    updateAiBox(v, visibleIds);
  }

  function onChange(push) {
    const v = currentView();
    globalThis.LabUrlState.sync(FIELDS, v, { push });
    render(v);
  }

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    onChange(true);
  });
  catEl.addEventListener("change", () => onChange(true));
  traitEl.addEventListener("change", () => onChange(true));
  statusEl.addEventListener("change", () => onChange(true));
  qEl.addEventListener("input", () => onChange(false));
  const doReset = () => {
    const def = { category: "", trait: "", status: "", q: "" };
    applyForm(def);
    globalThis.LabUrlState.sync(FIELDS, def, { push: true });
    render(def);
  };
  if (resetBtn) resetBtn.addEventListener("click", doReset);
  if (clearBtn) clearBtn.addEventListener("click", doReset);

  globalThis.LabUrlState.onBack(FIELDS, (v) => {
    applyForm(v);
    render(v);
  });

  const initial = globalThis.LabUrlState.read(FIELDS, location.search);
  applyForm(initial);
  globalThis.LabUrlState.sync(FIELDS, initial, { push: false });
  render(initial);

  fetch("/data/claims.json")
    .then((r) => (r.ok ? r.json() : null))
    .then((data) => {
      if (!data) return;
      claimsData = data;
      render(currentView());
    })
    .catch(() => {});
}

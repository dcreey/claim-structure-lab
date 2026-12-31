// Home page browse & filter controller with URL state (rule 21) and LabAiCopy (rule 22).
import { SITE, TRAITS, buildBrowseView } from "/prompt-builder.js";

const $ = (sel) => document.querySelector(sel);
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
  let lastShareUrl = null;

  function applyForm(v) {
    catEl.value = v.category;
    traitEl.value = v.trait;
    statusEl.value = v.status;
    qEl.value = v.q;
  }

  const currentView = () => ({
    category: catEl.value,
    trait: traitEl.value,
    status: statusEl.value,
    q: qEl.value.trim(),
  });

  function matchesCard(card, v) {
    if (v.category && card.dataset.category !== v.category) return false;
    if (v.status && card.dataset.review !== v.status) return false;
    if (v.trait && !(card.dataset.markedTraits || "").split(" ").includes(v.trait)) return false;
    if (v.q) {
      const hay = card.dataset.search || "";
      if (!v.q.toLowerCase().split(/\s+/).every((w) => hay.includes(w))) return false;
    }
    return true;
  }

  function updateAiBox(v, visibleIds) {
    if (!aiMount || !claimsData || !globalThis.LabAiCopy) return;
    const shareUrl = `${SITE}/${globalThis.LabUrlState.query(FIELDS, v)}`;
    if (shareUrl === lastShareUrl) return;
    lastShareUrl = shareUrl;
    const viewObj = buildBrowseView(
      claimsData.filter((c) => visibleIds.has(c.id)),
      v,
      shareUrl
    );
    const box = globalThis.LabAiCopy.box({
      site: "Claim Structure Lab",
      url: shareUrl,
      question: viewObj.question,
    });
    box.update(globalThis.LabAiCopy.build(viewObj), false);
    aiMount.replaceChildren(box);
  }

  function render(v) {
    const visibleIds = new Set();
    let provenCount = 0;
    let refutedCount = 0;
    let openCount = 0;
    for (const card of cards) {
      const show = matchesCard(card, v);
      card.hidden = !show;
      if (!show) continue;
      visibleIds.add(card.dataset.id);
      if (card.dataset.category === "proven_conspiracy") provenCount++;
      else if (card.dataset.category === "refuted_by_evidence") refutedCount++;
      else if (card.dataset.category === "unproven_or_untestable") openCount++;
    }
    const total = visibleIds.size;
    const openPart = openCount ? `, ${openCount} unproven or untestable` : "";
    countEl.textContent = `Showing ${total} of ${cards.length} claims (${provenCount} real historical cover-ups, ${refutedCount} refuted by evidence${openPart}).`;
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
  for (const el of [catEl, traitEl, statusEl]) el.addEventListener("change", () => onChange(true));
  qEl.addEventListener("input", () => onChange(false));

  const doReset = () => {
    const def = { category: "", trait: "", status: "", q: "" };
    applyForm(def);
    globalThis.LabUrlState.sync(FIELDS, def, { push: true });
    render(def);
  };
  resetBtn?.addEventListener("click", doReset);
  clearBtn?.addEventListener("click", doReset);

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

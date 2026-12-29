// Claim Structure Lab — per-claim page "Copy for AI" mount (/claims/<id>/).
import { SITE, buildClaimView } from "/prompt-builder.js";

const mount = document.getElementById("claim-ai-box");
if (mount && globalThis.LabAiCopy) {
  const id = mount.dataset.claimId;
  if (id) {
    fetch(`/data/claims/${id}.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then((claim) => {
        if (!claim) return;
        const shareUrl = `${SITE}/claims/${claim.id}/`;
        const view = buildClaimView(claim, shareUrl);
        const text = globalThis.LabAiCopy.build(view);
        const box = globalThis.LabAiCopy.box({
          site: "Claim Structure Lab",
          url: shareUrl,
          question: view.question,
          get: () => text,
        });
        mount.replaceChildren(box);
      })
      .catch(() => {});
  }
}

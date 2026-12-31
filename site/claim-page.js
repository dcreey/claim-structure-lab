// Per-claim page "Copy for AI" mount (/claims/<id>/).
import { SITE, buildClaimView } from "/prompt-builder.js";

const mount = document.getElementById("claim-ai-box");
const id = mount?.dataset.claimId;
if (id && globalThis.LabAiCopy) {
  fetch(`/data/claims/${encodeURIComponent(id)}.json`)
    .then((r) => (r.ok ? r.json() : null))
    .then((claim) => {
      if (!claim) return;
      const shareUrl = `${SITE}/claims/${claim.id}/`;
      const view = buildClaimView(claim, shareUrl);
      const box = globalThis.LabAiCopy.box({
        site: "Claim Structure Lab",
        url: shareUrl,
        question: view.question,
      });
      box.update(globalThis.LabAiCopy.build(view), false);
      mount.replaceChildren(box);
    })
    .catch(() => {});
}

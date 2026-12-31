// /analyze/: pasted text stays in browser memory and never enters URLs or outbound links (rules 21 & 22).
import { SITE, buildAnalyzePrompt } from "/prompt-builder.js";

const $ = (sel) => document.querySelector(sel);
const claimInput = $("#claim-text");
const contextInput = $("#context-text");
const stepsBox = $("#opt-steps");
const compareBox = $("#opt-compare");
const clearBtn = $("#clear-claim");
const mount = $("#analyze-ai");

if (claimInput && mount && globalThis.LabAiCopy) {
  const currentState = () => ({
    claimText: claimInput.value,
    contextText: contextInput?.value || "",
    includeUnprovenSteps: stepsBox?.checked ?? true,
    includeComparison: compareBox?.checked ?? true,
  });

  // Omit `get` so Copy / <details> toggle cannot reset `personal` back to false in LabAiCopy.
  const box = globalThis.LabAiCopy.box({
    site: "Claim Structure Lab",
    url: `${SITE}/analyze/`,
    short:
      "I've copied a question from Claim Structure Lab that asks you to check a claim against the evidence. I will paste it in my next message. Wait for it, then follow it.",
    strings: {
      copy: "Copy the question",
      noteCopyFirst:
        "Your pasted claim stays off URLs and links: clicking an Ask link copies the prompt to your clipboard first—paste it into the chat.",
    },
  });
  mount.replaceChildren(box);

  function refresh() {
    const st = currentState();
    box.update(buildAnalyzePrompt(st), Boolean(st.claimText.trim() || st.contextText.trim()));
  }

  for (const [el, evt] of [
    [claimInput, "input"],
    [contextInput, "input"],
    [stepsBox, "change"],
    [compareBox, "change"],
  ]) {
    el?.addEventListener(evt, refresh);
  }
  clearBtn?.addEventListener("click", () => {
    claimInput.value = "";
    if (contextInput) contextInput.value = "";
    refresh();
    claimInput.focus();
  });

  refresh();
}

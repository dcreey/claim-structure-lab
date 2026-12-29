// Claim Structure Lab — "Analyze a claim with your AI" (/analyze/).
// PRIVACY (lab rules 21 & 22): Anything the visitor pastes stays strictly in browser memory.
// It is NEVER placed in the page URL, NEVER saved to storage, and NEVER put into an outbound AI link query string
// (we pass isPersonal=true to LabAiCopy.box whenever user text is present so Ask links copy-first instead).
import { SITE, buildAnalyzePrompt } from "/prompt-builder.js";

const $ = (sel, root = document) => root.querySelector(sel);
const claimInput = $("#claim-text");
const contextInput = $("#context-text");
const stepsBox = $("#opt-steps");
const compareBox = $("#opt-compare");
const clearBtn = $("#clear-claim");
const mount = $("#analyze-ai");

if (claimInput && mount && globalThis.LabAiCopy) {
  function currentState() {
    return {
      claimText: claimInput.value,
      contextText: contextInput ? contextInput.value : "",
      includeUnprovenSteps: stepsBox ? stepsBox.checked : true,
      includeComparison: compareBox ? compareBox.checked : true,
    };
  }

  function hasUserInput(st) {
    return Boolean(st.claimText.trim() || st.contextText.trim());
  }

  const box = globalThis.LabAiCopy.box({
    site: "Claim Structure Lab",
    url: `${SITE}/analyze/`,
    short:
      "I've copied a Claim Structure Lab prompt to analyze a claim using the seven CONSPIR traits (each on its own, no total score or true/false verdict), falsifiability, conspiracy size, and unproven steps. I will paste it in my next message—wait for it, then follow the rubric.",
    strings: {
      copy: "Copy analysis prompt",
      noteCopyFirst:
        "Your pasted claim stays off URLs and links: clicking an Ask link copies the prompt to your clipboard first—paste it into the chat.",
    },
    get: () => buildAnalyzePrompt(currentState()),
  });
  mount.replaceChildren(box);

  function refresh() {
    const st = currentState();
    const text = buildAnalyzePrompt(st);
    // Always mark personal=true when the user typed anything so pasted text never enters an outbound URL.
    box.update(text, hasUserInput(st));
  }

  claimInput.addEventListener("input", refresh);
  if (contextInput) contextInput.addEventListener("input", refresh);
  if (stepsBox) stepsBox.addEventListener("change", refresh);
  if (compareBox) compareBox.addEventListener("change", refresh);
  if (clearBtn) {
    clearBtn.addEventListener("click", () => {
      claimInput.value = "";
      if (contextInput) contextInput.value = "";
      refresh();
      claimInput.focus();
    });
  }

  refresh();
}

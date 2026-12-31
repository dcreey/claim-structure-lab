# Claim Structure Lab

A static website, open dataset, and inter-rater coding kit for comparing how claims are argued—placing documented historical conspiracies beside theories refuted by evidence using the seven CONSPIR traits from *The Conspiracy Theory Handbook* (Lewandowsky & Cook) plus falsifiability, conspiracy size, and unproven steps stacked.

## Core design constraints (never break these)

- **No total score, and no verdict from the traits.** Each of the seven CONSPIR traits is shown on its own. Never sum traits into a score, count-as-verdict, or truth rating.
- **Evidence first.** The site asks "What evidence exposed real cover-ups, and does this claim have any?" Every claim's `evidence` comes first on its page. The handbook's page 10 warning (`HANDBOOK_QUOTE`) stays on the home, compare, analyze and claim pages: the argument patterns can't tell real cover-ups from theories.
- **Every entry shows its date** (lab rule 38). Set `last_checked` and `checked_by` only when every cited source was opened and says what the entry says; otherwise both are `null` and the site shows "Not checked yet". The test `every entry shows its date` covers every place an entry appears.
- **Say when evidence refutes a claim.** Its `category` is then `refuted_by_evidence`, and `refuted_by` gives the evidence and its source. The label comes from the source, never from the traits. Don't call a refuted claim "unproven" or "untestable".
- **Every marked trait requires published evidence.** Any trait with `status: "marked"` MUST cite at least one source in `sources` and provide a grounded quote or cited passage (`evidence`). Enforced by `data/schema/claim.schema.json` and `node tools/validate-claims.mjs`.
- **Be honest about review status.** Never mark an entry `human-checked` or `inter-rater-tested` until people have actually reviewed or independently coded it. AI-drafted entries stay `review_status: "ai-drafted"`.
- **Keep pasted claims client-side.** On `/analyze/`, any claim a visitor pastes stays in browser memory, never enters the URL, and is sent to external AI links only via copy-first (`personal: true` in `LabAiCopy`), never in link query strings.

## Key paths

- `data/schema/claim.schema.json`: JSON Schema (2020-12) for claim entries.
- `data/claims/*.json`: Individual claim entries, validated by `node tools/validate-claims.mjs`.
- `docs/RUBRIC.md` and `docs/INTER-RATER.md`: Coding rubric and blinded multi-rater agreement protocol.
- `tools/check-agreement.mjs`: Zero-dependency CLI computing per-trait percent agreement, Cohen's kappa (2 raters), and Fleiss' kappa (2+ raters).
- `site/`: Static scripts (`app.js`, `compare.js`, `analyze.js`, `claim-page.js`, `prompt-builder.js`), `style.css`, and vendored lab kit scripts in `site/vendor/` (`ai-copy.js`, `url-state.js`). Never hand-edit `site/vendor/`—re-vendor with `tools/vendor-kit.mjs`.
- `tools/build-site.mjs` and `build.sh`: Generate `dist/` (browse/filter home, `/compare/`, `/analyze/`, `/claims/<id>/`, `/rubric/`, `/data/`, `/about/`, open data downloads, `sitemap.xml`, `llms.txt`).
- Test and verify with `npm run check && npm run validate && npm test && sh build.sh && npm run smoke`.

<!-- lab-rules:start -->
## Useful AI Lab rules

This repository is part of the Useful AI Lab (usefulailab.org). The full rules are docs/lab-rules.md in github.com/dcreey/useful-ai-lab; read them before changing this repo. The ones never to break:

- No running cost: no paid servers, no paid or metered APIs (AI included).
- No tracking, ads or third-party scripts.
- No secrets in the repo, ever.
- Pin everything: actions by commit SHA, dependencies in a lock file, tools by version.
- Nothing personal in a URL or link.
- Show unknown as unknown (rule 37); keep code, comments and text concise (rule 39).
- Commit freely; push to main only when the owner says so (main is live).
<!-- lab-rules:end -->

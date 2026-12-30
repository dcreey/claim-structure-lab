# Claim Structure Lab

**What evidence exposed real cover-ups, and does this claim have any?**

Each claim starts with its evidence: documents, court cases, investigations and whistleblowers, with dates and sources. The site also marks seven argument patterns, but [the handbook they come from](https://skepticalscience.com/docs/ConspiracyTheoryHandbook.pdf) says on page 10 that they are "not a productive way to uncover actual conspiracies". They can't tell the proven cases from the theories here.

Part of the [Useful AI Lab](https://usefulailab.org) — see the plain-language project page at [https://usefulailab.org/projects/claim-structure-lab](https://usefulailab.org/projects/claim-structure-lab).

## What it costs

**$0 to run.** Claim Structure Lab is a static website and open dataset hosted on Cloudflare's free plan with zero runtime dependencies, no server, no paid or metered APIs, no tracking, and no AI running on the site. Any AI you use to examine a claim of your own is your own assistant (Claude, ChatGPT, Grok, or Perplexity), using a prompt built locally in your browser.

## What this repository contains

- **Open claim schema & dataset** (`data/schema/claim.schema.json`, `data/claims/*.json`):
  10 initial entries placing documented historical conspiracies (Watergate, Tuskegee Syphilis Study, CIA Project MKUltra, FBI COINTELPRO, Tobacco Industry Disinformation) beside theories refuted by evidence (Apollo Moon Landing Hoax, Chemtrails, Flat Earth, 5G Causes COVID-19, Climate Change Hoax).
  - Models the **7 CONSPIR traits** from *The Conspiracy Theory Handbook* (Stephan Lewandowsky & John Cook, 2020): Contradictory, Overriding suspicion, Nefarious intent, Something must be wrong, Persecuted victim, Immune to evidence, and Re-interpreting randomness.
  - Captures three structural properties: **falsifiability** (what could disprove it), **conspiracy size** (how many people would have to keep the secret), and **unproven steps stacked**.
  - **No total score:** every trait is shown on its own and never decides whether a claim is true, because a total reads like a verdict, a true claim can be argued badly, and a false claim can be argued well. A claim the evidence refutes is labeled that way, with the source (`refuted_by`).
  - **Evidence required:** every marked trait cites published sources and a grounded quote or passage.
  - **Honest review status:** all initial entries are explicitly labeled `ai-drafted` until people check them (`human-checked`) and complete independent multi-rater coding (`inter-rater-tested`).
- **Inter-rater rubric & agreement CLI** (`docs/RUBRIC.md`, `docs/INTER-RATER.md`, `tools/check-agreement.mjs`):
  A coding guide and zero-dependency Node CLI that computes per-trait percent agreement, Cohen's kappa (2 raters), and Fleiss' kappa (2+ raters) from independent rater JSON files.
- **Static website** (`site/`, `tools/build-site.mjs`, `build.sh` → `dist/`):
  - Browse and filter claims by category, individual CONSPIR trait, review status, or search text (state stored in URL query parameters).
  - Compare any two claims side-by-side (`/compare/`).
  - Paste a claim of your own on `/analyze/` to get a prompt that asks your own AI assistant what the evidence says, whether independent sources confirm or refute it, and how it is argued (stays on your device; never placed in URLs or links).
  - Download the full open dataset as `/data/claims.json`, `/data/claims.csv`, or `/data/claim.schema.json`.

## Running locally

Requires Node.js 22+ (zero npm dependencies to install):

```sh
# Syntax checks
npm run check

# Validate all claim JSON files against the schema and evidence rules
npm run validate

# Run unit tests (schema, agreement math, prompt builder, built site checks)
npm test

# Build the static site into dist/
sh build.sh

# Run browser smoke tests (requires Google Chrome)
npm run smoke
```

### Measuring inter-rater agreement

```sh
node tools/check-agreement.mjs path/to/rater-a.json path/to/rater-b.json
# Add --json for machine-readable output
node tools/check-agreement.mjs --json rater-a.json rater-b.json rater-c.json
```

See [docs/RUBRIC.md](docs/RUBRIC.md) and [docs/INTER-RATER.md](docs/INTER-RATER.md) for the coding rules and rater file format.

## Licenses

- Code, tools, and website: **MIT License** (see [LICENSE](LICENSE)).
- Curated claim dataset (`data/claims/`): **CC BY 4.0** (Creative Commons Attribution 4.0 International).

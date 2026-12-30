# Testing whether people mark claims the same way

("Inter-rater agreement" means how often different people give the same mark.)

The first real scientific test of Claim Structure Lab is whether **different people coding the same claims independently mark them the same way** using [RUBRIC.md](RUBRIC.md).

Until at least two independent human raters complete this protocol and their agreement is measured, every entry in `data/claims/` remains marked `review_status: "ai-drafted"` (or `"human-checked"` after single-person source verification).

## Step-by-step protocol

1. **Blind the coding sheet.** Give each rater the claim `id`, `title`, `core_claim`, `summary`, and the list of published `sources`—**without** showing them existing trait marks or another rater's labels.
2. **Read the rubric first.** Each rater reads [RUBRIC.md](RUBRIC.md) before coding.
3. **Code independently.** Each rater creates their own JSON file recording their labels (`"marked"`, `"not_marked"`, or `"unclear"`) for each of the seven CONSPIR traits (and optionally `falsifiability` and `conspiracy_size_order`) on each claim.
4. **Run the agreement check:**
   ```sh
   node tools/check-agreement.mjs rater-a.json rater-b.json
   # Works with 3+ raters too:
   node tools/check-agreement.mjs rater-a.json rater-b.json rater-c.json
   # Machine-readable JSON output:
   node tools/check-agreement.mjs --json rater-a.json rater-b.json
   ```
5. **Inspect disagreements and tighten the rubric.** Any trait with low agreement (or frequent `unclear` divergences) indicates a vague rubric boundary—not necessarily a bad rater. Discuss disagreements, clarify [RUBRIC.md](RUBRIC.md), and run a second round on a fresh set of claims.

## Rater JSON file format

Each rater submits one JSON file with this minimal structure:

```json
{
  "rater_id": "rater-a",
  "date": "2027-01-15",
  "ratings": {
    "watergate-cover-up": {
      "traits": {
        "contradictory": "not_marked",
        "overriding_suspicion": "not_marked",
        "nefarious_intent": "not_marked",
        "something_must_be_wrong": "not_marked",
        "persecuted_victim": "not_marked",
        "immune_to_evidence": "not_marked",
        "reinterpreting_randomness": "not_marked"
      },
      "falsifiability": "falsifiable",
      "conspiracy_size_order": "tens"
    },
    "apollo-moon-landing-hoax": {
      "traits": {
        "contradictory": "marked",
        "overriding_suspicion": "marked",
        "nefarious_intent": "marked",
        "something_must_be_wrong": "marked",
        "persecuted_victim": "unclear",
        "immune_to_evidence": "marked",
        "reinterpreting_randomness": "marked"
      },
      "falsifiability": "falsifiable",
      "conspiracy_size_order": "hundreds_of_thousands_plus"
    }
  }
}
```

## Interpreting the output

`tools/check-agreement.mjs` reports **per-trait** statistics (never a single collapsed score across traits):

- **Percent agreement (`percent_agreement`):** Proportion of rater pairs that picked the exact same label across shared claims. Easy to read, but does not adjust for agreement by chance.
- **Unanimous agreement (`unanimous_agreement`):** Proportion of claims where every rater picked the exact same label.
- **Cohen's kappa (`cohens_kappa`):** Reported when there are exactly 2 raters; corrects observed agreement for chance agreement given each rater's own label frequencies.
- **Fleiss' kappa (`fleiss_kappa`):** Reported for 2 or more raters; generalizes chance-corrected agreement across any number of raters.
- **Prevalence & zero-variance note:** On a small sample where almost every claim gets the same label (for example, all 5 proven conspiracies marked `not_marked`), expected chance agreement `p_e` approaches `1.0`, making kappa unstable or undefined (`null`) even when percent agreement is 90–100%. Always read percent agreement alongside kappa and check the sample size `n`.

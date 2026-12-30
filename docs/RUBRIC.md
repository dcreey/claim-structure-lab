# Claim Structure Lab: how we mark claims

Words used here: a **rater** is a person who marks claims. **CONSPIR** is the handbook's name for seven argument patterns, after their first letters. **Falsifiable** means evidence could prove the claim wrong.

This rubric defines how raters independently code a claim on the **seven CONSPIR traits** from *The Conspiracy Theory Handbook* (Stephan Lewandowsky & John Cook, 2020) and on **three structural properties**: falsifiability, conspiracy size, and unproven steps.

## Core principles

1. **Code how the claim is argued, not whether it is true.** A true historical cover-up can be argued sloppily, and a false claim can be presented calmly. Do not let your belief about the truth of a claim dictate every trait.
2. **Never compute a total score or verdict.** Every trait is evaluated and shown on its own. Do not add traits up or treat a count of marked traits as a "conspiracy score."
3. **Require published evidence for every `marked` trait.** Do not mark a trait from memory or hunch. Every `marked` rating must point to a concrete quote or documented argument pattern in a published source (primary record, investigative report, peer-reviewed analysis, or handbook).
4. **Use `unclear` honestly.** If published sources do not show clearly whether a trait appears in mainstream versions of the claim—or if different prominent versions of the claim disagree sharply—code `unclear` instead of guessing.

---

## Coding labels for each CONSPIR trait

| Label | When to use it |
|---|---|
| `marked` | Published sources document this reasoning pattern as a recurring feature of how the claim is argued. Requires a quote or cited passage (`evidence`) plus at least one `source_ids` reference. |
| `not_marked` | Published accounts of how the claim was investigated or argued do not exhibit this pattern (e.g., investigators followed falsifiable evidence trails, updated when counter-evidence appeared, or relied on narrow documented facts). |
| `unclear` | Available sources are insufficient to tell, or the trait appears only in fringe offshoots rather than the main way the claim is argued. |

---

## The Seven CONSPIR Traits

### 1. `contradictory` — Contradictory
- **Definition (Lewandowsky & Cook, 2020):** Proponents simultaneously hold or endorse mutually incompatible sub-claims about the alleged plot (for example, arguing that an event never happened while also arguing that a specific actor caused it).
- **Mark `marked` when:** Documented arguments for the claim routinely pair incompatible premises (e.g., "the virus doesn't exist and symptoms are 5G radiation" alongside "5G weakens immunity to a bioweapon virus"; or "Earth isn't warming" alongside "warming is natural and beneficial").
- **Mark `not_marked` when:** The argument maintains an internally consistent factual account that updates or discards hypotheses when contradicted by evidence.
- **Borderline rule:** Simple disagreement between *early* and *later* investigative hypotheses (when the earlier hypothesis is explicitly abandoned after new evidence arrives) is **not** `contradictory`. The trait applies when incompatible explanations are held together or deployed interchangeably to protect the overarching conclusion.

### 2. `overriding_suspicion` — Overriding suspicion
- **Definition:** Extreme, blanket distrust of official or institutional accounts—treating the mere fact that an institution, regulator, or scientific body endorses a statement as sufficient reason to dismiss it.
- **Mark `marked` when:** Proponents reject independent official, academic, or international evidence across the board solely because it comes from institutions, without engaging the underlying methods or records.
- **Mark `not_marked` when:** Skepticism is targeted at specific documented actions, memos, or discrepancies, while still relying on verifiable records, courts, hearings, FOIA releases, or independent corroboration.
- **Borderline rule:** Healthy skepticism toward a government agency or corporation with a documented conflict of interest is **not** `overriding_suspicion` if the claim still accepts verifiable public records, audits, or sworn testimony as valid evidence.

### 3. `nefarious_intent` — Nefarious intent
- **Definition:** The motives of the alleged conspirators are invariably assumed to be purely malevolent (e.g., mass poisoning, total mind control, global enslavement), ruling out ordinary self-interest, bureaucratic inertia, cover-ups of embarrassment, or incompetence.
- **Mark `marked` when:** The claim attributes sweeping, purely sinister motives to a vast group of people (scientists, pilots, telecom engineers, space-agency staff) without documentary proof of such motives.
- **Mark `not_marked` when:** Alleged motives are specific, mundane, or documented in internal records (e.g., winning an election, hiding legal liability, protecting cigarette sales, or documented Cold War intelligence goals).
- **Borderline rule:** Real conspiracies can involve genuinely harmful or unethical acts (such as Tuskegee or MKUltra). Do **not** mark `nefarious_intent` merely because real harm occurred; mark it when sweeping malevolent intent is *assumed as an unstated premise* rather than shown in records.

### 4. `something_must_be_wrong` — Something must be wrong
- **Definition:** Even if individual pieces of evidence or specific sub-arguments are abandoned or refuted, the proponent insists the overarching conclusion ("the official story must be false") remains intact.
- **Mark `marked` when:** Published analyses show proponents shifting rapidly from one refuted sub-claim to another (e.g., "no stars in Apollo photos" → "waving flag" → "Van Allen belts") while never revising the core conclusion.
- **Mark `not_marked` when:** The claim rises or falls on specific testable facts, and investigators explicitly tie their conclusion to whether those facts hold up.

### 5. `persecuted_victim` — Persecuted victim
- **Definition:** Proponents frame themselves simultaneously as heroic truth-tellers and as victims of organized persecution by powerful forces, treating criticism, fact-checking, or peer review as proof of suppression.
- **Mark `marked` when:** Published sources document proponents portraying scientific critique, moderation, or skepticism as coordinated silencing that validates their claim.
- **Mark `not_marked` when:** Whistleblowers or investigators document concrete, verifiable retaliation (e.g., firing or surveillance proven in records) without treating ordinary disagreement or evidentiary pushback as automatic proof of the claim.
- **Borderline rule:** Distinguish *documented retaliation against a real whistleblower* (a verifiable fact) from *rhetorical self-victimization* (treating ordinary skepticism or peer review as persecution).

### 6. `immune_to_evidence` — Immune to evidence
- **Definition:** Self-sealing reasoning: counter-evidence is re-interpreted as further proof of the conspiracy (e.g., lack of evidence proves how thorough the cover-up is; independent verification proves the verifiers are in on it).
- **Mark `marked` when:** Proponents systematically explain away disconfirming observations or independent measurements as fabricated, planted, or part of the cover-up.
- **Mark `not_marked` when:** Investigators specify concrete evidence that would settle the question and accept documentary or physical findings when produced.

### 7. `reinterpreting_randomness` — Re-interpreting randomness
- **Definition:** Nothing happens by coincidence; ordinary noise, normal physical artifacts, timing coincidences, or routine errors are woven into an intentional sinister pattern.
- **Mark `marked` when:** The claim relies heavily on interpreting ordinary physical phenomena or coincidences (contrail persistence in humid air, shadow angles on uneven lunar terrain, simultaneous 5G rollout and virus emergence) as deliberate hidden signals.
- **Mark `not_marked` when:** The argument relies on deliberate records, payment trails, memos, or corroborated actions rather than pattern-finding in unrelated noise.

---

## Structural Properties

In addition to the seven CONSPIR traits, raters code three structural properties:

### A. `falsifiability`
Rate the claim, not the people who believe it. A claim that evidence has already refuted was testable, however believers react. (Their reaction belongs under `immune_to_evidence`.)
- `falsifiable`: Clear, realistic evidence exists (or existed when the claim was first made) that could disprove the claim.
- `partly_falsifiable`: The main parts can be tested, but some part can't be, such as "no secret program exists anywhere".
- `unfalsifiable`: No realistic observation or record could show the claim to be wrong.

### B. `conspiracy_size` (`order_of_magnitude`)
Estimate how many people would have to know about and actively maintain the secret if the core claim were true (not counting unwitting bystanders):
- `tens`: Roughly 10–99 people (e.g., an inner executive circle or small covert unit).
- `hundreds`: Roughly 100–999 people (e.g., a specialized program across several offices or institutions).
- `thousands`: Roughly 1,000–9,999 people.
- `tens_of_thousands`: Roughly 10,000–99,999 people.
- `hundreds_of_thousands_plus`: 100,000+ people across independent organizations or rival nations.
- `unknown`: No cited source gives a count. Use this instead of guessing.

### C. `unproven_steps`
List the chain of premises required for the core claim to hold, marking each step individually as `documented`, `disputed`, `unproven` or `refuted` with a source citation. Use `refuted` only when the cited source gives evidence against the step. Showing the chain explicitly lets a reader see where documented evidence stops and where stacked assumptions begin.

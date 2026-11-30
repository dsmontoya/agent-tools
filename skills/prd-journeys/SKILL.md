---
name: prd-journeys
description: |
  Use to decide which PRD capabilities deserve end-to-end test coverage.
  Extracts every capability section from the corpus with the priority the
  PRD already assigned it, then classifies each one as carrying a journey,
  carrying none, or awaiting an interface — and writes a journeys.yaml the
  engineering repository consumes. Triggers: /prd-journeys, "extract the
  journeys from the PRD", "which capabilities need e2e coverage", "what
  should we test end to end", "is this a critical journey", "classify
  journeys". Read-only over the corpus — it writes journeys.yaml and never
  edits a PRD.
license: Apache-2.0
metadata:
  author: daniel
---

# prd-journeys — What the Browser Must Prove

A PRD says what the product should do. An end-to-end suite says what a browser proves. This skill is the join: it turns capability sections into a classified list, so that "this capability has no browser test" is always one of *decided* or *not yet asked*, and never ambiguous between them.

Read-only over the corpus. It writes `journeys.yaml`; it never edits a PRD.

## When to Use

| Signal | Skill |
|---|---|
| "Which capabilities need end-to-end coverage?" | **prd-journeys** |
| "Extract the journeys from the PRD" | **prd-journeys** |
| A capability just shipped — does it owe a test? | **prd-journeys** |
| A `pending` entry's interface has landed | **prd-journeys** |
| User wants one PRD's quality checked | `prd-verify` |
| User wants cross-PRD consistency | `prd-audit` |
| The PRD itself is wrong or incomplete | `prd-clarify` / `prd-propose` |

## The Definition Everything Turns On

**A journey is a path a user cannot work around.** Not "an important feature" — importance is what `**Priority:**` already records, and it answers a different question.

- **Priority** decides whether the thing gets built, and when. The product owns it.
- **Journey-ness** decides whether, once it exists, a browser must prove it. Engineering owns it.

They are different axes and they come apart in both directions. A catalog ingest job can be the most business-critical thing in a system and carry no journey, because no user walks through it. A `Low`-priority wishlist, once shipped, carries one, because there is no other way for a buyer to save a card.

## Three Questions

Ask them in order, per capability:

1. **Can the user get what they came for another way?** If yes it is a refinement, not a journey. An optional filter is a refinement; finding the thing at all is not.
2. **Would its failure be invisible to every other test lane?** This is what promotes a candidate. A rule enforced by the database already has a cheaper guard; a rule enforced only by a query someone has to remember to write does not.
3. **Is it about speed, caching, code structure, or one optional field?** Then it is not a journey, however true it is.

## The Set Is Flat

A journey carries **no priority of its own**. Once a capability is classified as carrying one, that journey is exactly as binding as every other — the suite covers it or it does not, and nothing downstream would read a rank.

The PRD's priority is still carried, and it is used for the opposite purpose: **ranking what carries no journey**. "This High-priority capability has no journey" is actionable. "This journey is High" is not.

## How to Run

```bash
# 1. Resolve the corpus and the template bundle
npx tsx ../prd/scripts/resolve-config.ts <repo-root>

# 2. Extract, merging anything already classified
npx tsx ../prd/scripts/list-journeys.ts <corpus-root> <bundle-dir> \
  --format yaml --merge journeys.yaml > journeys.next.yaml
```

The script reads the bundle's `capability` role to find which sections are capabilities. Where no bundle resolves it falls back to every numbered heading and reports `mode: numbered` — noisier, and worth telling the user, because context sections come along.

Then, for each entry still `undecided`, walk the three questions with the user and record the answer. Present them **grouped by priority, highest first**, so the most consequential undecided capabilities are answered while attention is fresh.

Write the result over `journeys.yaml` only once the user has confirmed the classifications.

## The Four Classifications

| Value | Meaning |
|---|---|
| `journey` | A path a user cannot work around. The suite must cover it. |
| `none` | No journey, and not expected to grow one. Record why in `reason`. |
| `pending` | User-facing, but no interface exists yet. **`reason` must name the surface whose arrival ends it.** |
| `undecided` | Nobody has answered yet. The extraction's starting state. |

A `pending` with no named trigger is an omission wearing a label — reject it and ask what has to ship. "Ends when the seller listing interface lands" is a stance; "not yet" is not.

## Handling the Report

- **`removed` entries** — the file classifies a capability the corpus no longer holds. Renumbering and deletion look identical from here, so ask which it was rather than guessing. A renumbered section needs the classification moved; a deleted one needs it dropped.
- **`mode: numbered`** — say so. The list includes context sections, and the user should know they are filtering noise rather than reading a capability list.
- **A capability you cannot classify** — because its PRD section is vague about what the user actually does — is a finding about the PRD, not about the journey. Report it and point at `prd-clarify`. Do not edit the PRD here.

## What This Skill Does NOT Do

- **Decide for the user.** The script reports; the classification is authored. A guessed list is one nobody trusts and everybody regenerates.
- **Edit any PRD.** Read-only over the corpus, always.
- **Write scenarios.** Candidate scenarios are the PRD's own rules bullets, carried for convenience. Turning one into a test title is authoring, and it belongs where the tests live.
- **Validate the consuming repository.** What a project does with `journeys.yaml` — declare requirements, generate tests, enforce in a hook — is that project's design, not this skill's.

## Shared References

Writing principles and corpus conventions live in [`../prd/references/REFERENCE.md`](../prd/references/REFERENCE.md). The extraction script lives at [`../prd/scripts/list-journeys.ts`](../prd/scripts/list-journeys.ts).

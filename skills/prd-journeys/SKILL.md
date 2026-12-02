---
name: prd-journeys
description: |
  Use to decide which product behavior an end-to-end suite must prove, and to
  write it down as journeys — ordered paths a user walks, each covering the PRD
  capabilities it exercises. Reads the PRD's narrative prose for the sequences
  and capabilities.yaml for the capability refs, then writes journeys.yaml for
  an engineering repository to check its browser tests against. Triggers:
  /prd-journeys, "which capabilities need e2e coverage", "what should we test
  end to end", "is this a critical journey", "add a journey", "regenerate
  journeys.yaml", "what does the browser have to prove". Read-only over the
  corpus — it writes journeys.yaml and never edits a PRD.
license: Apache-2.0
metadata:
  author: daniel
---

# prd-journeys — What the Browser Must Prove

A PRD says what the product should do. An end-to-end suite says what a browser
proves. This skill is the join, and it is the **only** place in the PRD family
where that judgment is recorded — [`prd-capabilities`](../prd-capabilities)
extracts and decides nothing.

End-to-end tests are expensive, so the set has to be small. It stays small
because a journey is a *path*, not a requirement: a corpus with 28 capabilities
and 75 derivable assertions needs about a dozen journeys. **Adding a requirement
must not add a browser test.**

Read-only over the corpus. It writes `journeys.yaml`; it never edits a PRD.

## The Definition Everything Turns On

**A journey is a path a user cannot work around.** Not "an important feature" —
importance is what `**Priority:**` already records, and it answers a different
question.

- **Priority** decides whether the thing gets built, and when. The product owns it.
- **Journey-ness** decides whether a user is blocked when it breaks.

They come apart in both directions. A `Low`-priority wishlist, once shipped, can
carry a journey because there is no other way to save a card. A business-critical
sync job can carry none, because nothing a user does runs through it.

**A delivery surface is irrelevant.** A CLI is a surface, an administrator
screen is a surface, an API is a surface. "It has no UI" is not a reason, and
neither is "it is not built yet" — a PRD describes unbuilt product, and its
requirements are as derivable as any other's.

## Three Questions

Per capability, in order:

1. **Can the user get what they came for another way?** If yes it is a
   refinement, not a journey. An optional filter is a refinement; finding the
   thing at all is not.
2. **Would its failure be invisible to every other test lane?** This is what
   promotes a candidate. A rule the database enforces already has a cheaper
   guard; a rule enforced only by a query someone has to remember to write
   does not.
3. **Is it about speed, caching, code structure, or one optional field?** Then
   it is not a journey, however true it is.

## The Shape of a Journey

```yaml
journeys:
  - id: "list-a-damaged-card"
    actors: ["seller"]
    goal: "Publish an offer for a card in Damaged condition"
    steps:
      - "Configure a shipping method and a payment method"
      - "Search the catalog for the card and pick its Product"
      - "Set the condition to Damaged, with a price and a quantity"
      - "Attempt to publish, and be refused for want of an image"
      - "Attach a photo and publish"
      - "Find the offer live in the inventory dashboard"
    covers:
      - "marketplace.md#6.1.1"
      - "marketplace.md#6.1.2"
      - "marketplace.md#6.1.4"
```

Five fields, each with a job:

| Field | Job |
|---|---|
| `id` | Identity across rewording, so a reworded goal is not read as a delete plus an add. |
| `actors` | Who walks it. Corpus personas plus `anonymous`. |
| `goal` | **The test's title** — the join between this file and the suite. |
| `steps` | The path, as ordered actions. |
| `covers` | Which capabilities it exercises. Coverage, not provenance. |

There is **no verdict field**, because the journey is the verdict. There is no
`outcome` field either: in every case tried it restated the goal or one of the
steps.

## Steps Are Prose, Not Scenario References

This is the mistake worth not repeating. Pointing steps at individual PRD rules
does not work, because **a PRD's rules bullets are assertions and assertions
cannot be sequenced**:

- *Alternatives.* "A set shows its published name with its code" and "a set with
  no published name shows its code alone" are mutually exclusive branches
  needing different fixtures, not consecutive steps.
- *Conflicting preconditions.* "A Damaged offer cannot publish without an image"
  leaves you blocked; "an offer in any other condition publishes without one"
  needs a fresh offer. The sequence requires a reset, so it is not a walk.
- *No position at all.* Most assertions hold at a point rather than occupying
  one.

A path is made of the actor's verbs, and the rules bullets do not contain them.
So steps are written — from the PRD's **narrative prose**, which is where flows
actually live ("a Buyer who wants to sell submits a seller-access request; an
administrator reviews it and approves or denies with a reason" is three ordered
steps) — and `covers` carries traceability at capability grain: coarse enough to
survive rewording, useful enough to answer "which journeys reach this?".

Nothing can lint a step's wording. Its test can, which is a harder check.

## One Journey, Several Actors

When the path is identical and only the identity differs, use one journey with
several actors:

```yaml
- id: "browse-catalog"
  actors: ["anonymous", "buyer", "price researcher"]
```

Two identical step lists would say that by coincidence; `actors` says the path
is actor-invariant, which is usually the actual requirement. The audit expects a
run per journey × actor, so the cost is visible here rather than hidden in a
fixture.

Which shape to use is mechanical — **do the step lists differ?**

1. Same steps, different identity → one journey, several actors.
2. Steps diverge by identity → two journeys. An anonymous visitor hitting a
   sign-in wall walks a different path from a buyer who proceeds.
3. The identity *is* the assertion → not a journey. "An anonymous visitor is
   turned away from the admin area" is a gate: one trigger, one observation.
   Modelling gates as journeys is what makes the set balloon.

## How to Run

```bash
# 1. The capability snapshot must be current first
npx tsx ../prd/scripts/list-capabilities.ts <corpus-root> <bundle-dir> \
  --format yaml --merge capabilities.yaml > capabilities.next.yaml

# 2. Check the journeys against it
npx tsx ../prd/scripts/check-journeys.ts journeys.yaml capabilities.yaml <corpus-root>

# 3. Re-emit canonically — sorted by id, fields in order
npx tsx ../prd/scripts/check-journeys.ts journeys.yaml capabilities.yaml \
  --format yaml > journeys.next.yaml
```

Then, for each capability in `uncovered`, walk the three questions with the
user. Read the capability's **prose** for the sequence and its rules bullets for
what the steps must assert — `list-capabilities.ts --format json` prints the
bullets, and they are the raw material.

Propose; let the user confirm. Write over `journeys.yaml` only then.

## Handling the Report

- **`dangling`** — a `covers` ref no capability holds. Fatal. Usually a
  renumbered PRD section, which `list-capabilities.ts`'s `removed` list names;
  move the ref rather than deleting the journey.
- **`uncovered`** — reported, never fatal. Each is either legitimately cheaper
  in another lane or a path nobody noticed, and only a person can say which.
  This list is what replaced the old `undecided` verdict: the question is asked
  every run, so it cannot go unasked, but the answer is not stored.
- **`unknown_actors`** — an actor no `personas.md` heading names. Usually a typo.
  Skipped entirely where the corpus publishes no personas file.
- **A journey describing product the app does not have** is correct and should
  stay. The set states what must be proven; it fails until the product matches
  its PRD or the PRD is amended. Surface the divergence — it is the most
  valuable thing this skill finds.

## What This Skill Does NOT Do

- **Invent product.** Every step traces to prose in the capability it covers. A
  path that needs a step the PRD does not describe is a finding about the PRD —
  report it and point at `prd-clarify`.
- **Edit any PRD.** Read-only over the corpus, always.
- **Rank journeys.** The set is flat. Once a path is in it, the suite covers it
  or it does not, and nothing downstream reads a rank.
- **Assign test lanes.** A journey *is* the end-to-end set. Whatever is not on a
  path is proven by whichever lane is cheapest, and that is the consuming
  repository's business.
- **Validate the consuming repository.** What a project does with
  `journeys.yaml` — title its specs, enforce in a hook — is that project's
  design.

## Shared References

Writing principles and corpus conventions live in
[`../prd/references/REFERENCE.md`](../prd/references/REFERENCE.md). The scripts
live at [`../prd/scripts/check-journeys.ts`](../prd/scripts/check-journeys.ts)
and
[`../prd/scripts/list-capabilities.ts`](../prd/scripts/list-capabilities.ts).

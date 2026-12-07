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

This skill records the decision **and the reason for it**, for every capability
— including the ones that get no journey, which is most of them.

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

They come apart in both directions. A `Low`-priority saved-search feature, once
shipped, can carry a journey because there is no other way to re-run a search. A
business-critical sync job can carry none, because nothing a user does runs
through it.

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
  - id: "submit-an-expense-over-the-limit"
    actors: ["employee"]
    goal: "Submit an expense above the approval limit"
    steps:
      - "Set a default cost centre and a reimbursement method"
      - "Search for the vendor and pick the matching record"
      - "Enter an amount above the approval limit, with a category"
      - "Attempt to submit, and be refused for want of a receipt"
      - "Attach a receipt and submit"
      - "Find the expense awaiting approval in the submissions list"
    covers:
      - "profile-defaults"
      - "expense-submission"
      - "submission-tracking"
```

Five fields, each with a job:

| Field | Job |
|---|---|
| `id` | Identity across rewording, so a reworded goal is not read as a delete plus an add. |
| `actors` | Who walks it. Corpus personas plus `anonymous`. |
| `goal` | **The test's title** — the join between this file and the suite. |
| `steps` | The path, as ordered actions. |
| `covers` | Which capabilities it exercises, by `id` from `capabilities.yaml` — never a `file.md#section` source. Coverage, not provenance. |

There is no `outcome` field: in every case tried it restated the goal or one of
the steps.

## Every Capability Takes a Decision

A journey states that a path deserves a browser. It cannot state the opposite,
and the opposite is most of the corpus — so the file carries a second block:

```yaml
decisions:
  - capability: "expense-submission"
    journey: true
    rationale: "The primary submission path, and the receipt rule is enforced
      at submit time where only a browser sees it."
  - capability: "bulk-import"
    journey: false
    rationale: "Someone with hundreds of records can enter them one at a time,
      tediously. Row validation is unit-shaped; only the upload and editable
      preview are browser-shaped."
```

One entry per capability, three fields:

| Field | Job |
|---|---|
| `capability` | The `id` it decides about. |
| `journey` | The answer. Checked against the journeys, never believed. |
| `rationale` | **Why** — required for both answers, and the only thing here no journey can hold. |

**Earlier versions stored no verdict at all**, reporting `uncovered` instead, on
the reasoning that a journey IS the verdict and a second field could only
restate it or contradict it. Half of that was right and survives: for a
capability a journey covers, the journey is still the verdict, and `journey:
true` adds nothing but a consistency check.

The exclusion half was wrong. A capability deliberately left to a cheaper lane
and one nobody has looked at are **the same row** in an `uncovered` list, so the
reasoning that settled it lived in a commit message or a reviewer's memory and
was re-derived on every run. That is the one thing this family exists to stop.

So the redundancy is accepted and made load-bearing: `check-journeys.ts` fails
when a decision disagrees with the journeys, because one of the two is stale and
nothing can say which. What is *not* stored is still not stored — there is no
`pending`, no priority, and no verdict in `capabilities.yaml`.

## Steps Are Prose, Not Scenario References

This is the mistake worth not repeating. Pointing steps at individual PRD rules
does not work, because **a PRD's rules bullets are assertions and assertions
cannot be sequenced**:

- *Alternatives.* "A request approved by a person names its approver" and "a
  request approved by a rule names the rule" are mutually exclusive branches
  needing different fixtures, not consecutive steps.
- *Conflicting preconditions.* "An expense over the limit cannot submit without
  a receipt" leaves you blocked; "an expense under the limit submits without
  one" needs a fresh expense. The sequence requires a reset, so it is not a
  walk.
- *No position at all.* Most assertions hold at a point rather than occupying
  one.

A path is made of the actor's verbs, and the rules bullets do not contain them.
So steps are written — from the PRD's **narrative prose**, which is where flows
actually live ("an employee who needs elevated access submits a request; an
administrator reviews it and approves or denies with a reason" is three ordered
steps) — and `covers` carries traceability at capability grain: coarse enough to
survive rewording, useful enough to answer "which journeys reach this?".

It survives rewording because it names a capability `id` rather than a section
number. A renumbered PRD section keeps its id, so no journey has to move; a
changed id breaks every journey that named it, which is why the generator
freezes one it has already assigned.

Nothing can lint a step's wording. Its test can, which is a harder check.

## One Journey, Several Actors

When the path is identical and only the identity differs, use one journey with
several actors:

```yaml
- id: "read-a-published-report"
  actors: ["anonymous", "employee", "auditor"]
```

Two identical step lists would say that by coincidence; `actors` says the path
is actor-invariant, which is usually the actual requirement. The audit expects a
run per journey × actor, so the cost is visible here rather than hidden in a
fixture.

Which shape to use is mechanical — **do the step lists differ?**

1. Same steps, different identity → one journey, several actors.
2. Steps diverge by identity → two journeys. An anonymous visitor hitting a
   sign-in wall walks a different path from an employee who proceeds.
3. The identity *is* the assertion → not a journey. "An anonymous visitor is
   turned away from the admin area" is a gate: one trigger, one observation.
   Modelling gates as journeys is what makes the set balloon.

## How to Run

Paths are relative to the corpus, so run these from the directory holding the
two files — `--merge` resolves against the working directory, and a run that
silently finds nothing to merge regenerates every id.

```bash
# 1. The capability snapshot must be current first. --merge is NOT optional:
#    it carries every capability id forward.
npx tsx ../prd/scripts/list-capabilities.ts <corpus-root> <bundle-dir> \
  --format yaml --merge capabilities.yaml > capabilities.next.yaml

# 2. Check the journeys and the decisions against it
npx tsx ../prd/scripts/check-journeys.ts journeys.yaml capabilities.yaml <corpus-root>

# 3. Re-emit canonically — journeys by id, decisions by capability
npx tsx ../prd/scripts/check-journeys.ts journeys.yaml capabilities.yaml \
  --format yaml > journeys.next.yaml
```

**Where there is no snapshot yet**, write one first — that is
[`prd-capabilities`](../prd-capabilities)'s job, and this skill cannot run
without it, since `covers` has nothing to resolve against.

Then, for each capability in `undecided`, walk the three questions with the
user. Read the capability's **prose** for the sequence and its rules bullets for
what the steps must assert — `list-capabilities.ts --format json` prints the
bullets, and they are the raw material. Every answer lands as a `decisions`
entry, including every no.

Propose; let the user confirm. Write over `journeys.yaml` only then.

## Handling the Report

- **`dangling`** — a `covers` ref naming no capability id. Fatal. A ref holding
  a `#` is reported with a hint, because it is a pre-id source ref and the fix
  is mechanical. Otherwise the id was renamed or the capability is gone, which
  `list-capabilities.ts`'s `removed` list names; move the ref rather than
  deleting the journey.
- **`undecided`** — a capability with no `decisions` entry. Reported, never
  fatal: writing one is a judgment, and this script makes none. It is the
  question the run exists to ask, and the answer now has somewhere to live.
- **`contradictions`** — a decision that disagrees with the journeys. Fatal,
  and the useful kind: either somebody wrote a `journey: true` and never wrote
  the journey, or a journey was deleted and its reasoning left behind.
- **`unknown_capabilities`** / **`duplicate_decisions`** — a decision naming no
  capability id, and a capability decided twice. Both fatal, both usually a
  copy-paste.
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

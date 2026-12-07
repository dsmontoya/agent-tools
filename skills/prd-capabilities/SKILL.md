---
name: prd-capabilities
description: |
  Use to extract the capability sections of a PRD corpus into a snapshot an
  end-to-end suite can be checked against — one row per capability, carrying
  where it is written and what it is called, plus the priority and rules
  bullets the PRD already states. Writes capabilities.yaml and decides
  nothing: whether a capability deserves browser coverage is stated by
  authoring a journey in prd-journeys. Triggers: /prd-capabilities, "extract
  the capabilities", "list the capability sections", "snapshot the corpus",
  "regenerate capabilities.yaml", "what capabilities does the corpus have".
  Read-only over the corpus — it writes capabilities.yaml and never edits a PRD.
license: Apache-2.0
metadata:
  author: daniel
---

# prd-capabilities — What the Corpus Says Exists

One row per capability section, so the next question has something to be asked
against. This skill answers *what is there*; [`prd-journeys`](../prd-journeys)
answers *which of it a browser must prove*.

Read-only over the corpus. It writes `capabilities.yaml`; it never edits a PRD.

## When to Use

| Signal | Skill |
|---|---|
| "Extract the capabilities" / "snapshot the corpus" | **prd-capabilities** |
| A PRD gained or renumbered a section | **prd-capabilities** |
| "Which capabilities need end-to-end coverage?" | `prd-journeys` |
| "What should we test end to end?" | `prd-journeys` |
| User wants one PRD's quality checked | `prd-verify` |
| User wants cross-PRD consistency | `prd-audit` |
| The PRD itself is wrong or incomplete | `prd-clarify` / `prd-propose` |

## This Skill Records No Verdict

Earlier versions carried a `journey` field per capability — `journey`, `none`,
`pending`, `undecided`. It is gone, and not for brevity.

A verdict here can only agree with the journey file or disagree with it.
`journey: true` on a capability some journey covers says the same thing twice;
`journey: false` on one a journey covers is a contradiction. A field whose every
value is either redundant or an error is noise with a validation step attached.

So **authoring a journey IS the verdict**, and the absence of one is the
absence of a verdict. What replaces the old `undecided` is a report:
`check-journeys.ts` lists every capability no journey covers, every run. The
question cannot go unasked, because the run always asks it.

The same reasoning removed `pending`. "No interface exists yet" is an
engineering fact about today's build, not a product fact about the capability —
and a PRD describes unbuilt product as readily as shipped product. A capability
whose screen does not exist still either carries an unavoidable path or does
not.

## How to Run

```bash
# 1. Resolve the corpus and the template bundle
npx tsx ../prd/scripts/resolve-config.ts <repo-root>

# 2. The run output — everything, for reading
npx tsx ../prd/scripts/list-capabilities.ts <corpus-root> <bundle-dir>

# 3. The committed artifact — source and title only
npx tsx ../prd/scripts/list-capabilities.ts <corpus-root> <bundle-dir> \
  --format yaml --merge capabilities.yaml > capabilities.next.yaml
```

The script reads the bundle's `capability` role to find which sections are
capabilities. Where no bundle resolves it falls back to every numbered heading
and reports `mode: numbered` — noisier, and worth telling the user, because
context sections come along.

Write the result over `capabilities.yaml` once the user has seen the `removed`
list.

## Two Outputs, On Purpose

**JSON is the run output.** It carries `priority`, `candidate_scenarios` and
`mode` — what a person wants while reading. Rules bullets are the sentences a
journey's steps get drafted from, and they belong on screen at the moment
somebody is drafting.

**YAML is the committed artifact.** `source` and `title`, nothing else:

| Left out | Why |
|---|---|
| `priority` | Decides whether a thing gets built and when. Whether a user can work around it is a different question, and carrying both invites answering one with the other. |
| `candidate_scenarios` | A lossy second copy of the corpus's own rules bullets, free to drift from them. Read them from the PRD. |
| `line`, `heading_level` | A line number churns a committed file on every edit above it; nothing ever read the level. |
| `mode` | A property of the run, not of the corpus. |
| `root` | Resolves to an absolute path, so it names the machine that ran the extraction and differs for every contributor. The JSON keeps it. |

## `source` Is One Field

`marketplace.md#6.2.1`, not a `source` plus `section` pair. It is one identity,
and it is the exact string a journey's `covers` list points at.

**It must stay quoted.** Unquoted, YAML reads `#` as opening a comment and the
section number is silently lost. The generator forces quotes; a hand-edit can
undo that, which is why the file says so in its own header.

A file written in the old pair form is still read correctly by `--merge`, so an
existing `capabilities.yaml` reports its removals rather than reporting every
capability as new.

## Handling the Report

- **`removed` entries** — the snapshot holds a capability the corpus no longer
  does. Renumbering and deletion look identical from here, so ask which it was
  rather than guessing. A renumbered section means a journey's `covers` ref now
  dangles, and `check-journeys.ts` will say so.
- **`mode: numbered`** — say so. The list includes context sections, and the
  user should know they are filtering noise rather than reading a capability
  list.
- **A capability whose section is too vague to describe** is a finding about the
  PRD. Report it and point at `prd-clarify`. Do not edit the PRD here.

## What This Skill Does NOT Do

- **Decide anything.** It is an extractor. The only judgment in this family
  lives in `prd-journeys`, expressed as a journey.
- **Edit any PRD.** Read-only over the corpus, always.
- **Write scenarios.** Candidate scenarios are the PRD's own rules bullets,
  carried for convenience. Turning one into a test title is authoring.
- **Validate the consuming repository.** What a project does with these files —
  declare requirements, generate tests, enforce in a hook — is that project's
  design, not this skill's.

## Shared References

Writing principles and corpus conventions live in
[`../prd/references/REFERENCE.md`](../prd/references/REFERENCE.md). The script
lives at
[`../prd/scripts/list-capabilities.ts`](../prd/scripts/list-capabilities.ts).

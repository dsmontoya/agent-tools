## Why

A PRD says what the product should do. An end-to-end suite says what a browser proves. Nothing in this repository connects the two, and the gap is not a documentation gap — it is the reason test coverage drifts from product intent without anyone noticing.

The concrete failure looks like this. A corpus holds twenty-two numbered capability sections, each carrying a `**Priority:**` the product already argued about. A repository's browser suite covers four of them. Nobody can say which of the other eighteen were *considered and judged not worth a browser test* and which were simply never asked about, because both look identical: silence. The question only gets asked when someone remembers to ask it, and `docs/user-stories` files across the industry are the standing evidence of how long that lasts.

The PRD family already parses this corpus — `list-corpus`, `resolve-anchor`, `report-xrefs` and `compare-prd-structure` all read capability sections and their bodies. What is missing is one extraction that normalizes those sections into the shape a test-coverage decision needs, and one skill that walks a human through making the decision rather than guessing it.

## What Changes

- **`skills/prd/scripts/list-journeys.ts`** — extracts every numbered capability section in a corpus with its source, section number, title, `**Priority:**`, and the bullets under `**Rules:**`, which are the sentences a scenario is usually drafted from. JSON by default, YAML with `--format yaml`, and `--merge <file>` to re-run without discarding classifications a human already made.
- **`skills/prd-journeys`** — a new action skill in the PRD family. Read-only over the corpus: it runs the extraction, walks the undecided capabilities through three triage questions, and writes a `journeys.yaml` the engineering repository consumes. It never edits a PRD.
- **Classification is authored, not inferred.** The script reports; the skill asks; the human decides. A script that guessed would produce a list nobody trusts and everybody regenerates.
- **Priority is carried, never invented.** It comes from the PRD section, so the artifact inherits a judgment the product already made instead of adding a second one that drifts from it.
- Umbrella routing and the README gain the new action, as every family member does.

## Capabilities

### New Capabilities

- `prd-journeys`: extracting the capability sections of a PRD corpus into a normalized, priority-carrying journey candidate list, and classifying each candidate as a journey, not a journey, or awaiting an interface — authored by a human, re-runnable without loss.

### Modified Capabilities

None. The extraction is a new script in the shared `prd/scripts` directory and changes no existing one.

## Impact

**Scripts** — one new file plus its tests under `skills/prd/scripts/`. It reuses `lib/markdown.ts`, `lib/cli.ts` and `lib/fs.ts`, and adds no dependency: `js-yaml` is already there.

**Skills** — one new directory, `skills/prd-journeys/`, and two edits to `skills/prd/SKILL.md` (the action table and the routing list).

**Docs** — one README entry under the PRD Skill Family heading.

**Not included** — generating or validating the engineering repository's own declarations. What a project does with `journeys.yaml` is that project's business; this skill's output is the input to it.

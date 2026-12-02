## 1. The extraction script

- [x] 1.1 Add `skills/prd/scripts/list-journeys.ts` following the family's CLI shape: a pure exported function, `emit`/`failWith`, `isMain` guard, and a header comment carrying usage and error codes
- [x] 1.2 Find capability sections by a numbered heading (`6.2.1 Card Discovery`) at any heading level, so a corpus that nests its numbering differently still parses. Skip `<root>/changes/`, the proposal scaffolding, exactly as `list-corpus.ts` does
- [x] 1.3 Carry `**Priority:**` through from the section body, normalized to lower case, and null where the section states none
- [x] 1.4 Carry the bullets under `**Rules:**` as candidate scenarios. They are the PRD's own sentences about observable behavior, which is what a scenario title is
- [x] 1.5 Emit JSON by default and YAML under `--format yaml`, with `js-yaml`, which the package already depends on
- [x] 1.6 Accept `--merge <file>` and preserve the `journey` classification of any capability already present, keyed by source and section. Re-running after a PRD edit must not discard a decision somebody made
- [x] 1.7 Report a capability that has disappeared from the corpus but remains in a merged file, rather than dropping it silently

## 2. Tests

- [x] 2.1 Extraction: sections, titles, levels and sources, over a fixture corpus with two files and mixed heading depths
- [x] 2.2 Priority: present, absent, and odd casing
- [x] 2.3 Rules: bullets collected, a section without a rules block yields none, and a later bold block does not leak into them
- [x] 2.4 Merge: an authored classification survives, a new capability arrives as undecided, a removed one is reported
- [x] 2.5 YAML output parses back to the JSON shape

## 3. The skill

- [x] 3.1 Add `skills/prd-journeys/SKILL.md` with the family's frontmatter and trigger phrases covering "extract journeys", "what should we test end to end", "which capabilities need coverage"
- [x] 3.2 State the definition the classification turns on — a path a user cannot work around — and the three questions that decide it
- [x] 3.3 State that the declared set is flat: a journey carries no priority of its own, and the PRD's priority ranks what is *missing* rather than labelling what exists
- [x] 3.4 Define the three classifications and require a `pending` to name the surface whose arrival ends it
- [x] 3.5 Make the skill read-only over the corpus, and say so: it writes `journeys.yaml` and never edits a PRD
- [x] 3.6 Keep `SKILL.md` under the 500-line cap, with any depth in `references/`

## 4. Family wiring

- [x] 4.1 Add `prd-journeys` to the action table in `skills/prd/SKILL.md`
- [x] 4.2 Add it to the routing list so vague intent about test coverage reaches it
- [x] 4.3 Add a README entry under the PRD Skill Family heading, in the existing per-skill format

## 5. Acceptance

- [x] 5.1 `npm test` in `skills/prd/scripts` passes, including the new file
- [x] 5.2 The script runs against a real corpus and the output carries every capability section with its priority
- [x] 5.3 A second run with `--merge` is idempotent and preserves classifications
- [x] 5.4 `git ls-files | grep SKILL.md | grep -v '^skills/'` prints nothing, per `AGENTS.md`

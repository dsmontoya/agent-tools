## 1. The id

- [x] 1.1 Add `slugify`, folding diacritics and keeping stop words, so a generated id is predictable from the title it came from
- [x] 1.2 Add `assignIds` as three ordered passes — claim by source, claim by title, generate — with collisions suffixed in sort order and an authored id winning the bare spelling
- [x] 1.3 Carry `id` on `Capability` and emit it first in the committed artifact
- [x] 1.4 Read `id` from the prior snapshot, and tolerate a snapshot written before ids existed
- [x] 1.5 Stop reporting a renumbered section as removed when its id was carried by a title match
- [x] 1.6 Report `id` on a removed capability, empty where the merged file predates ids

## 2. The decisions block

- [x] 2.1 Add the `Decision` row — `capability`, `journey`, `rationale` — and `readDecisions`, folding its malformed rows into the journeys' own
- [x] 2.2 Reject a decision with no rationale, a non-boolean flag, or no capability
- [x] 2.3 Key capabilities by id in `readCapabilities`, carrying the source for reporting, and refuse a snapshot whose rows have no id
- [x] 2.4 Resolve `covers` against ids, and hint at the migration where a ref holds a `#`
- [x] 2.5 Replace `uncovered` with `undecided`, and keep it non-fatal
- [x] 2.6 Fail on a contradiction, an unknown capability, or a capability decided twice
- [x] 2.7 Emit the decisions canonically, sorted by capability with fields in a stable order

## 3. Tests

- [x] 3.1 Cover the id: slug behavior, uniqueness, the reword and renumber paths, an authored id never reused, a pre-id snapshot, and the emitted field order
- [x] 3.2 Cover the decisions: a recorded no, both contradiction directions, duplicates, unknown capabilities, every malformed form, and the canonical round-trip
- [x] 3.3 Cover the migration hint on a source-shaped `covers` ref
- [x] 3.4 `npx vitest run` green — 233 tests, up from 212 — and `npx tsc --noEmit` clean apart from the pre-existing error in `compare-prd-structure.ts`

## 4. Verification against a real corpus

- [x] 4.1 Generate ids for a real 28-capability corpus and confirm all 28 are unique and readable
- [x] 4.2 Hand-shorten two ids, re-run with `--merge`, and confirm both survive and nothing is reported removed
- [x] 4.3 Confirm a second merged run is byte-identical to the first
- [x] 4.4 Check a real 19-journey set with 28 decisions end to end — `ok: true`, nothing undecided, no contradictions
- [x] 4.5 Mutation-check the three new guards: flip a decision, delete a decision, leave a `covers` ref as a source string

## 5. Skills

- [x] 5.1 `prd-capabilities/SKILL.md` — an `id` section with the reword/renumber table, `--merge` documented as mandatory, the committed artifact's field list, and the revised "records no verdict" argument
- [x] 5.2 `prd-journeys/SKILL.md` — a decisions section carrying the reversal and its reasoning, `covers` by id, the updated run commands, and the new report entries
- [x] 5.3 Delta specs for both capabilities

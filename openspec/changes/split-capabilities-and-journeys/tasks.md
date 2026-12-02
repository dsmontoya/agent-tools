## 1. The extractor

- [x] 1.1 Rename `list-journeys.ts` to `list-capabilities.ts` with `git mv`, keeping the family's CLI shape — a pure exported function, `emit`/`failWith`, an `isMain` guard, and a header carrying usage and error codes
- [x] 1.2 Replace the `source` + `section` pair with one composite `source` (`file.md#section`), and add `sourceRef` / `splitRef` so the two halves are still available for sorting
- [x] 1.3 Remove `journey`, `reason` and the `Classification` type entirely
- [x] 1.4 Keep `priority`, `candidate_scenarios` and `mode` in the JSON; emit only `source` and `title` in the YAML
- [x] 1.5 Force double-quoting on emission so a `#` in a source cannot be read as a comment after a hand-edit
- [x] 1.6 Narrow `--merge` to removal detection, and accept the legacy pair form so an existing file still reports removals

## 2. The journeys script

- [x] 2.1 Add `check-journeys.ts` reading a journeys file and a capability snapshot
- [x] 2.2 Fail on a dangling `covers` ref, a duplicate id, or a malformed journey
- [x] 2.3 Report uncovered capabilities without failing — coverage is a judgment the script does not make
- [x] 2.4 Check actors against `personas.md` headings plus `anonymous`, and skip the check where the corpus publishes no personas file
- [x] 2.5 Re-emit the journeys file canonically, sorted by id with fields in a stable order

## 3. Tests

- [x] 3.1 Rewrite the extractor's suite: composite source, no verdict fields, the JSON/YAML split, removal detection including the legacy form
- [x] 3.2 Add a suite for `check-journeys.ts` covering dangling refs, uncovered reporting, reuse of one capability by two journeys, actor validation, malformed journeys and the canonical round-trip
- [x] 3.3 `npx vitest run` green (211 tests), `npx tsc --noEmit` clean apart from a pre-existing error in `compare-prd-structure.ts`

## 4. Skills

- [x] 4.1 `git mv skills/prd-journeys skills/prd-capabilities` and rewrite its SKILL.md as a pure extractor, stating why no verdict is recorded
- [x] 4.2 Add a new `skills/prd-journeys/SKILL.md` holding the journey definition, the three questions, the five-field shape, the actors rule and why steps are prose
- [x] 4.3 Update the action table and routing in `skills/prd/SKILL.md`
- [x] 4.4 Replace the README's `prd-journeys` section with one per skill
- [x] 4.5 Verify the publish guard: `git ls-files | grep SKILL.md | grep -v '^skills/'` prints nothing

## 5. Validation against a real corpus

- [x] 5.1 Extract a 28-capability corpus with the builtin bundle and confirm the YAML carries only source and title
- [x] 5.2 Confirm the no-bundle fallback reports `mode: numbered` and picks up context sections
- [x] 5.3 Check an 11-journey file against the snapshot: no dangling refs, no unknown actors, and the uncovered list matching the capabilities no journey claims

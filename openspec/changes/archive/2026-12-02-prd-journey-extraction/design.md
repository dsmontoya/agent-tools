## Context

The PRD family already reads capability sections: `list-corpus` enumerates artifacts, `resolve-anchor` returns the body under a heading, `compare-prd-structure` walks headings against a template, and `report-xrefs` follows the links between them. `lib/markdown.ts` carries the heading and section primitives all four share.

What none of them answers is the question an engineering repository asks of a PRD: *which of these capabilities must a browser prove?* That question has a well-known failure mode — it gets asked once, at the start of a project, written into a document, and never asked again. The output here is therefore designed around being re-run, not around being produced.

## Goals / Non-Goals

**Goals**

- Turn prose capability sections into a list with the four facts a coverage decision needs: where, what, how important the product said it was, and what it claims to do.
- Make a decision, once made, survive every later run.
- Keep the decision with a person.

**Non-Goals**

- Deciding anything. A script that guessed which capabilities deserve coverage would be wrong in the interesting cases and would produce a list nobody trusts.
- Validating the consuming repository. What a project does with `journeys.yaml` — declare requirements, generate tests, enforce in a hook — is that project's design.
- Scenario text. The rules bullets are *candidates*; turning one into a scenario title is authoring, and it happens where the declarations live.

## Decisions

### The extraction is a script in the shared directory, not in the new skill

Every PRD script lives in `skills/prd/scripts/` and every action skill invokes them through `../prd/scripts/`. Putting this one in `skills/prd-journeys/scripts/` would fork the parsing: a second copy of heading extraction, a second place to fix a corpus quirk. The family's shape already answers this — shared primitives, per-skill orchestration — so the new script lands beside the others and the skill holds only the interview.

### A capability section is a heading that starts with a dotted number

The alternative was to read the template bundle and resolve the capability role, which is what `compare-prd-structure` does. It is more principled and it fails on the first corpus whose bundle is missing or whose authors deviated, which is exactly the corpus most likely to have never been triaged.

A numbered heading is a weaker signal and a far more robust one: `#### 6.2.1 Card Discovery` parses the same at any depth, in any bundle, and in a legacy document nobody converted. Where a corpus numbers nothing, the extraction returns nothing and says so, which is an honest answer rather than a wrong one.

### Rules bullets are candidate scenarios, and candidates only

A PRD's rules block is already a list of observable statements — *"the cart badge displays the total item count"* — which is the shape a scenario title takes. Carrying them costs nothing and saves the author from re-reading the section.

They are not scenarios. A rules bullet is frequently a constraint rather than a path (*"quantity cannot exceed the offer's available stock"*), and a journey is a path a user walks. The field is named for what it is.

### Classification is authored, and merge is the feature

The obvious design has the script emit a fresh list every run. That design deletes a human's work on the second run, so in practice it gets run once.

`--merge` inverts that: the file is the durable artifact, the extraction refreshes what the corpus says, and the classifications stay. The key is source plus section number rather than title, because titles get edited and a re-worded title should not look like a new capability. The cost is that renumbering a section does look like a removal — which is reported, not silently applied, so a person sees it.

### Priority is carried, and the set stays flat

A journey carries no priority of its own. Once a capability is classified as carrying a journey, the suite either covers it or it does not; there is no decision downstream that would read a rank, so a rank would be an opinion that drifts from the PRD it was copied from.

What *is* worth ranking is the complement. "This High-priority capability carries no journey" is actionable; "this journey is High" is not. So the priority travels with the entry and the skill sorts the unclassified and the `none` by it.

### Three classifications, because two would force a lie

`journey` and `none` cannot express a capability that is user-facing and not built — which is the state most of a young corpus is in. Recording those as `none` makes the day the interface ships look like a day with no question to ask.

`pending` must name the surface whose arrival ends it, for the same reason: a "not yet" with no closing condition reads as considered and behaves as forgotten.

### A new action skill rather than a mode of `prd-audit`

`prd-audit` is read-only and corpus-wide, which is the right shape, and it reports into the conversation rather than writing an artifact. Its subject is also the corpus's internal consistency — terminology, personas, cross-references — where this skill's subject is the corpus's relationship to something outside it. Folding them would give `prd-audit` two unrelated denominators and a file to write.

## Risks / Trade-offs

- **The numbered-heading heuristic misses an unnumbered corpus.** Accepted: it returns nothing and says so. A corpus with no section numbers has no stable key to merge against either, so the artifact would be fragile regardless.
- **`journeys.yaml` has no validator here.** Nothing in this repository checks that a consuming project's declarations match it. That belongs to the consuming project, and conflating them would make this skill assume one testing stack.
- **Renumbering reads as a removal.** The report says so rather than guessing a rename; a title-based fallback was considered and rejected because it would silently merge two capabilities whose titles happened to match.
- **One more skill in a family of nine.** Mitigated by routing: the umbrella already answers vague intent, and this one's triggers are narrow.

## Migration Plan

None. A new script and a new skill; nothing existing changes behavior.

## Open Questions

- **Should the artifact's path be configurable?** Today the skill writes where the user says. A convention (`docs/journeys.yaml`) would make the consuming side simpler and would guess wrong for any project that keeps it beside its tests.
- **Does the engineering side want the whole corpus or only the classified entries?** Emitting everything keeps one file as the record; a consumer that only wants journeys can filter. Revisit if a second consumer disagrees.

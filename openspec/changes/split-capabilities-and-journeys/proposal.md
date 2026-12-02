## Why

`prd-journeys` shipped doing two jobs: extracting the corpus's capability
sections, and recording a per-capability verdict on whether each deserved
browser coverage. Using it against a real corpus showed the second job was in
the wrong place, and in the wrong shape.

**The verdict was redundant.** A `journey: true` on a capability some journey
covers says the same thing the journey says. A `journey: false` on one a journey
covers is a contradiction. Every value the field could hold was either already
derivable or an error — a field whose only states are "agrees" and "disagrees"
is noise with a validation step attached.

**`pending` was an engineering fact in a product register.** It meant "no
interface exists yet", which is a property of today's build, not of the
capability. A PRD describes unbuilt product as readily as shipped product, and
its requirements are as derivable either way. The same mistake showed up in
`reason` texts justified by how a thing happened to be built ("a command run by
CI") rather than by what the PRD says — which turns the exclusion list into a
record of what got skipped.

**And the extraction was carrying weight nothing read.** `line` churns a
committed file on every edit above it. `heading_level` was emitted and never
consumed. `priority` in the file invites answering "does a user need this" with
"how much do we want it", which the skill's own documentation warns against.
`candidate_scenarios` is a lossy second copy of the corpus's rules bullets, free
to drift from the source of truth.

Separately, the artifact had no way to express what an end-to-end suite actually
runs. A suite walks *paths*; the file listed capabilities. On a 28-capability
corpus the rules bullets yield about 75 assertions, and a shape that tracks
assertions makes the browser bill grow with the requirement count. The thing
that keeps it small is that a journey is a path — about a dozen of them cover
the same corpus.

## What Changes

- **`list-journeys.ts` becomes `list-capabilities.ts`**, a pure extractor. One
  composite `source` (`marketplace.md#6.2.1`) replaces the `source` + `section`
  pair, because it is one identity and it is the string a journey points at. No
  verdict field exists any more.
- **Two outputs, deliberately different.** `--format json` is the run output and
  keeps `priority`, `candidate_scenarios` and `mode` — what a person wants while
  drafting. `--format yaml` is the committed artifact and carries `source` and
  `title` only.
- **`--merge` keeps one job:** reporting a capability the corpus no longer
  holds. It also reads the legacy pair form, so an existing file reports its
  removals instead of reporting every capability as new.
- **`skills/prd-capabilities`** — the extraction skill, renamed from
  `prd-journeys` and stripped of the decision.
- **`skills/prd-journeys`** — a new skill holding the only judgment in the
  family, expressed as journeys: `id`, `actors`, `goal`, `steps`, `covers`.
  Authoring a journey IS the verdict, so there is no verdict field.
- **`skills/prd/scripts/check-journeys.ts`** — validates `covers` refs against
  the snapshot, reports capabilities no journey reaches, checks actors against
  `personas.md`, and re-emits the file canonically.
- **Steps are prose, not scenario references.** A PRD's rules bullets are
  assertions, and assertions cannot be sequenced: some are mutually exclusive
  branches, some have conflicting preconditions, most hold at a point rather
  than occupying one. A path is made of the actor's verbs, which the bullets do
  not contain. Traceability lives in `covers`, at capability grain — coarse
  enough to survive rewording, useful enough to answer "which journeys reach
  this?".
- **What replaces `undecided`** is a report, not a value. `check-journeys.ts`
  lists every uncovered capability on every run, so the question cannot go
  unasked while no answer has to be stored.

## Capabilities

### New Capabilities

- `prd-capabilities`: extracting a PRD corpus's capability sections into a
  committed snapshot keyed on a composite source, with removal detection across
  runs, and with the reading aids kept on stdout rather than on disk.
- `prd-journeys`: recording what an end-to-end suite must prove as ordered
  paths with actors and capability coverage, validated against the snapshot and
  against the corpus personas.

### Removed Capabilities

- The per-capability journey verdict (`journey: journey | none | pending |
  undecided`) and its `reason`. Superseded by the presence or absence of a
  journey, plus the uncovered report.

## Impact

**Scripts** — `list-journeys.ts` renamed and rewritten; `check-journeys.ts`
added; both test suites rewritten (211 tests pass).

**Skills** — `skills/prd-journeys/` becomes `skills/prd-capabilities/`; a new
`skills/prd-journeys/`; two edits to `skills/prd/SKILL.md` and one README
section.

**Consumers** — a repository holding the old `journeys.yaml` keeps its
removal detection on the next run, but its verdict fields are dropped. The
journeys file is new, and authored rather than migrated.

## Journeys

none — this repository publishes agent skills and has no user-facing routes.

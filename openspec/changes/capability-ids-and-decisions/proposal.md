## Why

Authoring the first real journey set — 19 journeys over a 28-capability corpus —
surfaced two faults in the shapes this family emits.

**A journey pointed at a section number.** `covers: ["shop.md#6.2.1"]` makes
every reference hostage to the corpus's numbering. Renumber §6.2.1 and each
journey naming it dangles, so a PRD edit that changed no requirement forces
an edit to the journey set. The snapshot already distinguishes identity (what
the capability *is*) from location (where it is written); the reference target
was the location.

**A deliberate NO had nowhere to live.** The run reports every capability no
journey covers, which was meant to replace a stored verdict — the question gets
asked on every run, so it cannot go unasked. It does get asked. But the *answer*
is not storable, and four of the 28 capabilities were answered "no, and here is
why": a bulk-import path with a slower manual equivalent, an alert whose data is
already visible elsewhere, a field whose provenance is monitored upstream, and a
flow the corpus itself defers to a later release. Those four reasons were written
into a commit message and a pull request body, because the files had no field
for them. On the next run the list is identical and the reasoning is gone, so
somebody re-derives four judgments — and a capability nobody has considered is
the same row as one settled after an argument.

The earlier reasoning against a verdict field holds for *inclusion* and is kept.
It does not hold for exclusion, because there is no journey to read the answer
off.

## What Changes

- **Every capability carries an `id`** — `expense-submission` — generated from its
  title once and then frozen. `--merge` carries it forward, matching on `source`
  first and `title` second, so a reworded title and a renumbered section each
  keep it. A generated id may be shortened by hand and is preserved as written.
  Collisions take `-2`, `-3`, and an authored id always wins the bare spelling.
- **`--merge` stops being optional.** It now has two jobs — removal detection,
  and carrying the ids. Without it every id is regenerated, which discards
  hand-shortening and dangles every journey that named one.
- **A renumbered section is no longer a removal.** Its id is matched by title
  and carried, so nothing has to move. A renumbering *and* a rewording at once
  still reports a removal, because it is indistinguishable from a deletion.
- **`covers` names an id, never a source.** Hard cutover: a ref holding a `#` is
  reported as dangling with a hint naming the migration, since it was correct
  until ids existed and the fix is mechanical.
- **`journeys.yaml` gains a `decisions` block** — one entry per capability,
  carrying `capability`, `journey` and a required `rationale`. The rationale is
  the content; the boolean beside it is checked against the journeys rather than
  believed.
- **`uncovered` becomes `undecided`.** The report names capabilities with no
  decision rather than capabilities with no journey, so a recorded no leaves the
  list and an unconsidered capability does not.
- **A decision that disagrees with the journeys fails the run.** `journey: true`
  that no journey covers, or `journey: false` on one some journey does, means one
  of the two is stale and nothing can say which.

## Capabilities

### Modified Capabilities

- `prd-capabilities`: the snapshot gains a stable, authored id per capability,
  and the merge gains the job of preserving it.
- `prd-journeys`: coverage is expressed by id, and the set records a decision
  with a rationale for every capability rather than only the paths it includes.

### Removed Capabilities

- The `uncovered` report, superseded by `undecided`. The factual list it
  produced is still derivable, but it answered a question the decisions block
  answers better.

## Impact

**Scripts** — `list-capabilities.ts` gains `slugify` and `assignIds`;
`check-journeys.ts` keys capabilities by id, reads and validates the decisions,
and emits them canonically. 233 tests pass, up from 212.

**Skills** — `prd-capabilities/SKILL.md` gains an id section and revises its
"records no verdict" argument; `prd-journeys/SKILL.md` gains a decisions
section and replaces its "no verdict field" claim with the reasoning for the
change.

**Consumers** — breaking, and deliberately so. An existing `capabilities.yaml`
regenerates with ids and reports no removals; an existing `journeys.yaml` fails
until its `covers` refs are migrated, which is one mechanical pass, and gains a
`decisions` block that has to be authored once. The alternative — accepting both
spellings indefinitely — is two ways to name one thing in a file whose whole
job is to be unambiguous.

## Journeys

none — this repository publishes agent skills and has no user-facing routes.

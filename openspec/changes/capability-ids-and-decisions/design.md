## Context

Two shapes change: the snapshot gains an authored field, and the journey set
gains a block whose content is partly redundant by construction. Both were
previously argued against in this repository's own specs, so the reasoning
matters more than the diff.

## Decision 1 — The id is a frozen title slug, not a derived reference

Three candidates were weighed against the two things that actually change in a
corpus: a reworded title, and a renumbered section.

| Scheme | Reword | Renumber | Authoring |
|---|---|---|---|
| `shop-6-1` (file + section) | survives | **breaks every ref** | none |
| `notification-preferences-and-delivery-channels`, regenerated each run | **breaks every ref** | survives | none |
| Title slug, frozen by `--merge` | survives | survives | one field |

The file-and-section scheme is `source` with a dash for a hash. It carries no
information the snapshot did not already hold, and it fails at exactly the thing
an id exists for — surviving a renumbering. Regenerating the slug on every run
fails the other way, and fails *loudly* (the refs dangle and the check reports
it), which is survivable but churns the file on a wording change that altered no
requirement.

Freezing costs one authored field in a generated file. That is the real price,
and it is why `--merge` is now mandatory rather than merely recommended: a run
without it silently discards every hand-shortened id. The alternative was to
forbid hand-shortening and accept
`notification-preferences-and-delivery-channels` as a reference target, which
nobody would type twice.

**Why title matching, and why second.** Matching on `source` first keeps the id
through a rewording, which is the common edit. Falling back to `title` keeps it
through a renumbering, which is the edit that motivated ids in the first place.
Both at once is indistinguishable from a deletion plus an addition, and the
extraction does not guess — it reports a removal and generates a fresh id, which
is what a person needs to see.

**Assignment is three ordered passes** — claim by source, claim by title,
generate for the rest — and the order is the design. A prior id is claimed
before any id is generated, so an authored id always wins the bare spelling even
when a different capability's title now slugs to it. Collisions are suffixed in
the caller's sort order, so the result is deterministic: running the extraction
twice over an unchanged corpus is byte-identical, which was verified on the real
28-capability corpus.

## Decision 2 — The decision record is one entry per capability, with the
boolean checked rather than trusted

The shape this family removed was `journey: journey | none | pending |
undecided` on the capability snapshot, and the argument against it was sound:
every value it could hold was either derivable from the journeys or a
contradiction of them.

What that argument missed is that the derivation only runs one way. For a
capability some journey covers, the journey states the verdict and a field
restates it. For a capability no journey covers, there is nothing to derive
*from* — "deliberately excluded, because the data is already visible elsewhere" and
"nobody has looked at this yet" are the same absence.

So the record carries a **required rationale**, which is the half nothing else
in the corpus can hold, and the boolean beside it is validated:

- `journey: true` with no journey covering it → fails. Somebody recorded a
  decision and never wrote the path.
- `journey: false` on a capability some journey covers → fails. Either the
  journey is new and the record is stale, or the journey should not exist.

That turns the redundancy into a consistency guard, which is the only honest
way to carry a field whose value is derivable. The earlier objection — "noise
with a validation step attached" — is answered by the validation step being the
point, and by the field it travels with not being derivable at all.

**Why not exclusions only.** A file listing only the nos is smaller and has
nothing to verify, but it records no reason for any journey that exists, and
"which question promoted this?" is the question a reviewer asks first. Three
questions decide journey-ness; the answer to them is worth one sentence.

**Why not a rationale on the journey itself.** A journey covering four
capabilities would give one reason for all four, and the reasons differ — a
journey often reaches a capability it was not drafted from, which is why
`covers` is coverage and not provenance.

**`undecided` stays non-fatal.** Writing a rationale is a judgment, and this
family's standing rule is that the scripts make none. A new PRD section
therefore does not break the check; it appears in the report until somebody
answers it. Everything that *is* fatal is the file disagreeing with itself.

## Decision 3 — Hard cutover on the reference format

A ref holding a `#` could have been accepted as a source and resolved through
the snapshot, keeping both spellings working. It is rejected instead, with a
hint naming the migration, because two spellings for one reference in a file
whose job is unambiguous reference is a cost paid forever to avoid one
mechanical pass. The hint exists because the old spelling was correct until this
change, so the error should read as a migration rather than a mistake.

The snapshot is refused outright when its rows carry no id, rather than being
read as empty — an empty map would report every journey as dangling and every
capability as absent, which describes a corrupt corpus rather than an outdated
file.

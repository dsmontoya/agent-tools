## ADDED Requirements

### Requirement: Capability sections are extracted with what a coverage decision needs

The system SHALL extract, from a PRD corpus, every numbered capability section together with the facts a test-coverage decision turns on: where it is written, what it is called, the priority the PRD already assigned it, and the behavioral rules it states.

A capability section is a heading whose text begins with a dotted number, at any heading level, so a corpus that nests its numbering more or less deeply than another still parses. `<root>/changes/` is excluded, because proposal scaffolding is not corpus.

#### Scenario: A corpus is extracted
- **WHEN** the extraction runs over a corpus of PRD files
- **THEN** every numbered capability section is returned with its source file, section number, title, heading level and first line

#### Scenario: A section states a priority
- **WHEN** a capability section carries a priority marker
- **THEN** that priority is carried through on the entry, normalized for case

#### Scenario: A section states no priority
- **WHEN** a capability section carries no priority marker
- **THEN** the entry records that it has none, rather than guessing one

#### Scenario: A section states rules
- **WHEN** a capability section carries a rules block
- **THEN** its bullets are returned as candidate scenarios, because they are the PRD's own sentences about observable behavior

#### Scenario: Proposal scaffolding is present
- **WHEN** the corpus root contains a `changes/` directory
- **THEN** nothing inside it is extracted

### Requirement: Classification is authored and survives re-extraction

Whether a capability carries a journey SHALL be decided by a person, never inferred by the extraction. The extraction reports; the classification is authored.

Re-running the extraction against an existing file SHALL preserve every classification already recorded, keyed by source and section number. A capability absent from the corpus but present in that file SHALL be reported rather than dropped, because a silent removal is indistinguishable from a decision.

The classifications are `journey`, `none`, `pending` and `undecided`. A `pending` SHALL name the surface whose arrival ends it: a capability recorded as awaiting an interface, with no interface named, is an omission wearing a label.

#### Scenario: A capability was already classified
- **WHEN** the extraction re-runs against a file in which that capability is classified
- **THEN** the classification is preserved

#### Scenario: A capability is new to the corpus
- **WHEN** a capability appears that the existing file does not carry
- **THEN** it arrives as undecided rather than as any particular answer

#### Scenario: A capability leaves the corpus
- **WHEN** the existing file carries a capability the corpus no longer holds
- **THEN** the extraction reports it rather than dropping it

#### Scenario: Pending names no surface
- **WHEN** a capability is recorded as pending without naming the surface whose arrival ends it
- **THEN** the skill rejects it

### Requirement: The declared set is flat, and priority ranks what is missing

A journey SHALL carry no priority of its own. The set is flat: once a capability carries a journey, that journey is as binding as every other, so a rank inside the set has no reader and would drift from the PRD it was copied out of.

The priority carried from the PRD SHALL be used to rank the capabilities that carry *no* journey, which is the question a person can act on.

#### Scenario: A capability is classified as a journey
- **WHEN** a capability is classified as carrying a journey
- **THEN** no priority is assigned to the journey itself

#### Scenario: Capabilities carry no journey
- **WHEN** the extraction reports capabilities that carry no journey
- **THEN** they are ordered by the priority their PRD section states

### Requirement: The corpus is never edited

The skill SHALL be read-only over the PRD corpus. It writes its own artifact and nothing else.

#### Scenario: A PRD is missing a rule the classification needs
- **WHEN** classifying reveals that a capability's PRD section is unclear or incomplete
- **THEN** the skill reports it and directs the user to `prd-clarify` or `prd-propose`, rather than editing the PRD itself

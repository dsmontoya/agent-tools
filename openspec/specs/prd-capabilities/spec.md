# prd-capabilities Specification

## Purpose
TBD - created by archiving change split-capabilities-and-journeys. Update Purpose after archive.
## Requirements
### Requirement: Capability sections are extracted into a snapshot

The system SHALL extract, from a PRD corpus, every numbered capability section together with where it is written and what it is called.

A capability is identified by one composite reference, `file.md#section` — one field, because it is one identity and it is the string a journey's coverage list points at. A capability section is a heading whose text begins with a dotted number, at any heading level, so a corpus that nests its numbering more or less deeply than another still parses. `<root>/changes/` is excluded, because proposal scaffolding is not corpus.

Which headings count as capabilities SHALL come from the template bundle's `capability` role where one resolves. Where none does, every numbered heading is taken and the extraction SHALL report which mode it ran in, because the corpus least likely to declare a bundle is the one most likely never to have been triaged.

#### Scenario: A corpus is extracted with a bundle
- **WHEN** the extraction runs over a corpus whose bundle declares a capability role
- **THEN** only sections under that role are returned, each with a composite source and its title
- **AND** the mode is reported as `bundle`

#### Scenario: No bundle resolves
- **WHEN** the extraction runs with no bundle
- **THEN** every numbered heading is returned, including context sections
- **AND** the mode is reported as `numbered`

#### Scenario: Proposal scaffolding is present
- **WHEN** the corpus root contains a `changes/` directory
- **THEN** nothing inside it is extracted

#### Scenario: Sections are numbered beyond single digits
- **WHEN** a corpus holds both section 6.2.9 and section 6.2.10
- **THEN** they are ordered numerically rather than as strings

### Requirement: The extraction records no coverage verdict

The extraction SHALL NOT carry a field stating whether a capability deserves end-to-end coverage.

Such a field can only agree with the journey set or contradict it: a verdict of "needs one" on a capability some journey covers repeats what the journey says, and a verdict of "needs none" on one a journey covers is a contradiction. Every value it could hold is either derivable or an error.

Whether a capability deserves coverage SHALL instead be stated by authoring a journey that covers it, and the absence of a journey SHALL be surfaced as a report rather than stored as an answer.

#### Scenario: A capability is extracted
- **WHEN** any capability is returned by the extraction
- **THEN** it carries no verdict, stance or classification field of any kind

#### Scenario: A capability deserves no coverage
- **WHEN** a person judges that a capability needs no end-to-end coverage
- **THEN** that judgment is expressed by authoring no journey for it, and surfaced by the uncovered report

### Requirement: The committed artifact is narrower than the run output

The extraction SHALL emit two shapes. The run output SHALL carry the priority the PRD states, the bullets under its rules block, and the extraction mode, because those are what a person reads while drafting a journey's steps. The committed artifact SHALL carry only each capability's source and title.

Priority is withheld from the file because it answers whether a thing gets built and when, which is a different question from whether a user can work around it, and carrying both invites answering one with the other. Rules bullets are withheld because they would be a second, lossy copy of the corpus, free to drift from it. A line number is withheld because it churns a committed file on every edit above it.

A composite source SHALL be emitted quoted: unquoted, YAML reads `#` as opening a comment and the section number is silently lost.

#### Scenario: The run output is requested
- **WHEN** the extraction emits its run output
- **THEN** each capability carries its priority and its rules bullets, and the extraction mode is included

#### Scenario: The committed artifact is requested
- **WHEN** the extraction emits the committed artifact
- **THEN** each capability carries only its source and title, and the extraction mode is absent

#### Scenario: A source is emitted
- **WHEN** a composite source is written to the committed artifact
- **THEN** it is quoted, and reading the file back yields the section number intact

### Requirement: A capability leaving the corpus is reported

Re-running the extraction against an existing snapshot SHALL report any capability that snapshot carries and the corpus no longer holds, rather than dropping it. A renumbered section and a deleted one are indistinguishable from the extraction, and only a person can say which happened.

This is the only purpose the merge serves, now that nothing in the artifact is authored: without a prior snapshot to compare against, a deletion is invisible.

A snapshot written before the source and section were joined into one reference SHALL still be read, so an existing file reports its removals instead of reporting every capability as new.

#### Scenario: A capability leaves the corpus
- **WHEN** the prior snapshot carries a capability the corpus no longer holds
- **THEN** it is reported as removed rather than dropped

#### Scenario: The corpus still holds everything
- **WHEN** every capability in the prior snapshot is still present
- **THEN** nothing is reported as removed

#### Scenario: A prior snapshot uses the separate source and section form
- **WHEN** the prior snapshot keys a capability on a separate source and section
- **THEN** it is read as the equivalent composite reference, and its removals still surface

#### Scenario: A prior snapshot cannot be parsed
- **WHEN** the file given to merge is not readable as YAML
- **THEN** the extraction fails rather than silently treating every capability as new

### Requirement: The corpus is never edited

The extraction SHALL be read-only over the PRD corpus. It writes its own artifact and nothing else.

#### Scenario: A capability section is too vague to describe
- **WHEN** a capability's PRD section is unclear or incomplete
- **THEN** it is reported and the user is directed to `prd-clarify` or `prd-propose`, rather than the PRD being edited


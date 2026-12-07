## ADDED Requirements

### Requirement: A capability carries a stable id

Every capability SHALL carry an id, unique across the snapshot, and the id SHALL be what a journey's coverage list names. A section number is location; the id is identity, and a reference to a capability SHALL not have to move when the corpus renumbers the section describing it.

The id SHALL be generated from the capability's title on first extraction, folding diacritics rather than dropping them, and SHALL then be frozen: re-running the extraction against an existing snapshot carries each id forward, matching on source first and title second. A generated id MAY be shortened by hand and SHALL be preserved as written, because a generated slug is a first guess and a reference target is typed by people.

Where two capabilities would generate one id, the later SHALL be suffixed, in the extraction's own ordering so the result is deterministic. An id already present in the prior snapshot SHALL win the unsuffixed spelling over one being generated, because something may already reference it.

Running the extraction without a prior snapshot SHALL regenerate every id, so the merge is required rather than optional for any corpus whose snapshot already exists.

#### Scenario: A capability is extracted for the first time
- **WHEN** no prior snapshot carries it
- **THEN** its id is generated from its title

#### Scenario: A title is reworded
- **WHEN** a capability's title changes and its section does not
- **THEN** the id is carried forward unchanged, matched on its source

#### Scenario: A section is renumbered
- **WHEN** a capability's section number changes and its title does not
- **THEN** the id is carried forward unchanged, matched on its title

#### Scenario: A title and a section both change
- **WHEN** neither the source nor the title of a prior capability matches anything extracted
- **THEN** a fresh id is generated and the prior capability is reported as removed, because a deletion and a simultaneous rewording-plus-renumbering are indistinguishable

#### Scenario: An id was shortened by hand
- **WHEN** the prior snapshot carries an id that the title would not generate
- **THEN** it is preserved exactly as written

#### Scenario: Two capabilities share a title
- **WHEN** two capability sections carry the same title
- **THEN** each receives a unique id, and the suffixed one is chosen deterministically

#### Scenario: An authored id collides with a generated one
- **WHEN** a prior snapshot's id is what another capability's title would generate
- **THEN** the prior capability keeps it and the other is suffixed

#### Scenario: A prior snapshot predates ids
- **WHEN** the merged snapshot's rows carry no id
- **THEN** ids are generated for every capability and nothing is reported as removed

#### Scenario: The extraction runs twice over an unchanged corpus
- **WHEN** the second run merges the first run's output
- **THEN** the two outputs are identical

## MODIFIED Requirements

### Requirement: Capability sections are extracted into a snapshot

The system SHALL extract, from a PRD corpus, every numbered capability section together with where it is written and what it is called.

A capability is located by one composite reference, `file.md#section` — one field, because it is one location. It is *identified* by its id, which is what a journey's coverage list points at and what survives the section being renumbered. A capability section is a heading whose text begins with a dotted number, at any heading level, so a corpus that nests its numbering more or less deeply than another still parses. `<root>/changes/` is excluded, because proposal scaffolding is not corpus.

Which headings count as capabilities SHALL come from the template bundle's `capability` role where one resolves. Where none does, every numbered heading is taken and the extraction SHALL report which mode it ran in, because the corpus least likely to declare a bundle is the one most likely never to have been triaged.

#### Scenario: A corpus is extracted with a bundle
- **WHEN** the extraction runs over a corpus whose bundle declares a capability role
- **THEN** only sections under that role are returned, each with an id, a composite source and its title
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

The snapshot SHALL carry no field stating whether a capability needs end-to-end coverage — no verdict, no stance, no classification, and nothing meaning "not yet decided".

Such a field can only agree with the journey set or contradict it: a verdict of "needs one" on a capability some journey covers repeats what the journey says, and a verdict of "needs none" on one a journey covers is a contradiction. A snapshot regenerated from the corpus on every run is also the wrong home for an authored answer; the id is the one authored field it carries, and that is as much as the merge can be asked to protect.

The decision SHALL instead be recorded in the journey set, which holds it together with the rationale behind it. That is not this field returning: the rationale is content nothing else in the corpus holds, and the flag travelling with it is validated against the journeys rather than trusted.

#### Scenario: A snapshot is emitted
- **WHEN** the extraction writes the committed artifact
- **THEN** it carries no verdict, stance or classification field of any kind

#### Scenario: A capability needs no browser coverage
- **WHEN** a capability is deliberately left to a cheaper test lane
- **THEN** that answer is recorded in the journey set, not here

### Requirement: The committed artifact is narrower than the run output

The extraction SHALL emit two shapes. The run output SHALL carry the priority the PRD states, the bullets under its rules block, and the extraction mode, because those are what a person reads while drafting a journey's steps. The committed artifact SHALL carry only each capability's id, source and title, with the id first, because the id is the row's identity.

Priority is withheld from the file because it answers whether a thing gets built and when, which is a different question from whether a user can work around it, and carrying both invites answering one with the other. Rules bullets are withheld because they would be a second, lossy copy of the corpus, free to drift from it. A line number is withheld because it churns a committed file on every edit above it. The corpus root is withheld because it resolves to an absolute path, naming the machine that ran the extraction.

A composite source SHALL be emitted quoted: unquoted, YAML reads `#` as opening a comment and the section number is silently lost.

#### Scenario: The run output is requested
- **WHEN** the extraction emits its run output
- **THEN** each capability carries its priority and its rules bullets, and the extraction mode is included

#### Scenario: The committed artifact is requested
- **WHEN** the extraction emits the committed artifact
- **THEN** each capability carries only its id, source and title, and the extraction mode is absent

#### Scenario: A source is emitted
- **WHEN** a composite source is written to the committed artifact
- **THEN** it is quoted, and reading the file back yields the section number intact

### Requirement: A capability leaving the corpus is reported

Re-running the extraction against an existing snapshot SHALL report any capability that snapshot carries and the corpus no longer holds by either its source or its title, rather than dropping it. A removal and a simultaneous rewording-plus-renumbering are indistinguishable from the extraction, and only a person can say which happened.

The merge SHALL serve two purposes: this report, and carrying each capability's id forward. A snapshot whose ids are regenerated is one whose every journey reference may dangle, so the merge is not optional once a snapshot exists.

A snapshot written before the source and section were joined into one reference SHALL still be read, so an existing file reports its removals instead of reporting every capability as new.

#### Scenario: A capability leaves the corpus
- **WHEN** the prior snapshot carries a capability the corpus no longer holds under any title
- **THEN** it is reported as removed rather than dropped

#### Scenario: A section is renumbered
- **WHEN** a prior capability's source is absent but its title is still present
- **THEN** its id is carried to the renumbered section and nothing is reported as removed

#### Scenario: The corpus still holds everything
- **WHEN** every capability in the prior snapshot is still present
- **THEN** nothing is reported as removed

#### Scenario: A prior snapshot uses the separate source and section form
- **WHEN** the prior snapshot keys a capability on a separate source and section
- **THEN** it is read as the equivalent composite reference, and its removals still surface

#### Scenario: A prior snapshot cannot be parsed
- **WHEN** the file given to merge is not readable as YAML
- **THEN** the extraction fails rather than silently treating every capability as new

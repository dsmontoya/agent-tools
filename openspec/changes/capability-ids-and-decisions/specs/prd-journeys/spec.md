## ADDED Requirements

### Requirement: Every capability takes a recorded decision

The journey set SHALL carry one decision per capability, naming the capability by id, stating whether it carries a journey, and giving the rationale for that answer. The rationale SHALL be required for both answers: "it has a journey" is not a reason, and neither is "it does not".

A journey states that a path deserves a browser, and for a capability some journey covers it remains the verdict. It cannot state the opposite, and the opposite is most of a corpus — so without a recorded decision, a capability deliberately left to a cheaper lane and a capability nobody has considered are the same absence, and the reasoning that settled the first lives outside the corpus and is re-derived on every run.

The flag SHALL be checked against the journeys rather than believed. A decision that disagrees with them SHALL fail, because one of the two is stale and nothing automatic can say which. This is the only honest way to carry a field whose value is derivable: the derivation becomes a consistency guard, and it travels with a rationale that is not derivable at all.

A capability with no decision SHALL be reported and SHALL NOT fail, because writing a rationale is a judgment and this system makes none. A decision naming a capability the snapshot does not hold, and a capability decided more than once, SHALL both fail.

#### Scenario: A capability is deliberately excluded
- **WHEN** a capability carries no journey and a decision records why
- **THEN** the set is accepted and the capability is not reported as undecided

#### Scenario: A decision claims a journey that does not exist
- **WHEN** a decision states a capability carries a journey and no journey covers it
- **THEN** the check fails and names the capability

#### Scenario: A decision denies a journey that does exist
- **WHEN** a decision states a capability carries no journey and some journey covers it
- **THEN** the check fails and names the capability

#### Scenario: A capability has no decision
- **WHEN** the snapshot holds a capability no decision names
- **THEN** it is reported as undecided and the check still passes

#### Scenario: A decision carries no rationale
- **WHEN** a decision states only a capability and a flag
- **THEN** it is rejected, because the rationale is the content the record exists to hold

#### Scenario: A decision's flag is not a boolean
- **WHEN** a decision's flag is neither true nor false
- **THEN** it is rejected rather than read as either, because guessing decides the question

#### Scenario: A decision names an unknown capability
- **WHEN** a decision names a capability id the snapshot does not hold
- **THEN** the check fails

#### Scenario: One capability is decided twice
- **WHEN** two decisions name the same capability
- **THEN** the check fails

#### Scenario: The set is emitted
- **WHEN** the journey set is written
- **THEN** its decisions are sorted by capability, each carrying its capability, flag and rationale in that order

## MODIFIED Requirements

### Requirement: A journey is a path a user cannot work around

A journey SHALL be an ordered path a user walks to accomplish a goal, and the set of journeys SHALL be the end-to-end set. Authoring a journey IS the statement that the behavior deserves a browser; the reason it was reached is recorded beside it as a decision.

Journey-ness SHALL be decided by whether a user is blocked when the behavior fails, never by importance — importance is what the PRD's priority marker already records, and it answers a different question. The two come apart in both directions: a low-priority capability can carry a journey because there is no other way to reach what it offers, and a business-critical one can carry none because nothing a user does runs through it.

The delivery surface SHALL be irrelevant to the judgment. A command-line tool, an administrator screen and an API are all surfaces. Neither "it has no interface" nor "it is not built yet" is a reason: a PRD describes unbuilt product as readily as shipped product, and its requirements are as derivable either way.

#### Scenario: A capability can be worked around
- **WHEN** a user can get what they came for another way
- **THEN** the capability is a refinement and carries no journey

#### Scenario: A capability is reached only one way
- **WHEN** there is no other path to what the capability offers
- **THEN** it carries a journey, whatever priority its PRD section states

#### Scenario: A capability has no interface yet
- **WHEN** a capability's requirements are stated but no interface exists
- **THEN** the judgment is made on the requirements alone, and the absence of an interface is not recorded in the journey set

#### Scenario: A capability is reached by a command rather than a screen
- **WHEN** a capability's only surface is a command-line tool or a scheduled job
- **THEN** that is a surface, and the judgment turns on whether a user is blocked when it fails

### Requirement: A journey carries five fields

A journey SHALL carry an identifier, its actors, a goal, ordered steps, and the capabilities it covers.

The identifier is identity across rewording, so a reworded goal is not read as a deletion plus an addition. The goal is the title of the test that proves the journey, and is the only join between the journey set and a suite. Coverage names the capabilities the journey exercises, which is coverage rather than provenance — a journey may exercise a capability it was not drafted from.

Coverage SHALL name each capability by its id, never by the composite source of the section describing it. A section number is location, and a renumbered PRD would otherwise force an edit to every journey naming it despite no requirement having changed.

No outcome field SHALL exist: an outcome restates either the goal or one of the steps.

#### Scenario: A journey is emitted
- **WHEN** the journey set is written
- **THEN** each journey carries exactly its identifier, actors, goal, steps and coverage, in that order, sorted by identifier

#### Scenario: A journey states no goal
- **WHEN** a journey carries no goal
- **THEN** it is rejected, because the goal is the test title and without it nothing joins to the suite

#### Scenario: A journey covers nothing
- **WHEN** a journey names no capability
- **THEN** it is rejected

#### Scenario: Two journeys share an identifier
- **WHEN** two journeys carry the same identifier
- **THEN** the set is rejected

#### Scenario: Coverage names a section rather than a capability
- **WHEN** a journey's coverage holds a composite source reference
- **THEN** it is rejected as unresolved, and reported with the fact that coverage names an id

### Requirement: Coverage is checked against the snapshot in both directions

Every capability a journey claims to cover SHALL resolve to a capability id in the snapshot. A reference that resolves to nothing SHALL fail: the journey is claiming something nobody can open. A reference shaped like a composite source SHALL be reported with that fact, because it was the correct spelling before ids existed and the correction is mechanical.

Every capability with no recorded decision SHALL be reported, and SHALL NOT fail. The question is asked on every run, so it cannot go unasked, while the answer — once given — is stored rather than re-derived.

A capability covered by more than one journey SHALL be treated as covered, not as duplicated: two paths through one capability is reuse working.

A snapshot whose capabilities carry no ids SHALL be refused, naming the command that regenerates it, rather than read as holding no capabilities — an empty snapshot would report every journey as dangling and describe a corrupt corpus instead of an outdated file.

#### Scenario: A coverage reference does not resolve
- **WHEN** a journey covers a capability id the snapshot does not hold
- **THEN** the check fails and names the journey and the reference

#### Scenario: A coverage reference is a composite source
- **WHEN** a journey's coverage reference contains a section separator
- **THEN** the failure also reports that coverage now names a capability id

#### Scenario: A capability is covered by two journeys
- **WHEN** two journeys both cover one capability
- **THEN** it is treated as covered and neither journey is reported as redundant

#### Scenario: The snapshot predates capability ids
- **WHEN** the snapshot's capabilities carry no ids
- **THEN** the check refuses the file and names how to regenerate it

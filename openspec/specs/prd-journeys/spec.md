# prd-journeys Specification

## Purpose
TBD - created by archiving change split-capabilities-and-journeys. Update Purpose after archive.
## Requirements
### Requirement: A journey is a path a user cannot work around

A journey SHALL be an ordered path a user walks to accomplish a goal, and the set of journeys SHALL be the end-to-end set. Authoring a journey IS the statement that the behavior deserves a browser; no separate verdict is recorded anywhere.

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

### Requirement: A journey carries five fields and no verdict

A journey SHALL carry an identifier, its actors, a goal, ordered steps, and the capabilities it covers.

The identifier is identity across rewording, so a reworded goal is not read as a deletion plus an addition. The goal is the title of the test that proves the journey, and is the only join between the journey set and a suite. Coverage names the capabilities the journey exercises, which is coverage rather than provenance — a journey may exercise a capability it was not drafted from.

No verdict field SHALL exist, because the journey is the verdict. No outcome field SHALL exist either: an outcome restates either the goal or one of the steps.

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

### Requirement: Steps are prose, not references to stated rules

A journey's steps SHALL be written prose describing the actor's actions in order, and SHALL NOT be references to individual rules a PRD states.

A PRD's rules are assertions, and assertions cannot be sequenced. Some are mutually exclusive branches requiring different fixtures. Some carry preconditions that conflict, so walking one then the next would require a reset rather than a step. Most hold at a point in a path rather than occupying one. A path is made of the actor's verbs, which the rules do not contain.

Steps SHALL be drafted from the capability's narrative prose, which is where flows are written, with its rules read as what the steps must assert. Traceability SHALL live in the coverage list, at capability grain — coarse enough to survive a rewording, and sufficient to answer which journeys reach a capability.

#### Scenario: A journey is drafted
- **WHEN** a journey's steps are written
- **THEN** they are ordered actions in prose, drafted from the capability's narrative prose

#### Scenario: A rule states a mutually exclusive case
- **WHEN** two rules describe alternative outcomes of the same surface
- **THEN** they are not consecutive steps, and are proven by whichever lane is cheapest rather than by position in a path

#### Scenario: A path needs a step the corpus does not describe
- **WHEN** a journey requires an action no capability's prose describes
- **THEN** it is reported as a finding about the PRD and the user is directed to `prd-clarify`, rather than the step being invented

### Requirement: One journey carries several actors where the path does not differ

Where a path is identical and only the walker's identity differs, it SHALL be one journey carrying several actors, rather than several journeys with identical steps. Two identical step lists state that by coincidence; an actor list states that the path is actor-invariant, which is usually the requirement itself.

Where the steps diverge by identity, those SHALL be separate journeys. Where the identity is itself what is being proven — a gate that turns someone away — that SHALL NOT be a journey at all, being one trigger and one observation, and modelling gates as journeys is what makes the set grow without bound.

Actors SHALL be validated against the corpus personas plus an implicit anonymous actor, which catches a typo without pretending to derive the set. Where the corpus publishes no personas, the check SHALL be skipped rather than failing every journey against nothing.

#### Scenario: A path is walked by two kinds of user
- **WHEN** the same steps and the same outcome apply to an anonymous visitor and a signed-in buyer
- **THEN** it is one journey naming both actors, and a run is expected per actor

#### Scenario: A path diverges by identity
- **WHEN** one kind of user is stopped partway and another proceeds
- **THEN** they are separate journeys, because the step lists differ

#### Scenario: An actor no persona names
- **WHEN** a journey names an actor the corpus personas do not list
- **THEN** it is reported, without failing the run

#### Scenario: The corpus publishes no personas
- **WHEN** no personas document exists in the corpus
- **THEN** the actor check is skipped

### Requirement: Coverage is checked against the snapshot in both directions

Every capability a journey claims to cover SHALL resolve to a capability in the snapshot. A reference that resolves to nothing SHALL fail: the journey is claiming a section nobody can open, which is usually a renumbered PRD section.

Every capability no journey covers SHALL be reported, and SHALL NOT fail. Each is either legitimately cheaper to prove in another lane or a path nobody noticed, and only a person can say which. This report is what replaces a stored "undecided" verdict: the question is asked on every run, so it cannot go unasked, while no answer has to be stored and kept current.

A capability covered by more than one journey SHALL be treated as covered, not as duplicated: two paths through one capability is reuse working.

#### Scenario: A coverage reference does not resolve
- **WHEN** a journey covers a capability the snapshot does not hold
- **THEN** the check fails and names the journey and the reference

#### Scenario: A capability is covered by no journey
- **WHEN** the snapshot holds a capability no journey covers
- **THEN** it is reported and the check still passes

#### Scenario: A capability is covered by two journeys
- **WHEN** two journeys both cover one capability
- **THEN** it is treated as covered and neither journey is reported as redundant

### Requirement: The set is flat, and the corpus is never edited

A journey SHALL carry no rank of its own. Once a path is in the set, the suite covers it or it does not, and a rank inside the set has no reader.

A journey SHALL NOT be assigned a test lane. The journey set is the end-to-end set by definition; whatever is not on a path is proven by whichever lane is cheapest, which is the consuming repository's decision.

The skill SHALL be read-only over the PRD corpus. A journey describing product the application does not yet have SHALL be kept, not removed: the set states what must be proven, and such a journey fails until the product matches its PRD or the PRD is amended.

#### Scenario: A journey is authored
- **WHEN** a journey enters the set
- **THEN** it carries no priority, rank or lane assignment

#### Scenario: A journey describes product that does not exist
- **WHEN** a capability's prose describes a flow the application has not implemented
- **THEN** the journey is kept and the divergence is surfaced, rather than the journey being dropped to match the implementation


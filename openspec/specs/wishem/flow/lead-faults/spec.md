# wishem/flow/lead-faults Specification

## Purpose

The flow uses the lead fault pool: the lead agent records its own faults, and each retrospective rotates the pool, reviews it, and uses the real faults as facts.

## Requirements

### Requirement: The retrospective rotates and reviews the fault pool

Step 1 of the retrospective procedure SHALL tell the lead agent to run `lead-fault.mjs rotate`, and, when it prints a pool file, to run `lead-fault-review.mjs` with that file. The real faults of the notes file that the reviewer writes SHALL be facts of the period.

#### Scenario: A pool exists

- **WHEN** the lead agent does step 1 and `lead-fault.mjs rotate` prints a pool file
- **THEN** the lead agent runs `lead-fault-review.mjs <pool file>` and reads the notes file of its last output line

#### Scenario: No pool exists

- **WHEN** `lead-fault.mjs rotate` prints `no pool file: nothing to rotate`
- **THEN** the lead agent runs no reviewer, and the fact of the period is "lead faults: no pool"

#### Scenario: The reviewer fails

- **WHEN** `lead-fault-review.mjs` exits with a code that is not 0
- **THEN** the lead agent records the failure as a fact, and the moved pool file stays in `lead-faults/done/`

### Requirement: The retrospective uses the reviewed faults

Step 2 SHALL find the cause of each real fault of the notes file. Step 7 SHALL put the heading line of the notes file, or the fact of no pool or of a failed reviewer, in the result comment on Process notes.

#### Scenario: The result comment has the lead faults

- **WHEN** the lead agent writes the result comment of step 7
- **THEN** the comment holds the line `## Lead faults (...)` of the notes file, or the fact of no pool or of the failed reviewer

### Requirement: The lead agent adds its own faults

The lead card SHALL tell the lead agent to add each fault of its own that it finds with `lead-fault.mjs add --source lead`.

#### Scenario: The card has the instruction

- **WHEN** the lead agent reads section "The record" of the lead card
- **THEN** the section holds the command `lead-fault.mjs add --source lead`

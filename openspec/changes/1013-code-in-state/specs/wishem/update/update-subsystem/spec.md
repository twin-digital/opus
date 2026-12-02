# Spec Delta

## MODIFIED Requirements

### Requirement: The scripts port sends the current code after a rewind

With no digest of the code of the state, after each rewind, the scripts port SHALL send the accepted load first, and then the last load. For each load: when `version` of the part `update` is not the version of the load, or when the load succeeded and `reloadError` is not `null`, the port SHALL send `update/reload` with that version. When the load failed and `reloadError` does not hold its message, the port SHALL send `update/reload-failed` with that message. These inputs SHALL come before each input of a timer after the rewind.

#### Scenario: A step back across a reload

- **WHEN** a construct applies a tick, a reload to the version 2, and `hub/rewind` to the state before the tick
- **THEN** the record holds `update/reload` with the version 2 after the `hub/rewind`, with no `time/advance` between them, and the next tick runs the handlers of the version 2

#### Scenario: A rewind that removes the cause of a refused reload

- **WHEN** the hub refuses `update/reload` with the version 2 because a handler of `reload` writes through a reference with no target, and `hub/rewind` returns to a state in which the target exists
- **THEN** the port sends `update/reload` with the version 2 after the `hub/rewind`, and `version` is 2

#### Scenario: A rewind in the turn of a refused load

- **WHEN** the version 2 is loaded, the hub refuses a later `update/reload`, and `hub/rewind` to a state before the version 2 applies in the same turn as that load
- **THEN** the port sends `update/reload` with the version 2 in the same drain as the `hub/rewind`, and no handler of the version 1 runs for an input after the `hub/rewind`

#### Scenario: The accepted code runs first

- **WHEN** a rewind sends the accepted load and then the last load
- **THEN** the handlers of `reload` of the accepted code run first, and can give a fault, or cause the refusal again; after a failed load and a later refused load, each rewind adds one more `update/reload-failed`; a load that queues behind a rewind in a listener runs again after the rewind; a listener that resumes the clock after each pause makes the drain endless, and a user of the port SHALL NOT do this

#### Scenario: A step back to a position after a corrected failure

- **WHEN** a load fails (`reloadError` is set), a later `update/reload` with the same version corrects it, and then a rewind returns to a position between the failure and the correction
- **THEN** the port sends `update/reload` with the last version after the `hub/rewind`, and `reloadError` is `null`

#### Scenario: A rewind to before the start across a reload

- **WHEN** a construct loaded the version 2 after `update/start`, and `hub/rewind` returns to the sequence number 0
- **THEN** the record holds `hub/rewind`, `update/reload` with the version 2, and then `update/start` (the reload comes first), and the handler of `start` of the version 2 runs, and no handler of the version 1 runs

#### Scenario: A rewind with no reload

- **WHEN** a construct that loaded only the version 1 rewinds
- **THEN** the port sends no `update/reload`

## ADDED Requirements

### Requirement: The scripts port follows the code of the state

A scripts port can get the digest of the code of the state. After a rewind, when that digest is the digest of the part `update`, or the rewind changed it, the version of the part SHALL take the place of the last version. When the digest of the code of the state becomes the digest of the last load, and the part `update` has a different digest, the port SHALL send `update/reload` with the last load.

#### Scenario: A rewind that restores the code

- **WHEN** a port loaded the version 2, the digest of the code becomes the one of the version 2, and a rewind returns to a position with the version 1 and its digest of the code
- **THEN** the port sends no `update/reload` and no `update/reload-failed`, and no handler of the version 2 runs

#### Scenario: A hand edit that comes back after the rewind

- **WHEN** after that rewind, the digest of the code of the state becomes the digest of the version 2 again, and the process loads nothing
- **THEN** the port sends one `update/reload` with the version 2

#### Scenario: A digest that does not agree

- **WHEN** a rewind does not change the digest of the code of the state, and returns to a position whose part `update` does not have that digest
- **THEN** the port sends the last version as with no digest

#### Scenario: A restored position with a failed reload

- **WHEN** a rewind returns to a position with a `reloadError` whose part `update` has the digest of the code of the state, and the last load succeeded
- **THEN** the port sends `update/reload` with the version of the part, and `reloadError` is `null`

#### Scenario: A rewind to a position with code that does not load

- **WHEN** a port has the good version 2 and then a failed load of a bad code, a rewind returns to the version 1 and the process loads it as the version 3, and a second rewind returns to the bad position
- **THEN** the part has the version 2, the port sends no `update/reload` with the version 1 or 3, and no handler of them runs

### Requirement: The scripts port sends no load of undone code

When a rewind changes the digest of the code of the state, each earlier digest of it SHALL be undone, except the new one. The port SHALL send no input for a load with an undone digest while the digest of the code of the state is a different one, and SHALL answer the load with success. When that digest becomes the digest of the code of the state again, the port SHALL send `update/reload` with the load, when it is the last load. A load whose digest the state never had SHALL be sent.

#### Scenario: A load in progress at a rewind

- **WHEN** the state has the code X, a load of X is in progress, a rewind returns to the code W, and the load of X then ends
- **THEN** the port sends no `update/reload` for X, the load gets a result with success, and no handler of X runs

#### Scenario: The load of an earlier edit

- **WHEN** the state had the codes X and then Y, a load of X is in progress, and a rewind returns to the code W
- **THEN** the port sends no `update/reload` for X

#### Scenario: The undone code comes back

- **WHEN** after that rewind the digest of the code of the state becomes the one of X, and X is the last load
- **THEN** the port sends one `update/reload` with that load

#### Scenario: A load that the state never had

- **WHEN** after that rewind a load with a digest ends that the code of the state never had
- **THEN** the port sends `update/reload` with that load

### Requirement: A library can hold chosen versions

The package `update` SHALL make a library from a map of versions and sets. The library SHALL give no set for a version that the map does not have, also when a later version exists. The version of an added set SHALL be one more than the last version.

#### Scenario: A gap

- **WHEN** a test makes a library with the versions 1 and 4
- **THEN** `get(1)` and `get(4)` give their sets, `get(2)` gives none, `latest` is 4, and an added set gets the version 5

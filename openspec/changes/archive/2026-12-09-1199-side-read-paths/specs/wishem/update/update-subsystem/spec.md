# Spec Delta

## ADDED Requirements

### Requirement: A reload from a version that the process knows only by its digests

A library can hold a version only by its digests (the digest of the set and the digest of each script). When the part `update` has such a version, the update subsystem SHALL apply `update/reload` of a loaded version, with the changed scripts that the digests give. It SHALL refuse each other input, and a reload while the part holds a fault, with `The version <n> of the scripts is not loaded in this process.`

#### Scenario: A reload from a version of digests

- **WHEN** the library holds the version 3 by its digests and the version 4 with its code, the part `update` has the version 3, and an input subsystem sends `update/reload` with the version 4
- **THEN** the part has the version 4, and only the components of the scripts whose digests differ get `reload`

#### Scenario: Another input at a version of digests

- **WHEN** the library holds the version 3 by its digests, the part `update` has the version 3, and an input subsystem sends `time/advance`
- **THEN** the result is `invalid`, a problem says `The version 3 of the scripts is not loaded in this process.`, and the part `update` does not change

#### Scenario: A digest that differs

- **WHEN** the library holds the version 3 by its digests, and the part `update` has the version 3 with another digest
- **THEN** `update/reload` is `invalid` with `The version 3 of the scripts in this process is not the version of the record.`

# Spec Delta

## ADDED Requirements

### Requirement: The example groups are the groups of the fixture

The `groups` of `run-config.example.json` SHALL be one group for each animation of the manifest of the fixture, with its frames; one group `shield-block` with `shield-block`, `shield-block-2`, and `shield-block-3`; and one group `floor` with the 12 floor tiles of the manifest. The README of `@thrashplay/wishem-image-trial` SHALL name these groups.

#### Scenario: The groups of the fixture of image trial 2

- **WHEN** a test reads the groups of `run-config.example.json` and the manifest of the fixture
- **THEN** the groups are `enemy-a`, `enemy-b`, `enemy-c`, and `explosion` with the frames of their animation, `shield-block` with its three slots, and `floor` with the 12 floor tiles of the manifest

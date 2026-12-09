# Spec Delta

## ADDED Requirements

### Requirement: The code part has the role tests

The code part SHALL have a third role, `tests`, with paths `tests/<file>`. In `tests`, a code file name SHALL be `<name>.playtest.json`, where `<name>` is 1 to 64 characters of lower-case letters, digits, and single hyphens, with no hyphen at the start or at the end. The other rules of a code file name and the limits of the code part SHALL apply to `tests`.

#### Scenario: Names of kept play-tests

- **WHEN** a test checks `count-adds-one.playtest.json`, `a1.playtest.json`, `Count.playtest.json`, `-a.playtest.json`, `a--b.playtest.json`, `a.json`, and `count.ts` for `tests`
- **THEN** only `count-adds-one.playtest.json` and `a1.playtest.json` are code file names

#### Scenario: An input that sets a kept play-test

- **WHEN** an input `set-files` of the code part sets `tests/count-adds-one.playtest.json`
- **THEN** the code part holds the path with its text

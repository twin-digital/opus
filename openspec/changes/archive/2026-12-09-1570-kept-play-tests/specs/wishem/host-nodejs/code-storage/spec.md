# Spec Delta

## ADDED Requirements

### Requirement: The code storage keeps the folder of the kept play-tests

The code folders SHALL have an optional folder `tests`. When it is given, the code storage SHALL read, watch, and write it as it does the scripts folder and the views folder, with the name rule of the role `tests`. A file of the folder that does not follow the rule SHALL NOT be state.

#### Scenario: The first read of the folder

- **WHEN** a construct starts with a tests folder that holds `count-adds-one.playtest.json` and `notes.txt`
- **THEN** the code part holds `tests/count-adds-one.playtest.json` and no path of `notes.txt`

#### Scenario: A change of the code part writes the file

- **WHEN** an input sets `tests/count-adds-two.playtest.json` in the code part
- **THEN** the storage writes `count-adds-two.playtest.json` in the tests folder

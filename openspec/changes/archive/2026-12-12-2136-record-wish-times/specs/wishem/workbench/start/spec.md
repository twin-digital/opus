## ADDED Requirements

### Requirement: The start script keeps the time record of each wish

The start script SHALL write the time record of each wish to `.wishem/wish-times/<wish>.json` of the workbench model folder, as JSON with `version` 1. It SHALL write a temporary file and rename it. After each write, it SHALL remove the oldest files by modification time until the folder holds at most 200 record files.

#### Scenario: A wish ends

- **WHEN** a wish of the scripted adapter ends with 3 tool calls
- **THEN** the file `.wishem/wish-times/<wish>.json` of the model folder holds `version` 1, the wish ID, the totals, and 3 call rows

#### Scenario: The folder holds 200 records

- **WHEN** the folder holds 200 record files, and one more wish ends
- **THEN** the folder holds 200 record files, and the oldest file is gone

### Requirement: A failed write of a time record does not stop the workbench

When the write of a time record fails, the start script SHALL write the line `wishem: .wishem/wish-times/<wish>.json cannot be written: <message>`, and the workbench SHALL go on. The next wish SHALL try to write again.

#### Scenario: The folder cannot be made

- **WHEN** `.wishem/wish-times` of the model folder is a file and not a folder, and a wish ends
- **THEN** the terminal gets the line `wishem: .wishem/wish-times/<wish>.json cannot be written: <message>`, and the wish entry has its end status

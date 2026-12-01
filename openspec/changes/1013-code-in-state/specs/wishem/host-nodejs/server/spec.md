# Spec Delta

## ADDED Requirements

### Requirement: startConstruct can keep code

`startConstruct` SHALL take the code folders of the model and of the product: a scripts folder, a views folder, or both. It SHALL add the part `code` for the folders of the model and `product-code` for the folders of the product, and SHALL keep each one with a code storage. It SHALL repair the folders before it reads them. With no code folder, it SHALL add no code part. Code folders of a product with no product SHALL fail the start.

#### Scenario: Both targets

- **WHEN** a test starts a construct with a product and the code folders of both targets
- **THEN** the hub has the parts `code` and `product-code` with the texts of the files

#### Scenario: No code folder

- **WHEN** a test starts a construct with no code folder
- **THEN** the hub has no code part, and no code folder is watched

#### Scenario: A start after a crash

- **WHEN** a construct starts with a scripts folder in which a write of `Color.ts` was cut after the move
- **THEN** `Color.ts` is at its path, and the part has it

#### Scenario: A failed start

- **WHEN** a start with code folders fails because the port is in use
- **THEN** no watch, no port, and no temporary file of the code storage remains

### Requirement: startConstruct can keep a folder that is only read

The caller of `startConstruct` MAY name code folders that are only read (`wishem/host-nodejs/code-storage`). The start, the run, and the stop of the construct SHALL change nothing in them.

#### Scenario: A folder that is only read

- **WHEN** a test starts a construct with a views folder that is only read, a person edits a view, and a rewind returns to the state before
- **THEN** the part `code` has the text of the folder, and the file keeps the edit

### Requirement: The link of a construct with code refuses the inputs that change code

The link of a construct with code SHALL refuse the input `set-files` of each of its code parts for each client.

#### Scenario: A real link

- **WHEN** a WebSocket client of a construct with code sends `code/set-files` with a new text of a file
- **THEN** the result has the reason `not-permitted`, the record does not change, and the file on the disk does not change

#### Scenario: A rewind of code through the link

- **WHEN** a hand edit changed a file, and a WebSocket client sends `hub/rewind` to the position before it
- **THEN** the result is accepted, and the file has the earlier text

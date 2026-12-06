# Spec Delta

## Purpose

Defines the routes of the secrets that the workbench process serves to the page, and the panel `Settings` of the workbench page, whose group `Secrets` shows the names of the secrets and replaces and removes a secret. No route and no element of the panel gives a value.

## ADDED Requirements

### Requirement: The workbench uses one secret store

The `start` script SHALL use the secret store of `wishem/host-nodejs/secret-store`, or the file of its option `secretsFile`, which only a test sets. It SHALL print `wishem: secret store at <file>` before the line of the address of the page. The start SHALL NOT read or write the file.

#### Scenario: The start line

- **WHEN** `WISHEM_SECRETS_FILE` is `/tmp/w950/secrets.json`, and the workbench starts
- **THEN** the terminal shows `wishem: secret store at /tmp/w950/secrets.json`, and the file does not exist after the start

### Requirement: The route GET gives the names

`GET /@wishem/secrets` SHALL answer 200 with `{ "file": "<file>", "names": [...] }`, the names in sorted order, and the header `Cache-Control: no-store`. A store that is not correct SHALL give 500 with `{ "error": "<text of the store error>" }`. A request with an `Origin` header that is not local SHALL get 403.

#### Scenario: Two secrets

- **WHEN** the store holds `fake-image` and `retro-diffusion`, and the page sends `GET /@wishem/secrets`
- **THEN** the answer is 200 with the two names and the file, and its body holds no value

### Requirement: The route PUT sets a value

`PUT /@wishem/secrets/<name>` with an `Origin` header of the page, `Content-Type: application/json`, and the body `{ "value": "<value>" }` of at most 16384 bytes SHALL set the secret and answer 200 with `{ "names": [...] }`. A missing or foreign origin SHALL give 403, another content type 415, a body that is too large 413, and a body, a name, or a value that is not correct 400 with the problem text.

#### Scenario: Add a key

- **WHEN** the page sends `PUT /@wishem/secrets/fake-image` with `{ "value": "fake-key-5f2c" }`
- **THEN** the answer is 200 with `{ "names": ["fake-image"] }`, the store holds the value, and the body of the answer does not hold `fake-key-5f2c`

#### Scenario: A short value

- **WHEN** the page sends the value `abc`
- **THEN** the answer is 400 with `{ "error": "A secret value has 8 to 4096 characters and no line break or control character." }`

#### Scenario: A foreign page

- **WHEN** a request has the header `Origin: https://example.com`
- **THEN** the answer is 403, and the store does not change

### Requirement: The route DELETE removes a secret

`DELETE /@wishem/secrets/<name>` with an `Origin` header of the page SHALL remove the secret and answer 200 with `{ "names": [...] }`. A name that the store does not hold SHALL give 404 with `{ "error": "The secret store has no secret \"<name>\"." }`. A missing or foreign origin SHALL give 403. Another method on a route SHALL give 405.

#### Scenario: Remove a key

- **WHEN** the store holds `fake-image`, and the page sends `DELETE /@wishem/secrets/fake-image`
- **THEN** the answer is 200 with `{ "names": [] }`, and the file holds no value of `fake-image`

### Requirement: No route, line, or record gives a value

No answer of a route, no line of the terminal, no error text, no input of the record, no part of the joined state, and no file of the project SHALL hold a value of a secret.

#### Scenario: The record and the files after a set

- **WHEN** the workbench runs for a project, and the page sets `fake-image` to `fake-key-5f2c` and replaces it with `fake-key-7a91`
- **THEN** the answers, the lines of the terminal, the record, the joined state, and each file under the project folder hold neither value

### Requirement: The panel Settings shows the names of the secrets

The page SHALL show the panel `Settings` after the panel `Packages`. Its group `Secrets` SHALL show the file of the store, and one row for each name with the buttons `Replace` and `Remove`. With no secret, it SHALL show `No secrets yet. A component type panel asks for each secret that its script declares.` A store error SHALL show in a danger callout. The panel SHALL never show a value.

#### Scenario: Two secrets

- **WHEN** the store holds `fake-image` and `retro-diffusion`
- **THEN** the group `Secrets` shows the two names, each with `Replace` and `Remove`, and the page text holds no value

### Requirement: The panel reads the names again

The page SHALL read the names when it loads, when its window gets the focus, and after each change that it sends.

#### Scenario: A hand edit of the file

- **WHEN** a person adds a secret to the file in a text editor, and then moves the focus to the window of the page
- **THEN** the panel shows the new name

### Requirement: Replace sets a new value

`Replace` SHALL open a form in the row with the password field `New value of <name>`, the button `Save key`, and `Cancel`. `Save key` SHALL send the route PUT. After a success, the form SHALL close and clear, the line `The key of <name> is saved.` SHALL show, and the focus SHALL go back to `Replace` of the row. A refusal SHALL show its text under the field.

#### Scenario: Replace a key

- **WHEN** a person presses `Replace` of `fake-image`, types `fake-key-7a91`, and presses `Save key`
- **THEN** the store holds `fake-key-7a91`, the form is closed, and no element of the page holds the value

### Requirement: Remove asks first

`Remove` SHALL open a check in the row: `Remove the secret <name>? A script that declares it shows Needs a key until you add it again.` with `Cancel` and the danger button `Remove`. The focus SHALL move to `Cancel`. `Remove` of the check SHALL send the route DELETE. When the check closes, the focus SHALL go back to `Remove` of the row, or to the heading `Secrets` when the row is gone.

#### Scenario: Remove with a keyboard

- **WHEN** a person presses Enter on `Remove` of `fake-image`, and then Enter on `Remove` of the check
- **THEN** the row is gone, the focus is on the heading `Secrets`, and the store holds no `fake-image`

### Requirement: The panel with a keyboard and a screen reader

Each control SHALL be reachable with Tab in the order of the rows. Enter in a password field SHALL send its form, and Escape SHALL close an open form or check. Each password field SHALL have `autocomplete="off"` and `spellcheck="false"`. The outcome line SHALL be in a region with `role="status"`, and a refusal SHALL have `role="alert"`. The panel SHALL pass the axe check.

#### Scenario: Axe

- **WHEN** the panel shows two secrets, one open form, and one refusal
- **THEN** the axe check of the panel finds no violation

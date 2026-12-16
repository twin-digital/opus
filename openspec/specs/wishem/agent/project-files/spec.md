# wishem/agent/project-files Specification

## Purpose

Lets the in-app agent list and read the text files of the project folder, for example a data file that the person keeps by hand, with no tool that changes them.

## Requirements

### Requirement: The tools of the project folder are read-only

The tool server SHALL have the tools `listProjectFiles` and `readProjectFile`, after `readGame` and before `reply`. Each SHALL have the annotation `readOnlyHint: true`. Neither tool SHALL take the argument `target`. No call of either tool SHALL write, move, or remove a file, or send an input.

#### Scenario: The tool list

- **WHEN** a client lists the tools
- **THEN** the list has `listProjectFiles` and `readProjectFile` after `readGame` and before `reply`, each with `readOnlyHint: true`

#### Scenario: No argument target

- **WHEN** a client lists the tools
- **THEN** the input schema of `listProjectFiles` has only the optional `folder`, and the input schema of `readProjectFile` has only the required `path`

#### Scenario: A read changes nothing

- **WHEN** the agent calls `readProjectFile` for `asset-slots.json`
- **THEN** the file has the same bytes and the same modification time after the call, and the record has no new input

### Requirement: A workbench with no project folder gives an error

When the tool server has no project folder, each tool of the project folder SHALL give the error `The workbench has no project folder.`

#### Scenario: The workbench of the repository

- **WHEN** the tool server starts with no project folder and the agent calls `listProjectFiles`
- **THEN** the result is the error `The workbench has no project folder.`

### Requirement: listProjectFiles lists the entries of a folder of the project

`listProjectFiles` SHALL take an optional `folder`, a path relative to the project folder (default: the project folder). It SHALL give each file and each folder below that folder, at each depth, in the order of the paths, with the path relative to the project folder (`/` separators, a folder ends with `/`) and the size in bytes of each file. It SHALL give at most 1000 entries and `truncated: true` when it left out entries.

#### Scenario: The trial project

- **WHEN** the project folder holds `asset-slots.json` (512 bytes), `README.txt`, and `product/model/` and the agent calls `listProjectFiles` with no argument
- **THEN** the result has `{ "path": "asset-slots.json", "bytes": 512 }`, `{ "path": "product/" }`, and `truncated: false`

#### Scenario: Many files

- **WHEN** the folder `art/` holds 1200 files and the agent calls `listProjectFiles` with `folder` set to `art`
- **THEN** the result has 1000 entries and `truncated: true`

### Requirement: readProjectFile gives the current text of a text file

`readProjectFile` SHALL take `path`, a path relative to the project folder. It SHALL read the file from the disk at each call and give `{ path, text, bytes }`. A file that is not valid UTF-8, or that has a NUL byte, SHALL give the error `The file <path> is not a text file.` A file with more than 262144 bytes SHALL give an error that names the limit, with no read of the text.

#### Scenario: A hand edit between two wishes

- **WHEN** the person changes `asset-slots.json` in an editor, and a later wish calls `readProjectFile` for `asset-slots.json`
- **THEN** the result has the text with the hand edit

#### Scenario: A PNG file

- **WHEN** the agent calls `readProjectFile` for `product/model/assets/player-ship.png`
- **THEN** the result is the error `The file product/model/assets/player-ship.png is not a text file.`

#### Scenario: A file that does not exist

- **WHEN** the agent calls `readProjectFile` for `slots.json` and the project folder has no such file
- **THEN** the result is the error `The file slots.json does not exist.`

### Requirement: The tools refuse a path outside the project folder

Both tools SHALL refuse an empty path, an absolute path, a path with `\`, a path with a `..` segment, and a path whose real path, after each link, is not in the real path of the project folder. A link in the project folder to a file in the project folder SHALL be permitted. `listProjectFiles` SHALL leave out each link that leads outside.

#### Scenario: A path with a parent segment

- **WHEN** the agent calls `readProjectFile` for `../secrets.json`
- **THEN** the result is the error `The path ../secrets.json is not in the project folder.`

#### Scenario: A link that leads outside

- **WHEN** `notes.txt` of the project folder is a link to `/etc/hostname` and the agent calls `readProjectFile` for `notes.txt`
- **THEN** the result is the error `The file notes.txt is a link to a file outside the project folder.`, and `listProjectFiles` does not list `notes.txt`

### Requirement: The tools refuse a file that can hold a secret

Both tools SHALL refuse a path when one of its segments, or one segment of its real path, has a secret name, case ignored. They SHALL also refuse each file that the workbench names as a secret file, for example the file of the secret store, and each file in the same folder whose name starts with the name of that file plus `.` (the temporary file of the secret store). `listProjectFiles` SHALL leave out each such entry.

#### Scenario: The secret names

- **WHEN** the agent calls `readProjectFile` for a path with a segment `.env`, `.env.<any>`, `.npmrc`, `.netrc`, `.pypirc`, `.git-credentials`, `credentials`, `credentials.json`, `secrets.json`, `id_rsa`, `id_dsa`, `id_ecdsa`, `id_ed25519`, or a name that ends with `.pem`, `.key`, `.p12`, `.pfx`, `.jks`, or `.keystore`, in upper or lower case
- **THEN** the result is the refusal of a secret for that path

#### Scenario: An env file

- **WHEN** the project folder has `.env` and the agent calls `readProjectFile` for `.env`
- **THEN** the result is the error `The file .env can hold a secret. The tool does not read it.`, and `listProjectFiles` does not list `.env`

#### Scenario: The secret store in the project folder

- **WHEN** `WISHEM_SECRETS_FILE` names `keys/store.json` of the project folder and the agent calls `readProjectFile` for `keys/store.json`
- **THEN** the result is the same refusal for `keys/store.json`

#### Scenario: The temporary file of the secret store

- **WHEN** `WISHEM_SECRETS_FILE` names `keys/store.json` of the project folder, `keys/store.json.4242.ab12cd34.tmp` exists, and the agent calls `readProjectFile` for `keys/store.json.4242.ab12cd34.tmp`
- **THEN** the result is the error `The file keys/store.json.4242.ab12cd34.tmp can hold a secret. The tool does not read it.`, and `listProjectFiles` does not list it

### Requirement: The tools refuse a file that git ignores

Both tools SHALL refuse a path in the folders `.git`, `node_modules`, and `.wishem` at each depth. They SHALL also refuse a path that a rule of a `.gitignore` file of the project folder, or of a folder on the path, ignores, as git reads the rules. The rules SHALL apply with no git program. `listProjectFiles` SHALL leave out each such entry.

#### Scenario: A rule of the project

- **WHEN** `.gitignore` of the project folder has the line `*.log` and the agent calls `readProjectFile` for `build.log`
- **THEN** the result is the error `Git ignores the file build.log. The tool does not read it.`, and `listProjectFiles` does not list `build.log`

#### Scenario: The cache of the workbench

- **WHEN** the agent calls `listProjectFiles` with no argument
- **THEN** the result has no entry in `.wishem/`, `.git/`, or `node_modules/`

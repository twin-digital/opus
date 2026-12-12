# wishem/host-nodejs/secret-store Specification

## Purpose

Defines the secret store of Wishem: one file of the user, outside each project, that holds the values of the secrets by name. It gives its place, its form, its modes, the atomic write, the rules of a value, and the errors, which never give a value.

## Requirements

### Requirement: The secret store is one file of the user

The file of the secret store SHALL be the value of `WISHEM_SECRETS_FILE` when it is set. Else it SHALL be `%APPDATA%\wishem\secrets.json` on Windows, `$XDG_CONFIG_HOME/wishem/secrets.json` when `XDG_CONFIG_HOME` is an absolute path, and `~/.config/wishem/secrets.json` in each other case. A `WISHEM_SECRETS_FILE` that is not an absolute path SHALL be an error.

#### Scenario: The default place

- **WHEN** the home folder is `/home/ada`, and neither `WISHEM_SECRETS_FILE` nor `XDG_CONFIG_HOME` is set, on Linux
- **THEN** the file of the secret store is `/home/ada/.config/wishem/secrets.json`

#### Scenario: The XDG folder

- **WHEN** `XDG_CONFIG_HOME` is `/home/ada/cfg`, and `WISHEM_SECRETS_FILE` is not set
- **THEN** the file is `/home/ada/cfg/wishem/secrets.json`

#### Scenario: The variable of a test

- **WHEN** `WISHEM_SECRETS_FILE` is `/tmp/w950/secrets.json`
- **THEN** the file is `/tmp/w950/secrets.json`

#### Scenario: A relative variable

- **WHEN** `WISHEM_SECRETS_FILE` is `secrets.json`
- **THEN** the store gives the error `WISHEM_SECRETS_FILE must be an absolute path.`

### Requirement: The edge cases of the place

An empty `WISHEM_SECRETS_FILE` SHALL count as not set. On Windows with no `APPDATA`, the file SHALL be `~/AppData/Roaming/wishem/secrets.json`. The start of the workbench SHALL stop with the error of a relative `WISHEM_SECRETS_FILE`.

#### Scenario: No APPDATA

- **WHEN** the platform is Windows, `APPDATA` is not set, and the home folder is `C:\Users\ada`
- **THEN** the file is `C:\Users\ada\AppData\Roaming\wishem\secrets.json`

#### Scenario: An empty variable

- **WHEN** `WISHEM_SECRETS_FILE` is the empty text, and the other rules give `/home/ada/.config/wishem/secrets.json`
- **THEN** the file is `/home/ada/.config/wishem/secrets.json`

### Requirement: The form of the file

The file SHALL be a JSON object `{ "version": 1, "secrets": { "<name>": "<value>" } }`, written with two spaces of indent and a line end at the end. A missing file SHALL be a store with no secret. The store SHALL give the names in sorted order.

#### Scenario: A missing file

- **WHEN** the file does not exist
- **THEN** the store gives no name, and it writes no file until a person adds a secret

#### Scenario: The names

- **WHEN** the file holds the secrets `retro-diffusion` and `fake-image`
- **THEN** the store gives the names `fake-image` and `retro-diffusion`, in that order

### Requirement: A file that is not correct gives an error with no value

When the text of the file is not valid JSON, or its form is not correct (also a name that breaks the rule of a secret name, or a value that breaks the rules of a value), each read and each change SHALL fail with `The secret store <file> is not correct: <reason>.` The reason SHALL be `the text is not valid JSON` or `the form is not { "version": 1, "secrets": { ... } }`. The error SHALL hold no part of the text of the file. A change SHALL NOT write the file.

#### Scenario: Not JSON

- **WHEN** the file holds `not json fake-key-7a91`
- **THEN** a read fails with `The secret store <file> is not correct: the text is not valid JSON.`, and the error text does not hold `fake-key-7a91`

#### Scenario: A value that is not a string

- **WHEN** the file holds `{ "version": 1, "secrets": { "fake-image": 7 } }`
- **THEN** a read fails with the reason `the form is not { "version": 1, "secrets": { ... } }`, and a remove does not change the file

### Requirement: The rules of a value

A value SHALL be a well-formed string of 8 to 4096 characters with no character in U+0000 to U+001F, U+007F to U+009F, U+2028, or U+2029. Else the store SHALL refuse the change with `A secret value has 8 to 4096 characters and no line break or control character.` The store SHALL NOT trim a value, and a space is a valid character. A secret name SHALL follow the rule of a secret name of `wishem/scripts/script-contract`.

#### Scenario: A bad name or a short value in the file

- **WHEN** the file holds `{ "version": 1, "secrets": { "Fake_Image": "fake-key-5f2c" } }` or `{ "version": 1, "secrets": { "fake-image": "abc" } }`
- **THEN** a read fails with the reason `the form is not { "version": 1, "secrets": { ... } }`, and the error text does not hold `fake-key-5f2c`

#### Scenario: A short value

- **WHEN** a person sets `fake-image` to `abc`
- **THEN** the store refuses it with the text of the rule, and the file does not change

#### Scenario: Each refused class of character

- **WHEN** a person sets `fake-image` to `fake-key` followed by `5f2c` and one of U+0000, U+001F, U+007F, U+0080, U+009F, U+2028, U+2029, or a lone surrogate U+D800
- **THEN** the store refuses it with the text of the rule, and the file does not change

#### Scenario: A file with a line separator in a value

- **WHEN** the file holds a value of `fake-key`, U+2028, and `5f2c` for `fake-image`
- **THEN** a read fails with the reason `the form is not { "version": 1, "secrets": { ... } }`, and the error text does not hold `fake-key`

### Requirement: The modes of the file and of its folder

The store SHALL make a missing folder of the file with the mode 0700, and SHALL write the file with the mode 0600, also when the earlier file had a different mode. On Windows the store SHALL NOT set a mode.

#### Scenario: The first secret

- **WHEN** the folder of the file does not exist, and a person sets `fake-image` on Linux
- **THEN** the folder has the mode 0700, and the file has the mode 0600

#### Scenario: A file with a wide mode

- **WHEN** the file has the mode 0644, and a person replaces a value
- **THEN** the file has the mode 0600

### Requirement: Each change of the store is atomic

Each set and each remove SHALL read the file, change one entry, write the new text to a temporary file in the same folder, and then rename it over the file. A reader SHALL always find the earlier text or the new text, never a part of a text. A failed write SHALL leave the earlier file and no temporary file. The test of a failed write uses a path whose folder is a file, which fails also for the user root. The changes of one store SHALL run one at a time.

#### Scenario: A read during a write

- **WHEN** a set is held between the write of the temporary file and the rename, and a second store reads the file
- **THEN** the read gives the earlier secrets, and after the release a read gives the new value

#### Scenario: Two sets at the same time

- **WHEN** one store gets a set of `a-key` and a set of `b-key` with no wait between them
- **THEN** the file holds both secrets

### Requirement: The store gives a value only on a read by name

The store SHALL give values only to a read with a list of names, and only for those names. Each other operation SHALL give names only.

#### Scenario: A read by name

- **WHEN** the file holds `fake-image` and `retro-diffusion`, and a caller reads the names `fake-image` and `other`
- **THEN** the result holds only the value of `fake-image`

## MODIFIED Requirements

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

- **WHEN** the file holds `{ "version": 1, "secrets": { "fake-image": "fake-key 5f2c" } }`
- **THEN** a read fails with the reason `the form is not { "version": 1, "secrets": { ... } }`, and the error text does not hold `fake-key`

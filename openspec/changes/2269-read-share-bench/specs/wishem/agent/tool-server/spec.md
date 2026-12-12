# Spec Delta

## ADDED Requirements

### Requirement: The row of a read holds the bytes of its code

The row of a successful tool call whose result value has a string `code` SHALL hold the UTF-8 byte length of that string. Each other row SHALL hold no code bytes.

#### Scenario: The bytes of code of a read

- **WHEN** the agent calls `readScript` on a script whose code is `const a = 'é'\n` (16 bytes in UTF-8)
- **THEN** the row of the call holds 16 code bytes

#### Scenario: A refused read

- **WHEN** the agent calls `readScript` with the name of a script that does not exist
- **THEN** the row of the call is an error and holds no code bytes

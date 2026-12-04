# Spec Delta

## ADDED Requirements

### Requirement: A script sidecar can hold a stored wish

A script sidecar SHALL be able to hold the key `wish`, an object with `text` (a text of 1 to 20000 characters) and `by` (`designer` or `agent`). The stored wish SHALL belong to the component type of the sidecar. The load of a script SHALL ignore the key. A read of the stored wish SHALL give no stored wish and a problem text when the value is not correct.

#### Scenario: A sidecar with a stored wish

- **WHEN** `Color.script.json` holds `"wish": { "text": "Flicker between warm colors, two times a second.", "by": "designer" }`
- **THEN** the read gives that text and `designer`, and the load of the scripts gives the script `Color` with the same handlers as with no key `wish`

#### Scenario: A stored wish that is not correct

- **WHEN** `Color.script.json` holds `"wish": { "text": "", "by": "someone" }`
- **THEN** the read gives no stored wish and the problem `The stored wish of Color.script.json is not correct.`, and the load of the scripts does not fail

#### Scenario: A sidecar with no stored wish

- **WHEN** `Count.script.json` has no key `wish`
- **THEN** the read gives no stored wish and no problem

### Requirement: A script sidecar can hold the code mark of a wish

A script sidecar SHALL be able to hold the key `wishCode`: the code mark of the code text that a wish wrote last. The code mark of a text SHALL be `fnv1a64-` and 16 hexadecimal digits in lowercase, from the 64-bit FNV-1a hash of the UTF-8 bytes of the text. The same text SHALL give the same mark in Node.js and in a web browser. The load of a script SHALL ignore the key.

#### Scenario: The mark of a text

- **WHEN** a program takes the code mark of the empty text
- **THEN** the mark is `fnv1a64-cbf29ce484222325`

#### Scenario: A changed text

- **WHEN** a program takes the code mark of `Color.ts` of the sample product, and of the same text with one more space
- **THEN** the two marks are different

### Requirement: The root entry of the scripts package gives the stored wish and the code mark

The root entry of `@thrashplay/wishem-scripts` SHALL give the read of a stored wish, the code mark, and the limit of 20000 characters of the text of a stored wish, with no Node.js API.

#### Scenario: The page reads a stored wish

- **WHEN** the browser application of the workbench imports the read of a stored wish and the code mark from the root entry
- **THEN** the build of the page has no Node.js module

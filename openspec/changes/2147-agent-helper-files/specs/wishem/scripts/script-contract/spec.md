# Spec Delta

## ADDED Requirements

### Requirement: A load error names the helper file at fault

When the import of a code file fails, and the first place in the stack of the error that is a file of the folder (not in `node_modules`) is a helper file, the error of the load SHALL be `<code file>: the code file cannot be loaded: <helper file>:<line>: <errorText>`. The helper file SHALL be its path in the folder with `/`. With no such place, the text SHALL not change.

#### Scenario: A syntax error in a helper file

- **WHEN** `Count.ts` imports `./rules.ts`, and `rules.ts` holds `export const x = (1 +` at its line 1
- **THEN** the load fails with an error that starts with `Count.ts: the code file cannot be loaded: rules.ts:1: ERR_INVALID_TYPESCRIPT_SYNTAX:`

#### Scenario: A helper file that throws when it loads

- **WHEN** `Count.ts` imports `./rules.ts`, and the line 2 of `rules.ts` throws `Error('boom')`
- **THEN** the load fails with the error `Count.ts: the code file cannot be loaded: rules.ts:2: boom`

#### Scenario: An error in the code file

- **WHEN** `Count.ts` holds a text that is not correct TypeScript, and imports no helper file
- **THEN** the error does not name a helper file, and starts with `Count.ts: the code file cannot be loaded:`

#### Scenario: A helper file that a person removed

- **WHEN** `Count.ts` imports `./rules.ts`, and a person removes `rules.ts`
- **THEN** the load fails with an error that starts with `Count.ts: the code file cannot be loaded:` and holds `rules.ts`

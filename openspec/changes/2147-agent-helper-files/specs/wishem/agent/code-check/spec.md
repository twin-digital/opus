# Spec Delta

## ADDED Requirements

### Requirement: The check of a helper file applies the rules of the check of its folder

The check of a helper file SHALL apply to the helper file each rule that the check of a script applies to a script code file (scripts folder), or that the check of a view applies to a view code file (views folder): the import rules, the package rules, the directive rules, the global rules, the load rules of Node.js for a script, and the type check. It SHALL read no sidecar, and SHALL give no problem of a component type, of a stored wish, or of a default export.

#### Scenario: A correct helper file of the scripts folder

- **WHEN** the check of the helper file `rules.ts` of the product scripts folder gets `export const overlaps = (a: Box, b: Box): boolean => a.x < b.x + b.w && b.x < a.x + a.w` with a type `Box` in the same file
- **THEN** the check gives no problem and no warning

#### Scenario: A rule of a script in a helper file

- **WHEN** the check of the helper file `rules.ts` gets a use of the global `fetch`, a `/// <reference path="x.d.ts" />`, and an import of `node:fs`
- **THEN** the check gives one problem for each, with the file `rules.ts`, a line, and a column, and with the texts that the check of a script gives for the same code

#### Scenario: A type error in a helper file

- **WHEN** the check of the helper file `rules.ts` gets `export const n: number = 'a'`
- **THEN** the check gives a problem with the file `rules.ts`, the line 1, and the code `TS2322`

#### Scenario: A helper file of the views folder

- **WHEN** the check of the helper file `picture.tsx` of the product views folder gets a React component that imports `react`, and a second check gets an import of the package `lodash`
- **THEN** the first check gives no problem, and the second check gives the problem that the check of a view gives for that import

#### Scenario: No default export

- **WHEN** the check of the helper file `rules.ts` gets code with no default export
- **THEN** the check gives no problem about a default export or about a sidecar

### Requirement: The check of a helper file has the limits of the check of a script

The check of a helper file SHALL run in the check process, with the size limit of a code file, the time limit, and the memory limit of a check. A check that a limit ends SHALL give the error result of a check that a limit ends, and SHALL write nothing.

#### Scenario: A helper file above the size limit

- **WHEN** the check of a helper file gets code of more than 262144 bytes
- **THEN** the check ends with the size error of a check, and no check process reads the code

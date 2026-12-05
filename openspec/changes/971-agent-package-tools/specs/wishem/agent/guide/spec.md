## ADDED Requirements

### Requirement: The topic packages

The guide SHALL hold the topic `packages`. It SHALL say that each side has its own packages, that `addPackage` waits for the approval of the designer, that a call can give `pending`, that a package with an install script can fail, and how to find the types.

#### Scenario: The topic

- **WHEN** an agent calls `guide` with the topic `packages`
- **THEN** the text names `addPackage`, `removePackage`, the two sides, **Allow**, **Deny**, the limit of 10 minutes, `entryPoints`, `typesText`, `pending`, and `@types/`, says that a script imports only the packages of its side, that a call with `pending` is repeated with the same input, that the request shows only the install script of the package itself, and how to use the result of `addPackage`, also with the same range for a package that the side has

### Requirement: The code examples of the topic packages import a package

Each `ts` block of the topic `packages` that imports a package SHALL pass the type check of `guide-check.test.ts` against a fixture package of the tests of `@thrashplay/wishem-agent` that has the same name and types. `guide-examples.test.ts` SHALL skip such a block (it marks it with its first line `// fixture package`), and a block of `packages.md` with a type error SHALL still fail `guide-check.test.ts`.

#### Scenario: An example that imports noise

- **WHEN** the tests check the topic `packages`, and a block imports `step` from `noise`
- **THEN** the block passes the check against the agent fixture `noise` (`installPackage` with the declaration `export declare function step(): number`), and a block that calls `step` with a string fails it

### Requirement: The system prompt gives the package tools

The system prompt SHALL name `addPackage` and `removePackage`, SHALL tell the agent to read the topic `packages` before the first `addPackage`, to ask for a package only when the wish needs it, and to say each denied package in the reply.

#### Scenario: The package rules

- **WHEN** a person reads `prompt/system.md`
- **THEN** it names both tools and the topic `packages`, and says what to do after a denial

## ADDED Requirements

### Requirement: The topic packages

The guide SHALL hold the topic `packages`. It SHALL say that each side has its own packages and that a script imports only the packages of its side, that `addPackage` waits for the approval of the designer and what each answer gives, that a package with an install script can fail, and how to find the types (the result of `addPackage`, also with the same range for a package that the side has).

#### Scenario: The topic

- **WHEN** an agent calls `guide` with the topic `packages`
- **THEN** the text names `addPackage`, `removePackage`, the two sides, **Allow**, **Deny**, the limit of 10 minutes, `entryPoints`, `typesText`, and `@types/`

### Requirement: The code examples of the topic packages import a package

Each `ts` block of the topic `packages` that imports a package SHALL pass the type check against a fixture package of the tests of `@thrashplay/wishem-agent` that has the same name and types.

#### Scenario: An example that imports noise

- **WHEN** the tests check the topic `packages`, and a block imports `step` from `noise`
- **THEN** the block passes the check against the fixture `noise`, and a block that calls `step` with a string fails it

### Requirement: The system prompt gives the package tools

The system prompt SHALL name `addPackage` and `removePackage`, SHALL tell the agent to read the topic `packages` before the first `addPackage`, to ask for a package only when the wish needs it, and to say each denied package in the reply.

#### Scenario: The package rules

- **WHEN** a person reads `prompt/system.md`
- **THEN** it names both tools and the topic `packages`, and says what to do after a denial

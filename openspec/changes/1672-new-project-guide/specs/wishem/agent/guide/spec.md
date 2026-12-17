# Spec Delta

## ADDED Requirements

### Requirement: The guide topics hold the shared parts of the guide of a project

The guide topics `model-contract`, `script-api`, `view-api`, and `sidecars` SHALL hold the shared parts of `wishem/distribution/project-guide` between the markers `<!-- shared: <name> -->` and `<!-- /shared -->`. The text of a shared part SHALL name no tool of the agent in backticks and SHALL not hold the words `the topic`, because a person reads the same text. The tool `guide` SHALL give the text of a topic with its markers.

#### Scenario: A shared part in a topic

- **WHEN** the agent calls `guide` with the topic `sidecars`
- **THEN** the text holds the shared part `prop-map` between its two markers

#### Scenario: No tool in a shared part

- **WHEN** the tests of `@thrashplay/wishem-agent` read each shared part of each topic
- **THEN** no shared part holds a name of `TOOL_NAMES` in backticks, and no shared part holds `the topic`

### Requirement: The code examples of the guide of a project pass the type check

Each fenced code block of `project-guide/PROJECT-GUIDE.md` with the language `ts` or `tsx` SHALL pass the type check of "Each code example of the guide passes the type check", and each `json` block SHALL be valid JSON. A failure SHALL name `PROJECT-GUIDE.md`, the line of the block, and the error.

#### Scenario: The script of the example

- **WHEN** the tests of the package run, and the script `Player.ts` of the example returns a `string` for the number prop `score`
- **THEN** the check fails, and its message names `PROJECT-GUIDE.md`, the line of the block, and the error of TypeScript

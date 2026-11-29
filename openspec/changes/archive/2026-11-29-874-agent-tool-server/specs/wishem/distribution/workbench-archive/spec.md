# Spec Delta

## ADDED Requirements

### Requirement: The workbench archive holds the guide and the system prompt

The copy of `@thrashplay/wishem-agent` in the archive SHALL hold the folder `guide/` with each topic file and the file `prompt/system.md`, so that the tool server of an installed workbench gives the same topics and the agent gets the same system prompt as in the repository.

#### Scenario: The files of the agent package

- **WHEN** a person lists the files of the archive
- **THEN** the list holds `node_modules/@thrashplay/wishem-agent/guide/script-api.md` and `node_modules/@thrashplay/wishem-agent/prompt/system.md`, and no test file of that package

#### Scenario: The third-party packages of the tool server

- **WHEN** a person reads `package.json` of the archive
- **THEN** `dependencies` gives an exact version of `@modelcontextprotocol/server`, `@modelcontextprotocol/node`, and `zod`, and no version of `@modelcontextprotocol/client`

## MODIFIED Requirements

### Requirement: The guide and the system prompt give the check

The topics `script-api`, `view-api`, and `sidecars` SHALL tell the agent to check code with `checkScript` or `checkView`, and SHALL give what the code can import. The topic `sidecars` SHALL say how the check makes a prop map for a sidecar with no `props`. The topic `workbench-and-product` SHALL say that each target can have a scripts folder. The system prompt SHALL tell the agent to correct each problem of a check before it says that code is correct.

#### Scenario: What a script can import

- **WHEN** an agent reads `script-api`
- **THEN** the topic says that a script imports only files of its folder and types of `@thrashplay/wishem-scripts`, and that a value import of a file of the folder has the `.ts` path

#### Scenario: What a view can import

- **WHEN** an agent reads `view-api`
- **THEN** the topic says that a view imports only `react`, `react-dom`, files of its folder, and types of `@thrashplay/wishem-renderer-react`

#### Scenario: The examples pass the check

- **WHEN** a test gives each `ts` example of `script-api` and each `tsx` example of `view-api` and `renderers` to the check, with a sidecar and definitions that fit the example
- **THEN** the check gives no problem

#### Scenario: No tool that writes code

- **WHEN** an agent reads the topics and the system prompt
- **THEN** no topic and not the system prompt says that no tool writes a script or a view, and none of them names the issue #1015

## ADDED Requirements

### Requirement: The guide and the system prompt give the tools that write code

The topics `script-api`, `view-api`, and `sidecars` and the system prompt SHALL name `writeScript` and `writeView`, and SHALL say that a write checks the code first and writes nothing when the check finds a problem. The system prompt SHALL tell the agent to read the code before it writes it, and to keep each hand edit that the wish does not change. The topic `sidecars` SHALL say that a write always writes a prop map. No topic SHALL say that no tool writes code.

#### Scenario: The topics and the prompt

- **WHEN** an agent reads `script-api`, `view-api`, `sidecars`, and the system prompt
- **THEN** each one names `writeScript` and `writeView`, none of them says that no tool writes a script or a view, and the system prompt has the rule to read the code first and keep each hand edit

#### Scenario: The undo of a write

- **WHEN** an agent reads `workbench-and-product`
- **THEN** the topic says that a write is live, that one undo of the wish restores the code, and that a view of the installed workbench cannot be written

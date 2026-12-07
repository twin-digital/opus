# Spec Delta

## MODIFIED Requirements

### Requirement: The guide and the system prompt give the check

The topics `script-api`, `view-api`, and `sidecars` SHALL tell the agent to check code with `checkScript` or `checkView`, and SHALL give what the code can import. The topic `sidecars` SHALL say how the check makes a prop map for a sidecar with no `props`. The topic `workbench-and-product` SHALL say that each target can have a scripts folder. The system prompt SHALL tell the agent to correct each problem of a check before it says that code is correct.

#### Scenario: What a script can import

- **WHEN** an agent reads `script-api`
- **THEN** the topic says that a script imports only files of its folder, types of `@thrashplay/wishem-scripts`, and the packages of the `package.json` of its side (`product/` or `workbench/`), that a package of `devDependencies` gives types only, and that a value import of a file of the folder has the `.ts` path

#### Scenario: What a view can import

- **WHEN** an agent reads `view-api`
- **THEN** the topic says that a view imports only `react`, `react-dom`, files of its folder, and types of `@thrashplay/wishem-renderer-react`, and that a view of the target `workbench` also imports the components of the toolkit from `@thrashplay/wishem-ui` and from no subpath of it

#### Scenario: The examples pass the check

- **WHEN** a test gives each `ts` example of `script-api` and each `tsx` example of `view-api` and `renderers` to the check, with a sidecar and definitions that fit the example
- **THEN** the check gives no problem

#### Scenario: A guide example imports the toolkit

- **WHEN** an agent reads `view-api`
- **THEN** the topic has a `tsx` example of a workbench view that imports `Badge` from `@thrashplay/wishem-ui`, and the check of the target `workbench` gives it no problem

#### Scenario: No tool that writes code

- **WHEN** an agent reads the topics and the system prompt
- **THEN** no topic and not the system prompt says that no tool writes a script or a view, and none of them names the issue #1015

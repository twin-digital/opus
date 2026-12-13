# Spec Delta

## ADDED Requirements

### Requirement: The guide and the system prompt tell the agent to read a file that the person names

The system prompt SHALL name `listProjectFiles` and `readProjectFile` in its list of tools. The system prompt and the topic `workbench-and-product` SHALL tell the agent to read a file of the project that the wish names with `readProjectFile` before it uses the content, and not to guess the content. The topic SHALL say that the tools write nothing, and which files they refuse.

#### Scenario: A wish names a data file

- **WHEN** an agent reads the system prompt and `workbench-and-product`
- **THEN** each one names `readProjectFile` and has the rule to read a file that the wish names and not to guess its content

#### Scenario: The refusals in the topic

- **WHEN** an agent reads `workbench-and-product`
- **THEN** the topic says that the tools write nothing, and that they refuse a path outside the project folder, a file that can hold a secret, and a file that git ignores

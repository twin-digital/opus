# Spec Delta

## ADDED Requirements

### Requirement: wishem workbench gives the folder of the kept play-tests to the workbench

`wishem workbench` SHALL give `product/tests` of the project to the tool server as the folder of the kept play-tests, also when the folder does not exist. The tool server SHALL make the folder at the first `keepPlayTest`. The README of a new project SHALL give the command `wishem test`.

#### Scenario: The first kept play-test of a new project

- **WHEN** the designer starts the workbench of a new project with no `product/tests/`, and a wish keeps a play-test
- **THEN** `product/tests/<name>.playtest.json` exists, and `wishem test` runs it

#### Scenario: The README of a new project

- **WHEN** the designer reads `README.txt` of a new project
- **THEN** it gives the command `wishem test`

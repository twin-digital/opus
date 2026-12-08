## ADDED Requirements

### Requirement: The diagrams show the play-test constructs

The component diagram of the workbench process SHALL show a relationship from the tool server to the launcher of the product construct processes, for the play-test constructs.

#### Scenario: The tool server runs a play-test

- **WHEN** the tool server starts a play-test construct with the launcher for a call of `playTest`, and stops it at the end of the play-test
- **THEN** the component diagram shows a relationship from the tool server to the launcher with the label "Starts and stops each play-test construct"

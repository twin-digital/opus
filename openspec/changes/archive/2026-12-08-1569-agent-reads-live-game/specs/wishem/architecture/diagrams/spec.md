# Spec Delta

## ADDED Requirements

### Requirement: The diagrams show the read of the game by the tool server

The component diagram of the workbench process SHALL show a relationship from the tool server to the construct manager for the tool `readGame`. The table of the components SHALL say that the tool `readGame` reads the state of `play` through the construct manager and sends no input.

#### Scenario: The tool server reads the game

- **WHEN** the tool server reads the state of `play` for a call of `readGame`
- **THEN** the component diagram shows a relationship from the tool server to the construct manager with the label "Reads the state of play"

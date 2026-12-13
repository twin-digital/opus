# Spec Delta

## ADDED Requirements

### Requirement: The topic view-api gives the tab of a workbench tool

The topic `view-api` SHALL say that the page shows each top-level entity of the workbench that draws a view in its own tab, and that a tool is one top-level entity. It SHALL tell the agent to give the entity of a tool a `Name` field with the name of the tool, to put the other entities of the tool under that entity through reference fields of its view, and that a tool panel can be as tall as it needs because its tab scrolls.

#### Scenario: The rule in the topic

- **WHEN** a test reads the topic `view-api`
- **THEN** the topic has a section "The tab of a workbench tool" that names the tab, the `Name` field, the reference fields, and the scroll of the tab

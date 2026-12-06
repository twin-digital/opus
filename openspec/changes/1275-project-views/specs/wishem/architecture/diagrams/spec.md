# Spec Delta

## ADDED Requirements

### Requirement: The diagrams show the views of a project

The component diagram of the page SHALL show the views of the project as a component that loads the sidecars and the view files of the list `/@wishem/workbench-views.json` from the workbench process, and gives them to the table of views. The table of the workbench process SHALL name the list.

#### Scenario: The page and the views of a project

- **WHEN** a person reads the component diagram of the page
- **THEN** it shows the views of the project, their relationship to the workbench process (`/@wishem/workbench-views.json`, HTTP), and their relationship to the table of views

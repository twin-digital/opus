# Spec Delta

## ADDED Requirements

### Requirement: The diagrams show the views of a project

The component diagram of the page SHALL show the views of the project as a component that loads the sidecars and the view files of the list `/@wishem/workbench-views.json` from the workbench process, and gives them to the table of views. The views of the project SHALL draw with the catalog, and the catalog SHALL name `@thrashplay/wishem-ui`. The table of the workbench process SHALL name the list. The package dependency view SHALL show the package `ui`.

#### Scenario: The page and the views of a project

- **WHEN** a person reads the component diagram of the page
- **THEN** it shows the views of the project, their relationship to the workbench process (`/@wishem/workbench-views.json`, HTTP), their relationship to the table of views, and their relationship to the catalog (`@thrashplay/wishem-ui`)

#### Scenario: The toolkit package in the package view

- **WHEN** a person reads the package dependency view
- **THEN** it shows `ui` in the layer "Hosts, renderers, and products", and the arrow from `workbench-app` to `ui`

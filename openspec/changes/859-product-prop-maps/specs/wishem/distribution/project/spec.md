## ADDED Requirements

### Requirement: The workbench of a project writes the prop maps of the product views

While `wishem workbench` runs, each sidecar in `product/views/react` of the project that has no prop map SHALL get its prop map from the definitions of the product. The workbench SHALL write no `.view.gen.ts` file in the project, and no file in the folder of the installed workbench.

#### Scenario: A new sidecar of a view of the type Image

- **WHEN** the designer runs `wishem workbench --port 0 --hub-port 0` in a new project, and writes `product/views/react/Picture.view.json` with the kind `react` and the component type `Image` of the project, with no `props`
- **THEN** the sidecar gets a prop map with one name for each field of `Image`, the terminal has a line that starts with `wishem: product: changed Picture.view.json`, no `.view.gen.ts` file is in the project, and no file in the folder of the installed workbench changed

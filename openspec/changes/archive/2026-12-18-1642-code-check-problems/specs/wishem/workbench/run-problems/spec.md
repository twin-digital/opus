## MODIFIED Requirements

### Requirement: A script that waits is a row

For each script that waits for a field, the panel SHALL show one row with the severity `warning`, the source `run`, the text of the callout `Script waits`, the file `<script>.script.json`, no line, and the thing of the kind `component-type` with the label of the component type. The row SHALL leave when the script no longer waits.

#### Scenario: A field that the component type does not have

- **WHEN** the product runs, and the sidecar of the script `Wait` names a field that the component type `Wait` does not have
- **THEN** the panel shows a row with `Warning`, the text that names the field, `Wait.script.json`, and `Wait`; the code check adds its own warning row for the same sidecar, so the tab counts two warnings

#### Scenario: The field comes back

- **WHEN** the panel shows the row of `Wait`, and the person adds the field to the definition of `Wait`
- **THEN** the row leaves

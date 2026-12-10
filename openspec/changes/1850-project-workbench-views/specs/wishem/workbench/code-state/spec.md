## MODIFIED Requirements

### Requirement: A rewind does not write the views of the installed workbench

With `writeViews: false`, the views folder of the workbench SHALL be only read (`wishem/host-nodejs/code-storage`). A rewind SHALL NOT restore a view of it: the state follows the disk, and one line says it.

#### Scenario: A view of the installed workbench

- **WHEN** the workbench starts with `writeViews: false` and a product, a person edits `AppBar.tsx` of the views folder of the workbench and `Count.tsx` of the product, and a client rewinds to the position before the edits
- **THEN** `Count.tsx` has its first bytes, `AppBar.tsx` and the part `code` have the edit, the terminal shows one line that the folder is only read, and after a restart the part `code` has the edit

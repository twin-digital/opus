# Spec Delta

## ADDED Requirements

### Requirement: A start waits for the product model

When the workbench construct has the part `product-load`, the construct list SHALL refuse `constructs/start` while that part is `{ "loaded": false }`. The refusal SHALL have one problem with the text `The model of the product on the disk is not correct. Repair the file, then press Run.` A stop and a report SHALL work as before.

#### Scenario: Run while the model is not correct

- **WHEN** the part `product-load` is `{ "loaded": false }`, and the page sends `constructs/start` with `play`
- **THEN** the hub refuses the input with that problem, and the part `constructs` does not change

#### Scenario: Run after the load

- **WHEN** the part `product-load` changed to `{ "loaded": true }`, and the page sends `constructs/start` with `play`
- **THEN** the part `constructs` holds `play` with the wanted state `running`

#### Scenario: No load part

- **WHEN** the workbench construct has no part `product-load`, and the page sends `constructs/start` with `play`
- **THEN** the part `constructs` holds `play` with the wanted state `running`, as before

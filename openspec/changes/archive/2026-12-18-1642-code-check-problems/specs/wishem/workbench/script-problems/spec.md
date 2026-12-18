# Spec Delta

## MODIFIED Requirements

### Requirement: One row for one fault while the product runs

While the product runs, the panel SHALL show one row for a fault of the load: the row of the key `scripts`, or, for a syntax error that the code check reports with a line, the row of the key `check` (`wishem/workbench/problems-panel` "One row for a syntax error that two sources report"). The page SHALL NOT add a row for `reloadError` of the part `update`. The callout of the failed load SHALL show as before.

#### Scenario: A save while the product runs

- **WHEN** the product runs, and the person saves a syntax error into `Count.ts`
- **THEN** the panel shows one row for `Count.ts`, and the run tool shows the line `The scripts cannot be loaded again: Count.ts: the code file cannot be loaded: ...`

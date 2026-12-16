# Spec Delta

## ADDED Requirements

### Requirement: Run is disabled while the product model is not correct

While the part `product-load` is `{ "loaded": false }`, the button `Run` SHALL be disabled and stay in the focus order, and the run bar SHALL show the line `Run is not available: the model of the product on the disk is not correct.` below the toolbar. The accessible description of `Run` SHALL be that line. The key Ctrl+P SHALL do nothing. When the part changes to `{ "loaded": true }`, `Run` SHALL be enabled and the line SHALL go, with no reload.

#### Scenario: The start with a product model that is not correct

- **WHEN** the workbench started with a product whose `state.json` is not valid JSON, and a person opens the page
- **THEN** the run bar shows the status `Stopped`, the button `Run` is disabled, and the line of the reason shows

#### Scenario: The repair

- **WHEN** the run bar shows the line of the reason, and the person saves a correct `state.json`
- **THEN** in 5 seconds `Run` is enabled, the line goes, and a press of `Run` gives the status `Running`

# Spec Delta

## MODIFIED Requirements

### Requirement: Run and Stop start and stop the product construct

When `play` is not in the list, or is wanted to stop, the button `Run` SHALL send `constructs/start` with `play`. When `play` failed, `Run` SHALL send `constructs/stop` and then `constructs/start` with `play`. While `play` is wanted to run, the button in the same place SHALL be `Stop`, and it SHALL send `constructs/stop` with `play`. While the part `product-load` is `{ "loaded": false }`, Run SHALL be disabled (see "Run is disabled while the product model is not correct").

#### Scenario: Run

- **WHEN** `play` is not in the list, and the designer presses `Run`
- **THEN** the workbench record holds `constructs/start` with `play` from the source `page-<hex>-input`, and the controls show the status `Running` within 5 seconds

#### Scenario: Stop

- **WHEN** `play` runs, and the designer presses `Stop`
- **THEN** the workbench record holds `constructs/stop` with `play`, and the controls show the status `Stopped` and the button `Run`

#### Scenario: Run after a failure

- **WHEN** `play` has the status `failed`, and the designer presses `Run`
- **THEN** the page sends `constructs/stop` and then `constructs/start` with `play`

## ADDED Requirements

### Requirement: Run is disabled while the product model is not correct

While the part `product-load` is `{ "loaded": false }`, the button `Run` SHALL be disabled and stay in the focus order, and the run bar SHALL show the line `Run is not available: the model of the product on the disk is not correct.` below the toolbar. The accessible description of `Run` SHALL be that line. The key Ctrl+P SHALL do nothing. When the part changes to `{ "loaded": true }`, `Run` SHALL be enabled and the line SHALL go, with no reload.

#### Scenario: The start with a product model that is not correct

- **WHEN** the workbench started with a product whose `state.json` is not valid JSON, and a person opens the page
- **THEN** the run bar shows the status `Stopped`, the button `Run` is disabled, and the line of the reason shows

#### Scenario: The repair

- **WHEN** the run bar shows the line of the reason, and the person saves a correct `state.json`
- **THEN** in 5 seconds `Run` is enabled, the line goes, and a press of `Run` gives the status `Running`

### Requirement: The inputs of Run and Stop use the input port of the page

Each input of `Run` and `Stop` SHALL go through the input port of the page.

#### Scenario: The source of an input

- **WHEN** `play` is not in the list, and the designer presses `Run`
- **THEN** the workbench record holds `constructs/start` with `play` from the source `page-<hex>-input`

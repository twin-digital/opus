# wishem/workbench/run-controls Specification

## Purpose

Defines the run controls of the workbench page: the controls that start, stop, pause, resume, step, and step back the product construct `play`, the inputs that each control sends to the workbench construct, the state that the controls show, and the result of a control.

## Requirements

### Requirement: The page shows the run controls with a construct list

When the output port of the workbench page reads a part `constructs`, the page SHALL show the run controls for the product construct with the ID `play`. With no part `constructs`, the page SHALL show no run controls.

#### Scenario: A workbench with a mounted product

- **WHEN** the workbench runs with `--product`, and a web browser opens the page
- **THEN** the page shows a toolbar with the name `Product controls` and a button `Run`

#### Scenario: A workbench with no product

- **WHEN** the workbench runs with no product, and a web browser opens the page
- **THEN** the page shows no toolbar `Product controls`

### Requirement: Run and Stop start and stop the product construct

When `play` is not in the list, or is wanted to stop, the button `Run` SHALL send `constructs/start` with `play`. When `play` failed, `Run` SHALL send `constructs/stop` and then `constructs/start` with `play`. While `play` is wanted to run, the button in the same place SHALL be `Stop`, and it SHALL send `constructs/stop` with `play`. Each input SHALL go through the input port of the page.

#### Scenario: Run

- **WHEN** `play` is not in the list, and the designer presses `Run`
- **THEN** the workbench record holds `constructs/start` with `play` from the source `page-<hex>-input`, and the controls show the status `Running` within 5 seconds

#### Scenario: Stop

- **WHEN** `play` runs, and the designer presses `Stop`
- **THEN** the workbench record holds `constructs/stop` with `play`, and the controls show the status `Stopped` and the button `Run`

#### Scenario: Run after a failure

- **WHEN** `play` has the status `failed`, and the designer presses `Run`
- **THEN** the page sends `constructs/stop` and then `constructs/start` with `play`

### Requirement: Pause and Resume set the time state

While `play` runs and its time state is `running`, the button `Pause` SHALL send `constructs/send` with `play` and `time/set-running` with `false`. While its time state is `paused`, the button in the same place SHALL be `Resume`, and it SHALL send `time/set-running` with `true` in the same way.

#### Scenario: Pause

- **WHEN** `play` runs, and the designer presses `Pause`
- **THEN** the controls show the status `Paused` and the button `Resume`, and the tick that the controls show does not change for 2 seconds

#### Scenario: Resume

- **WHEN** `play` is paused, and the designer presses `Resume`
- **THEN** the controls show the status `Running`, and the tick increases

### Requirement: Step sends one tick of the step length

While `play` is paused, the button `Step` SHALL send `constructs/send` with `play` and `time/advance` whose length is the `stepMs` of the part `time` of `play`, or 50 when the part has no `stepMs`. While `play` runs, has no part `time` on the stage link, or has a part `update` that holds a fault, `Step` SHALL be disabled.

#### Scenario: A step

- **WHEN** `play` of the sample product with its scripts is paused at the tick `t`, and the designer presses `Step`
- **THEN** the controls show the tick `t + 1`, the time increases by 50 milliseconds, and the count on the stage is one more than before

#### Scenario: Step while the construct runs

- **WHEN** `play` runs with the time state `running`
- **THEN** the button `Step` is disabled

#### Scenario: Step while a fault is held

- **WHEN** `play` is paused, and the part `update` of the stage link holds a fault
- **THEN** the button `Step` is disabled, the line of the fault is the first line of the controls and no other line shows except the line of a failed reload under it, and the button `Resume` is enabled

### Requirement: Step back rewinds one tick

While `play` is paused and its part `time` has a count of ticks larger than 0, the button `Step back` SHALL send `constructs/rewind` with `play` and `ticks` set to `1`. Otherwise `Step back` SHALL be disabled.

#### Scenario: A step back

- **WHEN** `play` is paused at the tick `t` larger than 0, and the designer presses `Step back`
- **THEN** the controls show the tick `t - 1` and the status `Paused`

#### Scenario: At the start

- **WHEN** `play` is paused at the tick 0
- **THEN** the button `Step back` is disabled

### Requirement: The controls show the state of the product construct

The controls SHALL show one status: `Stopped` with no entry or when `play` is stopped or wanted to stop, `Starting` for the status `pending`, `Running` or `Paused` for the status `running` and its time state, and `Failed` with the message of the entry. While the stage link has a part `time`, the controls SHALL show the tick and the time in seconds with two decimals.

#### Scenario: The readout

- **WHEN** `play` is paused with 42 ticks of 50 milliseconds
- **THEN** the controls show `Tick 42` and `2.10 s`

#### Scenario: A start that fails

- **WHEN** the workbench runs, a person adds a second script of the component type `Color` to the product scripts, and the designer presses `Run`
- **THEN** the controls show the status `Failed` and the message of the entry in an element with the role `alert`, and the button `Run`

### Requirement: A control shows a refusal

When the workbench hub refuses the input of a control, or when the result of the pass of that input in the entry has `"ok":false`, the controls SHALL show a line in an element with the role `alert` that names the control and the reason. The next accepted control SHALL remove the line. With no input port, each control SHALL be disabled.

#### Scenario: The workbench stopped

- **WHEN** the workbench process stopped, and the designer presses a control
- **THEN** the controls show `Not done. The workbench does not run. Start it, and try again.`, or each control is disabled because the page has no link

#### Scenario: A refused pass

- **WHEN** the product construct refuses the input of a control
- **THEN** the controls show a line with the name of the control and the reason of the result

### Requirement: The controls show the fault of a script

While the part `update` of the stage link holds a fault, the controls SHALL show the status of the time state and a line with the role `alert`: `The script <name> failed at the event <event>: <message>. Correct the script, then press Resume.` When a reload changed that script while the fault is held, the second sentence SHALL be `The construct has the new code. Press Resume to continue.` The line SHALL go when the fault goes. `Resume` SHALL stay enabled.

#### Scenario: A handler throws

- **WHEN** `play` runs, and the handler of `time/advance` of the script `Color` throws `Error('boom')`
- **THEN** the controls show the status `Paused` and the line `The script Color failed at the event time/advance: boom. Correct the script, then press Resume.`

#### Scenario: Resume

- **WHEN** the controls show the line of a fault, and the designer presses `Resume`
- **THEN** the line goes, and the status is `Running` until the handler throws again

#### Scenario: A corrected script

- **WHEN** the controls show the line of a fault, a person corrects `Color.ts`, and the designer presses `Stop` and then `Run`
- **THEN** the line goes, the status is `Running`, and the color on the stage changes at each tick

#### Scenario: A corrected script that the construct loads again

- **WHEN** the controls show the line of a fault, a person corrects `Color.ts`, and the construct loads it again
- **THEN** the line is `The script Color failed at the event time/advance: boom. The construct has the new code. Press Resume to continue.`, and after the designer presses `Resume`, the line goes, the status is `Running`, the color on the stage changes at each tick, and the count did not go back to the count of the model

### Requirement: The controls show a failed reload

While `reloadError` of the part `update` of the stage link holds a message, the controls SHALL show a line with the role `alert`: `The scripts cannot be loaded again: <message>. The construct runs the earlier code.` The line SHALL go when a reload succeeds or the stage link goes. The other controls SHALL stay as they are. When the part also holds a fault, the controls SHALL show the line of the fault first.

#### Scenario: A file with an error

- **WHEN** `play` runs, and a person writes a text that is not correct TypeScript into `Count.ts`
- **THEN** the controls show the status `Running` and a line that starts with `The scripts cannot be loaded again: Count.ts: the code file cannot be loaded:` and ends with `The construct runs the earlier code.`

#### Scenario: The correction

- **WHEN** the controls show the line of a failed reload, and a person corrects `Count.ts`
- **THEN** the line goes after the reload

### Requirement: The controls give the version of the scripts

The run bar SHALL hold the attribute `data-scripts-version` with `version` of the part `update` of the stage link, and SHALL have no such attribute when the stage link has no part `update`. The attribute SHALL not show.

#### Scenario: After a reload

- **WHEN** `play` runs the version 1 of its scripts, and a person changes `Count.ts`
- **THEN** the attribute `data-scripts-version` of the run bar changes from `1` to `2`

### Requirement: The line of a fault of a write through a reference

When the fault of the part `update` of the stage link holds `reference`, the line of "The controls show the fault of a script" SHALL have the second sentence `Select a different component, or repair the target, then press Resume.` in place of `Correct the script, then press Resume.`. When a reload changed that script while the fault is held, the sentence of the reload SHALL stay.

#### Scenario: A write through a reference that is not valid

- **WHEN** `play` runs, and the handler of `time/advance` of `Painter` writes through `target`, whose target is gone
- **THEN** the controls show the status `Paused` and the line `The script Painter failed at the event time/advance: The reference "target" is not valid: no component has the ID c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a. Select a different component, or repair the target, then press Resume.`

#### Scenario: A reload of the script

- **WHEN** the controls show the line of a fault with `reference`, and the construct loads the script `Painter` again
- **THEN** the second sentence is `The construct has the new code. Press Resume to continue.`

#### Scenario: Resume after the repair

- **WHEN** the controls show the line of a fault of a write through a reference, a rewind of the workbench gives the target back, and the designer presses `Resume`
- **THEN** the line goes, the status is `Running`, and the next tick writes through `target` with no fault

### Requirement: Keys press the run controls

While the page shows the run controls, a key SHALL press a control. Ctrl+P SHALL press `Run` when the bar shows `Run`, and else the control in the second place (`Pause` or `Resume`). Ctrl+Shift+P SHALL press `Stop`. F10 SHALL press `Step`. Ctrl+F10 SHALL press `Step back`. A key with Alt or Meta, a repeated key, and a key during a text composition SHALL press no control.

#### Scenario: Run, Pause, and Resume with Ctrl+P

- **WHEN** the product does not run, and a person presses Ctrl+P three times, each time after the status changes
- **THEN** the product runs, then the controls show `Paused`, then the controls show `Running`

#### Scenario: Stop with Ctrl+Shift+P

- **WHEN** the product runs, and a person presses Ctrl+Shift+P
- **THEN** the controls show the status `Stopped` and the button `Run`

#### Scenario: Step and Step back with F10 and Ctrl+F10

- **WHEN** the product is paused at the tick `t` larger than 0, and a person presses F10 and then Ctrl+F10
- **THEN** the controls show `Tick t+1` and then `Tick t`

### Requirement: A run key acts as a click on its control

A run key SHALL have the same effect as a click on its control. A key for a control that is disabled, or that the bar does not show, SHALL do nothing. The page SHALL prevent the default action of each run key that it reads, also when the key does nothing, so that no print dialog opens. F10 and Ctrl+F10 in a text box are the exception: the page keeps their default action and presses no control.

#### Scenario: A key for a disabled control

- **WHEN** the product runs with the time state `running`, and a person presses F10
- **THEN** the page sends no input, and the tick does not stop

#### Scenario: No print dialog

- **WHEN** a person presses Ctrl+P while the page shows the run controls, also while a control waits for its outcome
- **THEN** the `keydown` event of Ctrl+P has `defaultPrevented` true, and no print dialog opens

### Requirement: The run keys act at each place of the page

The run keys SHALL act wherever the focus is in the page, also while the stage has the focus and takes the keys of an input map. A run key SHALL NOT move the focus. While the focus is in a text box (`input`, `textarea`, `select`, or an element that the person can edit), only Ctrl+P SHALL act. F10 and Ctrl+F10 SHALL keep their default action. Ctrl+Shift+P SHALL press no control, and the page SHALL prevent its default action. With no run controls, the page SHALL read no run key.

#### Scenario: Pause while the stage has the keys

- **WHEN** the product with an input map runs, the stage has the focus, and a person presses Ctrl+P, then Ctrl+P again, then the right arrow key
- **THEN** the controls show `Paused` and then `Running`, the stage keeps the focus, and the value `x` of the runner grows

#### Scenario: A key in a text box

- **WHEN** the product is paused, the focus is in the wish box, and a person presses F10
- **THEN** the page sends no input, and the tick does not change

#### Scenario: Ctrl+P in a text box

- **WHEN** the product runs, the focus is in the wish box, and a person presses Ctrl+P
- **THEN** the controls show `Paused`, and the focus stays in the wish box

#### Scenario: A workbench with no product

- **WHEN** the workbench runs with no product, and a person presses Ctrl+P
- **THEN** the page does not prevent the default action of the key

### Requirement: Each run control names its key

Each button of the run bar SHALL have a tooltip (`title`) that is its label and its key, and the attribute `aria-keyshortcuts` with its key: `Run (Ctrl+P)` and `Control+P`, `Pause (Ctrl+P)` and `Control+P`, `Resume (Ctrl+P)` and `Control+P`, `Stop (Ctrl+Shift+P)` and `Control+Shift+P`, `Step (F10)` and `F10`, `Step back (Ctrl+F10)` and `Control+F10`. The accessible name of each button SHALL stay its label. Space SHALL NOT be a run key.

#### Scenario: The tooltip of each control

- **WHEN** the product is paused
- **THEN** the button `Stop` has the title `Stop (Ctrl+Shift+P)` and `aria-keyshortcuts` `Control+Shift+P`, the button `Resume` has `Resume (Ctrl+P)` and `Control+P`, the button `Step` has `Step (F10)` and `F10`, and the button `Step back` has `Step back (Ctrl+F10)` and `Control+F10`

#### Scenario: A disabled control names its key

- **WHEN** the product runs with the time state `running`
- **THEN** the disabled button `Step` has the title `Step (F10)`

#### Scenario: Space presses only the button that has the focus

- **WHEN** the stage has the focus, the product runs, and a person presses Space
- **THEN** the page presses no run control

### Requirement: Run is disabled while the product model is not correct

While the part `product-load` is `{ "loaded": false }`, the button `Run` SHALL be disabled and stay in the focus order, and the run bar SHALL show the line `Run is not available: the model of the product on the disk is not correct.` below the toolbar. The accessible description of `Run` SHALL be that line. The key Ctrl+P SHALL do nothing. When the part changes to `{ "loaded": true }`, `Run` SHALL be enabled and the line SHALL go, with no reload.

#### Scenario: The start with a product model that is not correct

- **WHEN** the workbench started with a product whose `state.json` is not valid JSON, and a person opens the page
- **THEN** the run bar shows the status `Stopped`, the button `Run` is disabled, and the line of the reason shows

#### Scenario: The repair

- **WHEN** the run bar shows the line of the reason, and the person saves a correct `state.json`
- **THEN** in 5 seconds `Run` is enabled, the line goes, and a press of `Run` gives the status `Running`

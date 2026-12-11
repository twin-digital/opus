# Spec Delta

## ADDED Requirements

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

## ADDED Requirements

### Requirement: A text field with no focus shows the value of the model

This requirement applies to the text field of each field type that takes text: `string`, `number`, and `bytes`. When a text is not saved, and the field does not have the focus, the field SHALL show the value of the model of the panel. The row SHALL then show `"<text>" is not saved.` and the reason, in an element with the role `alert`, where `<text>` is the text that is not saved. The alert SHALL stay until the next edit of the field or Escape in the field.

#### Scenario: The focus leaves a text that is not a number

- **WHEN** the row `count` holds `0`, and the designer types `abc` and clicks out of the field
- **THEN** the text field shows `0`, the row shows `"abc" is not saved. Type a number.`, and the page sends no input

#### Scenario: A refusal after the focus left

- **WHEN** the designer types `ring.png` in the row of a `bytes` field, moves the focus out of the field, and the store refuses the text
- **THEN** the text field shows the value of the model, and the row shows `"ring.png" is not saved.` and the problem of the store

#### Scenario: Escape after the focus left

- **WHEN** the row shows `"abc" is not saved. Type a number.`, and the designer presses Escape in the field
- **THEN** the text field shows the value of the model, and the alert leaves

#### Scenario: The next edit

- **WHEN** the row shows `"abc" is not saved. Type a number.`, and the designer types `7` and presses Enter
- **THEN** the alert leaves, and the page sends one `set-field` input with the number `7`

## MODIFIED Requirements

### Requirement: A number field sends only a number

A commit in the text field of a `number` field SHALL send the value as a JSON number. When the text does not give a finite number, the row SHALL send no input, and SHALL show the state "not saved" with the reason `Type a number.`.

#### Scenario: Text that is not a number

- **WHEN** the designer types `ten` in the row `count` and presses Enter
- **THEN** the page sends no input, the row shows `The value is not saved. Type a number.`, and the text field with the focus holds `ten`

### Requirement: A row shows the state of its change

While a change waits for its outcome, the control of the row SHALL be read-only or disabled and SHALL have `aria-busy="true"`, and the row SHALL show the mono label `Saving`. After a rejection, the row SHALL keep the value of the designer and SHALL show `The value is not saved.` and the reason, in an element with the role `alert`. A text field with no focus is the exception. After an accepted change, the row SHALL show the value of the model of the panel.

#### Scenario: The workbench does not run

- **WHEN** the process of the workbench stopped, and the designer types a new count and presses Enter
- **THEN** the row shows `The value is not saved. The workbench does not run. Start it, and try again.`, and the text field keeps the new count

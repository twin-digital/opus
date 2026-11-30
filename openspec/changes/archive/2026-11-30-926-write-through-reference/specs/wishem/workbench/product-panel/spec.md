# Spec Delta

## ADDED Requirements

### Requirement: A refused write through a reference shows on the component of the script

When the panel shows the workbench model, and the hub refuses a change of the panel for a write through a reference, the row or the check box of that change SHALL show the problem of the refusal in its line with the role `alert`, in the group of the component of the script. The `component` field of the reference SHALL show the error state of a reference that is not valid.

#### Scenario: A change of the prompt

- **WHEN** the select `Model` is at `Workbench`, the target of `target` of the `Generator` component is gone, and the designer commits `c` in the row `prompt`
- **THEN** the row `prompt` shows the line `The script Generator cannot write through the reference "target" of the component c_4d5e6f7a-8b9c-4d0e-9f1a-3b4c5d6e7f8a: no component has the ID c_8e9f0a1b-2c3d-4e4f-8a5b-6c7d8e9f0a1b.`, and the row `target` shows its reason line

#### Scenario: The next change

- **WHEN** the line shows, a rewind gives the target back, and the designer commits `b` in the row `prompt`
- **THEN** the line goes, and the row `target` shows no reason line

### Requirement: The inspector shows the fault of a write through a reference

When the part `update` of `play` holds a fault of a write through a reference, the callout `Script error` of the group of the component of the script SHALL give the message of the fault, which names the reference and the reason.

#### Scenario: A removed asset

- **WHEN** `play` runs, the asset of the target of `target` of the `Painter` component is removed, and the designer selects the entity of `Painter`
- **THEN** the group of the `Painter` component shows the callout `Script error` with the text `The script Painter failed at the event time/advance: The reference "target" is not valid: no component has the ID c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a.`

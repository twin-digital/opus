## ADDED Requirements

### Requirement: A product construct prints the wait of a script

A product construct with product scripts SHALL print one line for each new item of `waiting` of its part `update`, through the same output as the line of a fault: `the script <name> waits for the field <field> of the prop "<prop>"`. For more missing fields, the clauses `the field <field> of the prop "<prop>"` SHALL follow in the order of `missing`, joined with `, `. The wait SHALL NOT pause the time.

#### Scenario: A sidecar that names a missing field

- **WHEN** `play` starts in a product construct process, and the sidecar of `Color` maps the prop `phase` to `fld_22222222-2222-4222-8222-222222222222`, which the type `Color` does not have
- **THEN** the output of the process holds one line `the script Color waits for the field fld_22222222-2222-4222-8222-222222222222 of the prop "phase"`, no fault line, and the part `time` of `play` keeps `running` `true` while the ticks go on

#### Scenario: The field is added

- **WHEN** the script `Color` of `play` waits for the field of `phase`, and the construct manager sends `store/replace-definitions` that adds that field to `Color`
- **THEN** `waiting` of `play` is `[]`, and the next tick runs the handler of `Color`

### Requirement: The workbench prints the wait of a workbench script

The workbench SHALL print one line for each new item of `waiting` of its part `update`: the prefix `wishem: ` and the line of a product construct.

#### Scenario: A workbench sidecar that names a missing field

- **WHEN** the sidecar of a workbench script maps a prop to a field that its component type does not have, and the workbench starts
- **THEN** the terminal shows one wait line for that script and no fault line

### Requirement: An undo of a wish with a new field keeps the product running

When a rewind of the workbench removes a field and the script code that uses it, the running product construct SHALL get no fault, in each order of the removal of the field and of the reload of the code.

#### Scenario: The code comes after the field removal

- **WHEN** `play` runs a script `Color` that writes the new field `phase` at each tick, the write of the code of a rewind of the workbench is held, the rewind removes `phase`, and a tick comes before the held write is released
- **THEN** after that tick, `fault` of `play` is `null`, `waiting` names `Color` and `phase`, and the record of `play` holds no `time/set-running`

#### Scenario: The code comes after the release

- **WHEN** the held write of the scenario before is released, and the reload of the old code applies
- **THEN** `waiting` of `play` is `[]`, `fault` is `null`, and the next tick runs the old handler of `Color`

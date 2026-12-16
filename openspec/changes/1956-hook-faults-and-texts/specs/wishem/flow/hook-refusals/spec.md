# Spec Delta

## Purpose

The hooks of the lead session record each refusal and each Stop block as a fault row, and give texts that show the lead agent the exact correct input, so that the lead agent wastes fewer turns.

## ADDED Requirements

### Requirement: Each refusal of a hook adds one fault row

The hooks `flow-hook` and `lead-slot-hook` SHALL append one row to `<state>/hook-faults.csv` for each deny and each Stop block. The header is `time,hook,class,reason`. A new or empty file gets the header first. `time` is an ISO 8601 UTC time, `hook` is `flow-hook` or `lead-slot-hook`, and `class` is `usage`, `correct`, `gate`, `crash`, or `stop`. The answer of the hook does not change.

#### Scenario: A deny adds one row

- **WHEN** `flow-hook` refuses a dispatch
- **THEN** `hook-faults.csv` gets exactly one new row with `hook` `flow-hook` and the class of the refusal

#### Scenario: A new file gets the header

- **WHEN** a hook refuses a call and `hook-faults.csv` does not exist
- **THEN** the file holds the line `time,hook,class,reason` and then the row

#### Scenario: An allowed call adds no row

- **WHEN** `flow-hook` permits a dispatch
- **THEN** `hook-faults.csv` does not change

### Requirement: The reason of a fault row is the refusal text, quoted and cut

The `reason` SHALL be the refusal text with no hook prefix, cut to its first 160 characters. Each run of white space is one space. The cell is always in double quotes, and each `"` in it is `""`.

#### Scenario: A long reason with quotes

- **WHEN** the refusal text has 300 characters and holds `"Role: <name>"`
- **THEN** the cell starts and ends with `"`, it holds `""Role: <name>""`, and the text in it has 160 characters before the quotes are doubled

### Requirement: A fault of the row write does not change the answer

A fault of the write of a fault row SHALL go as one line to `control/hook-errors.log`. The hook gives the same answer and exit code as with no fault.

#### Scenario: The CSV is not writable

- **WHEN** `hook-faults.csv` is a folder and `flow-hook` refuses a dispatch
- **THEN** the hook prints the same deny, exits 0, and `control/hook-errors.log` gets one line that starts with the time and `flow-hook:`

### Requirement: Each refusal of flow-hook has one class

`flow-hook` SHALL give each refusal one class. `usage`: the call or the brief is wrong (role, `Role:` line, model, no model, a description with no change, each fault of the `Check:` line). `correct`: the rules refuse a correct call (`control/hold`, `DISPATCH no`). `gate`: gate G1, G2, or G4 refuses. `crash`: the hook could not decide because of an error. The Stop block of `lead-slot-hook` has the class `stop`.

#### Scenario: A missing model is usage

- **WHEN** a general-purpose dispatch gives no `model`
- **THEN** the row has the class `usage`

#### Scenario: The hold is correct

- **WHEN** `control/hold` exists and the lead agent starts an agent
- **THEN** the row has the class `correct`

#### Scenario: A gate refusal is gate

- **WHEN** gate G2 refuses a fixer dispatch with no rulings file
- **THEN** the row has the class `gate`

#### Scenario: A crash is crash

- **WHEN** a gate throws an error and the hook refuses with "cannot decide"
- **THEN** the row has the class `crash`

### Requirement: A Check line refusal names all bad options at once

A refusal of the `Check:` line SHALL name each fault of the line in one text: each option that the hook gives, each option with no value or a value that is not valid, and each option that the role needs and the line does not have. It SHALL then show one full valid `Check:` line for the role.

#### Scenario: Two faults in one line

- **WHEN** the line is `Check: --total x --issue-number 5` for the role implementer
- **THEN** the text names `--issue-number`, `--total`, `--implementers`, `--stability-running`, and `--stability-ready` and shows a valid line that starts with `Check: --implementers <n> --total <n>`

#### Scenario: A delegation role

- **WHEN** the role is `ruling` and the line is not valid
- **THEN** the valid line that the text shows starts with `Check: --delegation --total <n>`

### Requirement: The text for no Check line shows the template

When the brief has no `Check:` line, the refusal SHALL show the full valid brief head of the role (the `Role:`, `Issue:`, and `Check:` lines).

#### Scenario: A brief with no Check line

- **WHEN** the lead agent starts a task review whose brief has no `Check:` line
- **THEN** the text holds the line `Role: task-review`, an `Issue:` line, and the full `Check:` line of the role

### Requirement: The text for the Role first line shows the exact first line

When the first line starts with `Role:` and is not one role name, the refusal SHALL show the exact first line to write. When the first word after `Role:` names a role, that line is `Role: <that role>`. Otherwise, the text gives `Role: <name>` and lists the roles.

#### Scenario: A first line with more text

- **WHEN** the first line is `Role: implementer. Issue: #1866. Read the brief.`
- **THEN** the text holds the exact line `Role: implementer` and says that the other text goes on the next lines

### Requirement: The model text names the role and the model to use

A refusal of a model SHALL name the role, how the hook found the role (the agent, the `Role:` line, or no `Role:` line so the role is `other`), the model of the call, and the model to give on the call.

#### Scenario: A brief with no Role line

- **WHEN** a general-purpose dispatch with no `Role:` line gives the model `opus`
- **THEN** the text says that the role is `other` because the brief has no `Role:` line, and that the call must give `sonnet` or `haiku`

### Requirement: The Stop block of lead-slot-hook shows the brief head

The Stop block reason of `lead-slot-hook` SHALL keep its text about the free slots and SHALL end with the full valid brief head, the same block as the lead card.

#### Scenario: A stop with a free slot

- **WHEN** the lead session stops for the first time with one implementation slot free
- **THEN** the hook blocks, the reason ends with the brief head, and `hook-faults.csv` gets one row with `hook` `lead-slot-hook` and the class `stop`

### Requirement: The lead card shows the brief head

The lead card SHALL have one short block "The brief head" with a complete valid brief head. A test SHALL fail when the block and the brief head of the hooks differ.

#### Scenario: The card and the hooks agree

- **WHEN** the brief head of the hooks changes and the lead card does not
- **THEN** the test of the lead card fails

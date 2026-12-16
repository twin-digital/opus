# Spec Delta

## ADDED Requirements

### Requirement: newCode writes a new script or view of a product type

The tool server SHALL have `newCode({ kind, componentType, name })` for the product. It SHALL make the code of the template of `kind` and a sidecar with `componentType` and a prop map of each field of the type, run `checkCode` with that sidecar, and write the code file and the sidecar as one input `code/setFiles` of the source `code-editor`, also when the check finds problems. It SHALL give `{ status: "made", seq, path, problems, more }`.

#### Scenario: A script of Player

- **WHEN** a client calls `newCode` with `kind: "script"`, the ID of `Player` (fields `x` and `score`), and the name `Player`
- **THEN** the part `product-code` holds `scripts/Player.ts` and `scripts/Player.script.json`, the record holds one input of the source `code-editor`, and the result has `status: "made"`, `path: "scripts/Player.ts"`, and no problem

### Requirement: newCode writes when the check cannot run

When the check cannot run for a reason other than the size or a close, `newCode` SHALL write the files, and the result SHALL have `checkNote` set to the text of the check error.

#### Scenario: The check does not end in time

- **WHEN** the check of `newCode` stops at its time limit
- **THEN** the files are written, and the result has `status: "made"` and the `checkNote` of the time limit

### Requirement: The names of the props of new code and of added props

`newCode` and `addProps` SHALL make the name of a prop from the label of its field with the rule of the generator (camel case). When the name is reserved (`through` and `newAssets` for a script, `wishem` and `key` for a view) or is in the map, the name SHALL get the smallest number from 2 that gives a free name. A label whose name is empty or starts with a digit SHALL refuse the call with `The field "<label>" gives no prop name. Rename the field.`

#### Scenario: A name that the map has

- **WHEN** a view sidecar maps `lives` to a removed field, the type has a new field with the label `Lives`, and a client calls `addProps` for it
- **THEN** the sidecar maps `lives2` to the new field and keeps `lives`

### Requirement: newCode does not write over a name in use

`newCode` SHALL send no input and SHALL give `{ status: "name-used", text: "The name <name> is in use in the <scripts|views> folder." }` when a file directly in the folder of the kind has the name before its first dot, in any case, in the code part or on the disk, also when the file arrives during the check.

#### Scenario: A name in use

- **WHEN** the scripts folder has `healthbar.ts`, and a client calls `newCode` with `kind: "script"` and the name `HealthBar`
- **THEN** the result has `status: "name-used"` and the text `The name HealthBar is in use in the scripts folder.`, and the record holds no new input

### Requirement: newCode refuses a write that it cannot do

`newCode` SHALL send no input and SHALL give `{ status: "refused", text }` for: a name that does not match `^[A-Za-z][A-Za-z0-9]*$`; a type that is not in the product model; a type that has a script (`kind: "script"`) or a view (`kind: "view"`); a field label with no prop name; a folder that is only read, or no code part; a tool server that closes; and a refusal of the hub.

#### Scenario: A type with a script

- **WHEN** a client calls `newCode` with `kind: "script"` for `Counter` of the sample product
- **THEN** the result is `{ status: "refused", text: "The component type Counter has a script." }`, and the record holds no new input

### Requirement: addProps adds the props of fields to a sidecar

The tool server SHALL have `addProps({ path, fields })` for the sidecar of a script or a view of the product. It SHALL add one prop for each field of `fields` that the type has and that the prop map does not name, keep each other entry of the sidecar and its order, and write the sidecar as one input `code/setFiles` of the source `code-editor`. It SHALL give `{ status: "added", seq, names }`, or `{ status: "unchanged" }` when no field needs a prop.

#### Scenario: Add lives

- **WHEN** a client calls `addProps` for `views/Player.view.json` with the ID of the field `lives`
- **THEN** the sidecar maps `lives` to the ID, keeps `kind`, `componentType`, `x`, and `score`, and the record holds one input of the source `code-editor`

### Requirement: addProps refuses a write that it cannot do

`addProps` SHALL send no input and SHALL give `{ status: "refused", text }` for: a path that is not the sidecar of a script or a view in the code part; a sidecar that is not a JSON object with a text `componentType` and a correct `props`; a type that is not in the product model; a field label with no prop name; a tool server that closes; and a refusal of the hub.

#### Scenario: A code path

- **WHEN** a client calls `addProps` for `views/Player.tsx`
- **THEN** the result is `{ status: "refused", text: "views/Player.tsx is not the sidecar of a script or a view." }`

### Requirement: addProps does not write over a change of the sidecar

When the sidecar changes between the read of `addProps` and its input, `addProps` SHALL send no input and SHALL give `{ status: "refused", text: "<path> changed while the props were added. Try again." }`.

#### Scenario: A hand edit during the call

- **WHEN** a text editor changes `views/Player.view.json` while a call of `addProps` is held before its input
- **THEN** the result has `status: "refused"`, and the part holds the text of the text editor

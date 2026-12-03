## MODIFIED Requirements

### Requirement: The tools checkScript and checkView check code and write nothing

`checkScript` and `checkView` SHALL take `target`, `name`, `code`, and the optional `sidecar`, and SHALL check the code as the file `<name>.ts` of the scripts folder, or `<name>.tsx` of the views folder, of the target. They SHALL write no file, send no input, and run no code of the project. A name SHALL match `^[A-Za-z][A-Za-z0-9]*$`. With no `sidecar`, they SHALL use the sidecar of the name in the code part of the target.

#### Scenario: A correct script

- **WHEN** a client calls `checkScript` for the target `product` with the name `Color` and the code of `Color.ts` of the sample product
- **THEN** the result holds `passes: true` and no problem, the record of the hub holds no new input, and no file of the project changes

#### Scenario: A correct view

- **WHEN** a client calls `checkView` for the target `product` with each of the names `ClearColor`, `Count`, and `Sprite`, and the code of the view of the sample product
- **THEN** each result holds `passes: true`

#### Scenario: A view of the workbench

- **WHEN** a client calls `checkView` for the target `workbench` with the name `AppBar` and the code of the view `AppBar`, which imports a component of the workbench page
- **THEN** the result holds `passes: true`

#### Scenario: A new script

- **WHEN** a client calls `checkScript` with the name `Flicker`, which has no file, and a `sidecar` with a component type of the target
- **THEN** the result is the result of the check of that code

#### Scenario: A new script with no sidecar

- **WHEN** a client calls `checkScript` for the name `Flicker`, which has no file, with no `sidecar`
- **THEN** the result is an error result with the text `The script Flicker has no sidecar. Give the argument sidecar with the ID of its component type.`

#### Scenario: A name with a path

- **WHEN** a client calls `checkView` with the name `../secret`
- **THEN** the result is the error result of `readView` for that name

## ADDED Requirements

### Requirement: checkScript and checkView check against the code part

The texts of the code part SHALL replace the files of the folder. With a `sidecar`, `checkScript` and `checkView` SHALL use the sidecar that `writeScript` or `writeView` checks for the same arguments. A target whose code part is not in the state SHALL give the error result `The <target> keeps no code in the state.`

#### Scenario: A sidecar of the state that is not on the disk yet

- **WHEN** a wish wrote the script `Hold` with its sidecar, the storage did not write the files yet, and a client calls `checkScript` with the name `Hold` and no `sidecar`
- **THEN** the check uses the sidecar of the state, and gives its result

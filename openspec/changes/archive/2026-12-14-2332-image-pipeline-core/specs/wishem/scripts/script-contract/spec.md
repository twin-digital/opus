## ADDED Requirements

### Requirement: The sidecar of a script can mark a stage type

`parseScriptSidecar` SHALL accept the optional key `stage` and SHALL give it in the sidecar and in the loaded script. It SHALL apply the rules of `wishem/image-pipeline/stage-contract`, "The key stage of a sidecar". A sidecar with no key `stage` SHALL load as before.

#### Scenario: A stage sidecar

- **WHEN** a sidecar has `"stage": { "each": true }`
- **THEN** the loaded script has `stage` with `each` `true`

#### Scenario: A value that is not valid

- **WHEN** a sidecar has `"stage": { "each": "sometimes" }`
- **THEN** the load gives the problem `<file>: the entry "stage.each" is not true or false`

### Requirement: A load can hold a built-in scripts folder

The loader, the script host, and the task process SHALL take the optional folder `builtInScripts`. The scripts of a load SHALL be the scripts of that folder and the scripts of the scripts folder. A script of the scripts folder with the name or the component type of a built-in script SHALL give a problem and SHALL NOT load. The digest of the set SHALL NOT hold the built-in scripts. The digest of each script SHALL hold the built-in scripts too. The watch SHALL NOT watch the built-in folder.

#### Scenario: Two folders

- **WHEN** the built-in folder holds `File` and `Pipeline`, and the scripts folder holds `AppBar`
- **THEN** the load gives the three scripts

#### Scenario: A clash

- **WHEN** the scripts folder holds `File` with its own component type, and `Mine` with the component type of the built-in `Pipeline`
- **THEN** the load gives the problems `File: the name is the name of a script that comes with Wishem` and `Mine: the component type has a script that comes with Wishem`, and the built-in scripts load

#### Scenario: A task of a built-in script under the permission model

- **WHEN** the task process runs with the permission model of Node.js and the built-in folder of the stage types, and the event `run` comes to a `File` stage
- **THEN** the task process loads the script `File` from the built-in folder, the task ends with a result, and a read of a file outside the scripts folders and their package folders still fails with `ERR_ACCESS_DENIED`

#### Scenario: The digest of the set

- **WHEN** a folder has the script `Widget`, and the load has a built-in scripts folder
- **THEN** the digest of the set equals the digest of `codeDigests` of a code part that holds the files of `Widget`, also when the folder holds a script that a built-in script keeps out

#### Scenario: No built-in folder

- **WHEN** a host gives no `builtInScripts`
- **THEN** the load is the load of the scripts folder, as before

### Requirement: The type of a component-list field in a script is a list of strings

The generated types of a script SHALL give a prop of a `component-list` field the type `readonly string[] | undefined`. `ref` and `through` SHALL NOT take a prop of a `component-list` field: the types `Refs` of a script SHALL hold no member for it.

#### Scenario: A script of a type with a list of components

- **WHEN** the component type of a script has the field `stages` of the type `component-list`
- **THEN** the generated type of the props has `readonly stages: readonly string[] | undefined`, and the generated type of the references has no member `stages`

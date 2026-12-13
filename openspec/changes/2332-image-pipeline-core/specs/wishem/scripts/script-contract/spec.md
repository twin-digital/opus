## ADDED Requirements

### Requirement: The sidecar of a script can mark a stage type

`parseScriptSidecar` SHALL accept the optional key `stage` and SHALL give it in the sidecar and in the loaded script. It SHALL apply the rules of `wishem/image-pipeline/stage-contract`, "The key stage of a sidecar". A sidecar with no key `stage` SHALL load as before.

#### Scenario: A stage sidecar

- **WHEN** a sidecar has `"stage": { "run": "manual" }`
- **THEN** the loaded script has `stage` with `run` `manual`

#### Scenario: A value that is not valid

- **WHEN** a sidecar has `"stage": { "run": "sometimes" }`
- **THEN** the load gives the problem `<file>: the entry "stage.run" is not "automatic" or "manual"`

### Requirement: A load can hold a built-in scripts folder

The loader and the script host SHALL take the optional folder `builtInScripts`. The scripts of a load SHALL be the scripts of that folder and the scripts of the scripts folder. A script of the scripts folder with the name or the component type of a built-in script SHALL NOT load, and the load SHALL give a problem. The digest of the set SHALL hold the built-in scripts. The watch SHALL NOT watch the built-in folder.

#### Scenario: Two folders

- **WHEN** the built-in folder holds `File` and `Result`, and the scripts folder holds `AppBar`
- **THEN** the load gives the three scripts

#### Scenario: A clash

- **WHEN** the scripts folder holds `File` with its own component type, and `Mine` with the component type of the built-in `Result`
- **THEN** the load gives the problems `File: the name is the name of a script that comes with Wishem` and `Mine: the component type has a script that comes with Wishem`, and the built-in scripts load

#### Scenario: No built-in folder

- **WHEN** a host gives no `builtInScripts`
- **THEN** the load is the load of the scripts folder, as before

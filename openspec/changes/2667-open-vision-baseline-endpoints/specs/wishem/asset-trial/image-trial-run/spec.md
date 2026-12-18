## MODIFIED Requirements

### Requirement: init makes the run folder

`wishem-image-trial init <run> --project <copy> --config <file> --brief <file> --criteria <file> [--vision <file>]` SHALL make the empty folder `<run>` with the subfolder `private/` (mode 0700) and the work folder `work/` (mode 0700). Each path SHALL be absolute. The configuration file, the brief, the criteria file, and the vision file SHALL be outside `<run>` and outside `<copy>`. `<run>` and `<copy>` SHALL each be outside the folder of the configuration file, of the brief, of the criteria file, and of the vision file, and outside the folder of the pin. `init` SHALL write `private/run.json`, `private/brief.md` (a copy of the brief), `private/secrets.json`, `private/criteria.txt`, and `private/designer-settings.json`, and SHALL print `init: <run>` and nothing else. A folder that exists and is not empty SHALL give `init: <run> exists and is not empty` and exit code 1, and SHALL change no file. A run folder or a copy inside a private place SHALL give `init: the <run folder|project> must be outside <folder>` and exit code 1, and SHALL change no file.

#### Scenario: A new run

- **WHEN** an operator runs `init` with a valid configuration, brief, and criteria file
- **THEN** the run folder holds `private/run.json`, `private/brief.md`, `private/secrets.json`, `private/criteria.txt`, `private/designer-settings.json`, and the empty folder `work/`, and `private/` has the mode 0700

#### Scenario: A brief inside the copy

- **WHEN** `--brief` names a file inside `<copy>`
- **THEN** `init` prints `init: the brief must be outside the run folder and the project` and ends with exit code 1

#### Scenario: A run folder inside the trial kit

- **WHEN** the brief is `/k/brief.md` and the run folder is `/k/runs/1`
- **THEN** `init` prints `init: the run folder must be outside /k` and ends with exit code 1, and makes no folder

#### Scenario: A vision inside the copy

- **WHEN** `--vision` names a file inside `<copy>`
- **THEN** `init` prints `init: the vision must be outside the run folder and the project` and ends with exit code 1

## ADDED Requirements

### Requirement: An open vision

A run that `init` makes with `--vision` SHALL have an open vision. `init` SHALL copy the vision file, byte for byte, to `private/vision.md` (mode 0600), and SHALL write `visionSha256`, the sha256 of the file, to `run.json`. `run.json` SHALL hold no text of the vision. A run with no `--vision` SHALL have a hidden vision: no `private/vision.md` and no `visionSha256`.

#### Scenario: A run with an open vision

- **WHEN** an operator runs `init` with `--vision /k/vision.md` that holds `fake-vision-5e2a`, and the configuration has `leakCheck` `off`
- **THEN** `private/vision.md` has the bytes of `/k/vision.md`, `run.json` has `visionSha256`, and `run.json` does not hold `fake-vision-5e2a`

#### Scenario: The designer cannot read the vision file

- **WHEN** a run has an open vision, and the designer agent tries to read the vision file of the trial kit
- **THEN** `private/designer-settings.json` refuses the read, because the folder of the vision file is a private place

### Requirement: An open vision needs the leak check off

`init` SHALL refuse `--vision` when the configuration has no `leakCheck` `off`, with `init: an open vision needs leakCheck off`, exit code 1, and no folder.

#### Scenario: An open vision with the leak check on

- **WHEN** an operator runs `init` with `--vision`, and the configuration has no `leakCheck`
- **THEN** `init` prints `init: an open vision needs leakCheck off`, ends with exit code 1, and makes no folder

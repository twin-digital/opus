# Spec Delta

## MODIFIED Requirements

### Requirement: init makes the run folder

`wishem-image-trial init <run> --project <copy> --config <file> --brief <file> --criteria <file>` SHALL make the empty folder `<run>` with the subfolder `private/` (mode 0700) and the work folder `work/` (mode 0700). Each path SHALL be absolute. The configuration file, the brief, and the criteria file SHALL be outside `<run>` and outside `<copy>`. `<run>` and `<copy>` SHALL each be outside the folder of the configuration file, of the brief, and of the criteria file, and outside the folder of the pin. `init` SHALL write `private/run.json`, `private/brief.md` (a copy of the brief), `private/secrets.json`, `private/criteria.txt`, and `private/designer-settings.json`, and SHALL print `init: <run>` and nothing else. A folder that exists and is not empty SHALL give `init: <run> exists and is not empty` and exit code 1, and SHALL change no file. A run folder or a copy inside a private place SHALL give `init: the <run folder|project> must be outside <folder>` and exit code 1, and SHALL change no file.

#### Scenario: A new run

- **WHEN** an operator runs `init` with a valid configuration, brief, and criteria file
- **THEN** the run folder holds `private/run.json`, `private/brief.md`, `private/secrets.json`, `private/criteria.txt`, `private/designer-settings.json`, and the empty folder `work/`, and `private/` has the mode 0700

#### Scenario: A brief inside the copy

- **WHEN** `--brief` names a file inside `<copy>`
- **THEN** `init` prints `init: the brief must be outside the run folder and the project` and ends with exit code 1

#### Scenario: A run folder inside the trial kit

- **WHEN** the brief is `/k/brief.md` and the run folder is `/k/runs/1`
- **THEN** `init` prints `init: the run folder must be outside /k` and ends with exit code 1, and makes no folder

# Spec Delta

## MODIFIED Requirements

### Requirement: Open starts a session of one project

`wishem-driver open <project> [--work <folder>]` SHALL start the workbench of the project folder, open its page in the pinned browser, and end with exit code 0 when the page shows the workbench. The session SHALL stay open after the command ends. The command SHALL print the URL of the page. It SHALL use no fixed path: each path is an argument or comes from the project folder. With `--work`, the session SHALL record the absolute path of the folder as its work folder, and `open` SHALL make the folder when it does not exist. A relative `--work` path SHALL be relative to the working folder of `open`.

#### Scenario: Open a fresh copy of the trial game

- **WHEN** an agent runs `wishem-driver open <copy>` for a fresh copy of the trial game
- **THEN** the command prints `open: <url>` and ends with exit code 0
- **AND** the page at that URL shows the wish dock

#### Scenario: The project folder is not a project

- **WHEN** an agent runs `wishem-driver open <folder>` for a folder that is not a Wishem project
- **THEN** the command prints the error of the workbench and ends with exit code 1
- **AND** no session process, workbench process, or browser container stays

#### Scenario: A work folder

- **WHEN** an operator runs `wishem-driver open <copy> --work <run>/work`
- **THEN** the session file of the copy holds the absolute path of `<run>/work`

### Requirement: Shot saves a screenshot

`wishem-driver shot <file>` SHALL save a PNG screenshot of the page to the file. A relative path SHALL be relative to the work folder of the session when the session has one, and else relative to the working folder of the command. The command SHALL make each missing folder of the path. The command SHALL print `shot: <absolute path>`.

#### Scenario: One screenshot

- **WHEN** an agent runs `wishem-driver shot run.png` in a session with no work folder
- **THEN** `run.png` in the working folder is a PNG image of the page

#### Scenario: A screenshot in the work folder

- **WHEN** the session has the work folder `/t/run/work`, and an agent runs `wishem-driver shot shots/a.png` in the folder `/home/agent`
- **THEN** the command prints `shot: /t/run/work/shots/a.png`, and that file is a PNG image of the page

#### Scenario: An absolute path

- **WHEN** the session has a work folder, and an agent runs `wishem-driver shot /t/other/b.png`
- **THEN** the screenshot goes to `/t/other/b.png`

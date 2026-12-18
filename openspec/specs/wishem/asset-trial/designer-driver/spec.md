# wishem/asset-trial/designer-driver Specification

## Purpose

The page driver lets a designer agent work in the workbench page one action at a time: open a project, send wishes, wait for the replies, press controls, press keys, take screenshots, and read the state of the page.

## Requirements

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

### Requirement: Open selects the workbench

`open` SHALL start the workbench of the checkout that holds the driver when it has no `--wishem` option. With `--wishem <command>`, it SHALL start that command (for example an installed `wishem`) as `<command> workbench <project> --port <port> --hub-port <port>`.

#### Scenario: An installed workbench

- **WHEN** an agent runs `wishem-driver open <copy> --wishem /opt/wishem/bin/wishem`
- **THEN** the driver starts `/opt/wishem/bin/wishem workbench <copy>` with a page port and a hub port

### Requirement: Open uses free ports

`open` SHALL take the page port and the hub port from the system at each start, unless `--port` or `--hub-port` gives one. It SHALL use no port from 4771 to 4773 and no port of the port table of the flow.

#### Scenario: Two projects at the same time

- **WHEN** an agent opens two different projects
- **THEN** each session has its own page port, hub port, and browser container, and the two sessions work at the same time

### Requirement: One session for each project

`open` SHALL refuse a project that has a live session, with the message `open: <project> has an open session; run close first` and exit code 1. A session file of a session process that has ended SHALL not block `open`.

#### Scenario: A second open

- **WHEN** an agent runs `open` two times for one project with no `close` between them
- **THEN** the second command prints the refusal, ends with exit code 1, and does not change the first session

### Requirement: The commands find the session of the project

Each command other than `open` SHALL find the session from `--project <folder>`, else from the variable `WISHEM_DRIVER_PROJECT`, else from the working folder. With no live session, the command SHALL print `<command>: no open session for <folder>` and end with exit code 1.

#### Scenario: No session

- **WHEN** an agent runs `wishem-driver state --project <copy>` and no session of `<copy>` is open
- **THEN** the command prints `state: no open session for <copy>` and ends with exit code 1

### Requirement: Wish sends a wish

`wishem-driver wish <text>` SHALL type the text in the wish box, send it, and end with exit code 0 when the in-app agent starts the wish. When the page refuses the wish or the wish box is not enabled, the command SHALL print the text that the page shows and end with exit code 1.

#### Scenario: A wish starts

- **WHEN** an agent runs `wishem-driver wish "Describe the product in one sentence"`
- **THEN** the conversation shows the wish, and the command prints `wish: sent` and ends with exit code 0

#### Scenario: The wish box is not enabled

- **WHEN** a wish runs and the agent runs `wish` again
- **THEN** the command prints the reason that the page shows and ends with exit code 1

### Requirement: Wait-reply prints the reply of the agent

`wishem-driver wait-reply [--timeout <s>]` SHALL wait until the in-app agent is not busy at 4 polls in a row, 1 second apart, then print the text of the last turn of the conversation and the line `wait-reply: <n> s`, and end with exit code 0. The default limit SHALL be 900 seconds. When a question waits for an answer (the dock shows the text `Wishem waits for your answer`), the command SHALL return at once, print the text of the question, the line `buttons: <names>` with the names of its buttons, and the line `wait-reply: question`, and end with exit code 3. After `click` answers the question, the next `wait-reply` SHALL wait for the same wish.

#### Scenario: The reply of a fake agent

- **WHEN** the fake agent replies "The script Count adds 10 to the count at each tick." and an agent runs `wait-reply`
- **THEN** the output holds that sentence and ends with the line `wait-reply: <n> s`, and the exit code is 0

#### Scenario: A question of a package

- **WHEN** the agent asks to add a package and an agent runs `wait-reply`
- **THEN** the command returns at once, prints the question, `buttons: Allow, Deny`, and `wait-reply: question`, ends with exit code 3, and adds no line to the wish log

#### Scenario: The limit

- **WHEN** the agent is still busy at the limit of `--timeout 5`
- **THEN** the command prints the text of the last turn and the line `wait-reply: limit 5 s`, and ends with exit code 2

### Requirement: Each wish goes to the wish log

The driver SHALL add one JSON line to `<project>/.wishem/driver/wishes.jsonl` for each reply that `wait-reply` prints, and no line for a question. The line of a wish with a question holds the work time and the wait time of all calls of that wish. The line has the time, the text of the wish, the seconds of work, the seconds that a question waited for the person (`waitedSeconds`), whether the limit stopped the wait, and the reply. The seconds of work SHALL NOT include the time from the return of a question to the next call of `wait-reply`.

#### Scenario: One wish

- **WHEN** an agent sends one wish and runs `wait-reply`
- **THEN** `wishes.jsonl` has one line with the text of the wish and the reply

### Requirement: Click presses one control by its name

`wishem-driver click <label> [--in <name>]` SHALL press the one visible control whose accessible name is exactly the label: a button, a check box, a radio button, a tab, a link, a menu item, or a switch. `--in` SHALL limit the search to the element with that accessible name. With no match, more than one match, or a control that is not enabled, the command SHALL print the reason and end with exit code 1.

#### Scenario: Press Run

- **WHEN** an agent runs `wishem-driver click Run` in a session of the trial game
- **THEN** the product construct runs, and the command prints `click: Run` and ends with exit code 0

#### Scenario: Two matches

- **WHEN** the page has two visible controls with the name of the label
- **THEN** the command prints `click: 2 controls have the name "<label>"; use --in` and ends with exit code 1

### Requirement: Key presses a key on the stage

`wishem-driver key <key> [--hold <ms>]` SHALL give the focus to the stage and press the key, with the key names of Playwright (for example `ArrowLeft`, `Space`). With `--hold`, it SHALL keep the key down for that time. When the page has no stage, the command SHALL end with exit code 1.

#### Scenario: Move the player

- **WHEN** the trial game runs and an agent runs `wishem-driver key ArrowLeft --hold 500`
- **THEN** the stage gets the key down, and the key up after 500 ms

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

### Requirement: State prints the state of the panel and the stage

`wishem-driver state` SHALL print the state of the page in the format of `page-driver.mjs`: the lines `entities:`, the rows, `alert:`, `inspector:`, `run:`, and `stage:`, or `panel: none`. After these lines, it SHALL print `tasks: working` when the page holds a task status that works, and `tasks: idle` otherwise. The last line SHALL be `agent: busy` when the wish dock shows the button `Stop` or the text `Wishem is working`, and `agent: idle` otherwise.

#### Scenario: The trial game after Run

- **WHEN** the trial game runs and an agent runs `wishem-driver state`
- **THEN** the output has a line that starts with `run: ` and a line that starts with `stage: `

#### Scenario: A task works

- **WHEN** a view on the page shows the `TaskStatus` of a working task and an agent runs `wishem-driver state`
- **THEN** the output has the line `tasks: working`

### Requirement: Close stops the session

`wishem-driver close` SHALL stop the workbench, the browser, the browser container, and the session process, remove the session file, and end with exit code 0. When the session process has already ended, `close` SHALL remove what is left and end with exit code 0.

#### Scenario: Close after a test

- **WHEN** an agent runs `close` for an open session
- **THEN** no process of the session and no browser container of the session stays, and the session file is gone

### Requirement: A session that fails tells the agent

When the workbench or the browser of an open session ends, each later command except `close` SHALL print `<command>: the session failed: <reason>` and end with exit code 1. When the session does not start in the start limit (default 180 seconds, `--start-limit <s>`), `open` SHALL stop each started process, print the last lines of the session log, and end with exit code 1.

#### Scenario: The workbench ends

- **WHEN** the workbench process of a session ends and an agent runs `state`
- **THEN** the command prints the failure with the exit code of the workbench and ends with exit code 1

### Requirement: The tool guide

The README of the package SHALL say how an agent uses the driver: the commands, their options, their output, the exit codes, the session files, and one example session from `open` to `close`.

#### Scenario: The example session runs

- **WHEN** a reader runs the commands of the example session on a fresh copy of the trial game
- **THEN** each command gives the output that the guide shows, except for times, ports, and the reply text

### Requirement: Each command goes to the command log

The driver SHALL add one JSON line to `<project>/.wishem/driver/commands.jsonl` for each command that it runs: the time, the command name (`open`, `wish`, `wait-reply`, `click`, `key`, `shot`, `state`, `close`, or another command of the driver), the label of a `click` or the key of a `key`, the count of words of a `wish`, and the exit code. The line SHALL NOT hold the text of a wish or a token.

#### Scenario: A click and a wish

- **WHEN** an agent runs `wishem-driver click Run` and then `wishem-driver wish "make the ship red"`
- **THEN** `commands.jsonl` has a line `click` with the label `Run` and a line `wish` with 4 words, and no line holds `make the ship red`

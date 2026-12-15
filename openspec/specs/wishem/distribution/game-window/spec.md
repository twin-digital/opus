# wishem/distribution/game-window Specification

## Purpose

Defines how an exported game runs on the computer of the player: one window with the name of the game, one instance, a clear failed start, and no process that stays after the window closes.

## Requirements

### Requirement: The game opens in its own window

At the start of `<name>.exe`, the game window SHALL start `run.mjs` of `resources/app/build/` with `--port 0` and the Node.js of the Electron release. At the line `wishem: page at <url>` of `run.mjs`, it SHALL open one window with the title `<name>` at that URL. The page title SHALL not change the window title. The window SHALL have no menu bar.

#### Scenario: A start on Windows with no Node.js

- **WHEN** the player extracts the zip on Windows with no Node.js and starts `my-game.exe`
- **THEN** one window with the title `my-game` shows the page of the game, and the player can press `Start` and play

### Requirement: The game processes keep the permission model

The game window SHALL start the game processes as child processes of the Node.js of the Electron release, so that `run.mjs` starts the construct process and the task process with the same flags as `node run.mjs`. It SHALL not use a utility process of Electron for a game process.

#### Scenario: A read outside the build

- **WHEN** a script of the exported game reads a file outside `resources/app/build/` with `node:fs`
- **THEN** the read fails with `ERR_ACCESS_DENIED`

### Requirement: The window shows only the page of the game

The window SHALL use context isolation and the sandbox, with no Node.js in the page. It SHALL open no second window, and SHALL not navigate to an address with a different origin.

#### Scenario: A link to a different site

- **WHEN** a view of the game opens `https://example.com/`
- **THEN** the window stays on the page of the game, and no window opens

### Requirement: A close of the window stops each process of the game

When the window closes, the game window SHALL ask `run.mjs` to stop through its IPC channel. When `run.mjs` does not end in 7 seconds, the game window SHALL kill it. Then the game window SHALL end. When the IPC channel closes because the game window ended, `run.mjs` SHALL stop as at `SIGTERM`.

#### Scenario: The player closes the window

- **WHEN** the player closes the window
- **THEN** in 10 seconds, no process of the game folder runs, and `run.mjs` ended with exit code 0

#### Scenario: The game window ends with no message

- **WHEN** the game window process ends and sends no stop message
- **THEN** `run.mjs`, the construct process, and the task process end

### Requirement: A second start brings the first window to the front

When a game window of the same game runs, a second start of `<name>.exe` SHALL start no `run.mjs`, SHALL bring the window of the first start to the front (restored when it is minimized), and SHALL end.

#### Scenario: Two starts

- **WHEN** the game runs and the player starts `my-game.exe` again
- **THEN** the first window comes to the front, no second window opens, no message about a port shows, and only one `run.mjs` runs

### Requirement: A failed start shows the lines

When `run.mjs` ends before the page line, or gives no page line in 40 seconds, the game window SHALL stop `run.mjs`, show a message box with the title `<name>`, the text `The game did not start.`, and the last 20 lines of `run.mjs`, and SHALL end when the player closes the box. When `run.mjs` ends while the window shows, the game window SHALL show a message box with the text `The game stopped.` and the last 20 lines, and SHALL end.

#### Scenario: A build that does not start

- **WHEN** `run.mjs` ends with exit code 1 and the line `wishem: the construct process did not start in 20 seconds`
- **THEN** a message box shows `The game did not start.` and that line, and no window of the page opens

### Requirement: The game window writes a log

The game window SHALL write each output line of `run.mjs` to the file `game.log` in the logs folder of the application (`%APPDATA%\<name>\logs\game.log` on Windows). A start SHALL replace the file of the last start. The game window SHALL give the path to the page in the query parameter `log` of the page URL.

#### Scenario: The lines of a fault

- **WHEN** a handler of a script throws in the exported game
- **THEN** `game.log` holds the line `wishem: the script <name> failed at the event <event>: <message>`

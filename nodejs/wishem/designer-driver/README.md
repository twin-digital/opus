# @thrashplay/wishem-designer-driver

The command `wishem-driver`. An agent opens the workbench of a Wishem project in a browser, sends wishes, and reads the page. The package is private. It has no public code API: `src/index.ts` exports only types.

## Commands

```
wishem-driver open <project> [--wishem <command>] [--port <n>] [--hub-port <n>] [--width <px>] [--start-limit <s>]
wishem-driver wish <text> [--project <folder>]
wishem-driver wait-reply [--timeout <s>] [--project <folder>]
wishem-driver click <label> [--in <name>] [--project <folder>]
wishem-driver key <key> [--hold <ms>] [--project <folder>]
wishem-driver shot <file> [--project <folder>]
wishem-driver state [--project <folder>]
wishem-driver close [--project <folder>]
```

- A command other than `open` finds the project from `--project`, else from `WISHEM_DRIVER_PROJECT`, else from the working folder.
- `--width` has the default 1500. `--start-limit` has the default 180 seconds. `--timeout` has the default 900 seconds.
- `open` takes the page port and the hub port from the system, unless `--port` or `--hub-port` gives one. It uses no port from 4771 to 4773, no port of `docs/flow/ports.md`, and no port from 20000 to 29999.
- One project has at most one session. The session file is `<project>/.wishem/driver/session.json` (mode 0600, in a folder with mode 0700).
- `wish` takes the text as one argument. Quote it.

## Exit codes

| Code | Meaning                                |
| ---- | -------------------------------------- |
| 0    | The command is done.                   |
| 1    | An error, a refusal, or a usage error. |
| 2    | The limit of `wait-reply`.             |

An error line is `<command>: <message>` on the error output. A usage error prints the usage and ends with exit code 1.

## Open a project

```
wishem-driver open <project> [--wishem <command>] [--port <n>] [--hub-port <n>] [--width <px>] [--start-limit <s>]
```

- `open` starts the workbench of the project folder, opens its page in the pinned browser, prints `open: <url>`, and ends with exit code 0. The session stays open after the command ends.
- `open` starts the workbench of the checkout that holds the driver. With `--wishem <command>`, it starts `<command> workbench <project> --port <n> --hub-port <n>` instead (for example an installed `wishem`).
- One project has at most one live session. A second `open` prints `open: <project> has an open session; run close first` and ends with exit code 1. The session file of a session process that has ended does not block `open`.
- The browser container is `wishem-playwright-driver-<12 hex>`. The hex comes from the real path of the project, so two projects have two containers.
- When the workbench ends before it serves the page, or the page does not show the wish dock, `open` prints the last 20 lines of `<project>/.wishem/driver/session.log` and ends with exit code 1. No process and no container stays.
- When the session does not start in the start limit (default 180 seconds, `--start-limit <s>`), `open` stops each started process, prints the last lines of the log, and ends with exit code 1.
- When the workbench or the browser of an open session ends, each later command except `close` prints `<command>: the session failed: <reason>` and ends with exit code 1.

## Close

```
wishem-driver close [--project <folder>]
```

`close` stops the workbench, the browser, the browser container, and the session process, removes the session file, prints `close: done`, and ends with exit code 0. When the session process has already ended, `close` removes what is left. `close` is safe to run again.

## Tests

`pnpm test` runs the unit tests. `pnpm test:ui` runs `tests/driver.ui.test.ts`: it starts the browser container, so it needs Docker.

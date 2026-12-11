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

## State

The commands are not complete yet. Each command parses its arguments, then prints `<command>: not implemented` and ends with exit code 1.

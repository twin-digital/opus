# @thrashplay/wishem-designer-driver

The command `wishem-driver`. An agent opens the workbench of a Wishem project in a browser, sends wishes, and reads the page. The package is private. It has no public code API: `src/index.ts` exports only types.

## Commands

```
wishem-driver open <project> [--wishem <command>] [--port <n>] [--hub-port <n>] [--work <folder>] [--width <px>] [--start-limit <s>]
wishem-driver wish <text> [--project <folder>]
wishem-driver wait-reply [--timeout <s>] [--project <folder>]
wishem-driver click <label> [--in <name>] [--project <folder>]
wishem-driver fill <label> <value> [--in <name>] [--project <folder>]
wishem-driver controls [--in <name>] [--project <folder>]
wishem-driver key <key> [--hold <ms>] [--project <folder>]
wishem-driver shot <file> [--project <folder>]
wishem-driver state [--project <folder>]
wishem-driver close [--project <folder>]
wishem-driver --help
```

- A command other than `open` finds the project from `--project`, else from `WISHEM_DRIVER_PROJECT`, else from the working folder.
- `--width` has the default 1500. `--start-limit` has the default 180 seconds. `--timeout` has the default 900 seconds.
- `open` takes the page port and the hub port from the system, unless `--port` or `--hub-port` gives one. It uses no port from 4771 to 4773, no port of `docs/flow/ports.md`, and no port from 20000 to 29999.
- One project has at most one session. The session file is `<project>/.wishem/driver/session.json` (mode 0600, in a folder with mode 0700).
- `--work <folder>` gives the work folder of the session (see "Open a project"). `shot` saves a relative path in it.
- `wish` takes the text as one argument. Quote it.
- `--help` and `help` print the usage on the standard output and end with exit code 0. They need no session.

## Exit codes

| Code | Meaning                                |
| ---- | -------------------------------------- |
| 0    | The command is done.                   |
| 1    | An error, a refusal, or a usage error. |
| 2    | The limit of `wait-reply`.             |
| 3    | A question waits for an answer.        |

An error line is `<command>: <message>` on the error output. A usage error prints the usage and ends with exit code 1.

## Open a project

```
wishem-driver open <project> [--wishem <command>] [--port <n>] [--hub-port <n>] [--work <folder>] [--width <px>] [--start-limit <s>]
```

- `open` starts the workbench of the project folder, opens its page in the pinned browser, prints `open: <url>`, and ends with exit code 0. The session stays open after the command ends.
- `open` starts the workbench of the checkout that holds the driver. With `--wishem <command>`, it starts `<command> workbench <project> --port <n> --hub-port <n>` instead (for example an installed `wishem`).
- With `--work <folder>`, `open` makes the folder when it does not exist, and records its absolute path as `work` in `session.json`. A relative path is relative to the working folder of `open`. Without `--work`, the session has no work folder.
- One project has at most one live session. A second `open` prints `open: <project> has an open session; run close first` and ends with exit code 1. The session file of a session process that has ended does not block `open`.
- The browser container is `wishem-playwright-driver-<12 hex>`. The hex comes from the real path of the project, so two projects have two containers.
- The browser container stops itself and is removed after 600 seconds with no browser connection. The container has the label `wishem.owner=<host>:<pid of the session process>`. Each `open` removes the driver containers of this host whose session process has ended (a cut run leaves such a container).
- When the workbench ends before it serves the page, or the page does not show the wish dock, `open` prints the last 20 lines of `<project>/.wishem/driver/session.log` and ends with exit code 1. No process and no container stays.
- When the session does not start in the start limit (default 180 seconds, `--start-limit <s>`), `open` stops each started process, prints the last lines of the log, and ends with exit code 1.
- When the workbench or the browser of an open session ends, each later command except `close` prints `<command>: the session failed: <reason>` and ends with exit code 1.

## Close

```
wishem-driver close [--project <folder>]
```

`close` stops the workbench, the browser, the browser container, and the session process, removes the session file, prints `close: done`, and ends with exit code 0. When the session process has already ended, `close` removes what is left. `close` is safe to run again.

## Page commands

Each page command needs an open session. When the workbench or the browser has ended, it prints `<command>: the session failed: <reason>` and ends with exit code 1. The session process runs one page command at a time.

### Wish

```
wishem-driver wish <text> [--project <folder>]
```

`wish` types the text in the wish box and presses Enter. It prints `wish: sent` and ends with exit code 0 when the in-app agent starts the wish (the button `Stop` shows, or the conversation has a new turn). When the wish box is not enabled, or the page shows a refusal, it prints the text of the page and ends with exit code 1. When the page does not start the wish in 10 s, it prints `wish: the page did not start the wish` and ends with exit code 1.

### Wait-reply

```
wishem-driver wait-reply [--timeout <s>] [--project <folder>]
```

`wait-reply` polls every second. When the agent is not busy for 4 polls in a row, it prints the text of the last turn of the conversation (or `No wishes yet.`) and `wait-reply: <n> s`, and ends with exit code 0. `<n>` is the seconds of work of the wish, all calls together. When a question waits for an answer (the dock shows `Wishem waits for your answer`), it returns at once. It prints the text of the question, the line `buttons: <names>` with the names of the buttons of the question, and the line `wait-reply: question`, adds no line to the wish log, and ends with exit code 3. Answer with `click <button>`, then run `wait-reply` again: it waits for the same wish. At the limit (default 900 s of one call), it prints the text as it is and `wait-reply: limit <s> s`, and ends with exit code 2. `wait-reply` is for use after `wish`: the first polls that show no work count as quiet, so a call before the wish starts returns the last turn at once. The call waits for the `--timeout` plus 30 s. Each other command except `close` waits at most 120 s for the session, and `close` waits at most 30 s. When the session does not answer in that time, the command prints `<command>: the session did not answer in the limit of <s> s` and ends with exit code 1.

### The wish log

Each reply that `wait-reply` prints adds one JSON line (a question adds none, so one wish has one line) to `<project>/.wishem/driver/wishes.jsonl`:

```json
{
  "at": "<ISO time>",
  "text": "<the last wish>",
  "wishAt": "<ISO time of the last wish>",
  "seconds": 38,
  "waitedSeconds": 0,
  "timedOut": false,
  "reply": "<the reply>"
}
```

`text` is empty when the session has sent no wish. `wishAt` is the time at which the session sent the last wish, and it is absent when the session has sent no wish. Each reply of one wish has the same `wishAt`, so a count of the different `wishAt` values is the count of wishes. `seconds` is the time of work: the time from the return of a question to the next call of `wait-reply` is not in it. `waitedSeconds` is that time.

### The command log

Each command that runs adds one JSON line to `<project>/.wishem/driver/commands.jsonl`, after the command ends:

```json
{ "at": "<ISO time>", "command": "click", "label": "Run", "exitCode": 0 }
```

`command` is the name of the command. `label` shows for `click`, `key` for `key`, and `words` (the count of words) for `wish`. The line holds no text of a wish and no token. A command with no open session also adds a line. `open` adds a line when its project folder is there. When the write fails, the command prints one warning line on stderr and keeps its exit code.

### Click

```
wishem-driver click <label> [--in <name>] [--project <folder>]
```

`click` presses the one visible button, check box, radio button, tab, link, menu item, or switch whose accessible name is exactly the label. `--in <name>` limits the search to the element `[aria-label="<name>"]`. It then waits until the page has no `[aria-busy="true"]` element (at most 5 s) and prints `click: <label>`. With no match it prints `click: no control has the name "<label>"`. With more than one match it prints `click: <n> controls have the name "<label>"; use --in`. With a control that is not enabled it prints `click: the control "<label>" is not enabled`. With `--in`, when more than one element has the name, it prints `click: <n> elements have the name "<name>"`. Each of these ends with exit code 1. The unit tests cover these messages. The UI test does not click a name with two matches or a control that is not enabled.

### Fill

```
wishem-driver fill <label> <value> [--in <name>] [--project <folder>]
```

`fill` sets the one visible control whose accessible name is exactly the label. The control is a text field, a text area, a number field, a select, a combobox, a slider, or a color field. `--in <name>` limits the search as for `click`. The page gets the events of a person, so the app saves the value:

- A text field, a text area, and a number field: `fill` types the value and leaves the control (blur). The app saves the value on the blur.
- A select: `fill` selects the option with this text, else the option with this value.
- A combobox with a popup: `fill` opens the popup and selects the option with this name. A combobox that is a field: `fill` types the value, then selects the option with this name when the popup shows one.
- A slider: `fill` sets the number of a range field. For a slider with the role `slider`, `fill` presses the arrow keys until the value is reached.
- A color field takes `#rrggbb`.

`fill` waits until the page has no `[aria-busy="true"]` element (at most 5 s). Then `fill` reads the control until it has the asked value (at most 3 s), because an app can apply a value late. For a slider with the role `slider`, `fill` also waits at most 3 s for the value to change after each key. `fill` prints `fill: <label> = <value after the change>`. A new line in a value prints as `\n`. `fill` writes no file and sets no image bytes.

Each of these ends with exit code 1 and prints on the error output:

- `fill: no control has the name "<label>"`
- `fill: <n> controls have the name "<label>"; use --in`
- `fill: <n> elements have the name "<name>"` (with `--in`)
- `fill: the control "<label>" is not enabled`
- `fill: the control "<label>" does not accept "<value>"; it has "<value now>"`

The value is not accepted when the control has not the value after the change (for example a number field that gets text, a select with no such option, a slider out of range, or a field that the app resets).

### Controls

```
wishem-driver controls [--in <name>] [--project <folder>]
```

`controls` prints one line for each visible control that `fill` can set: `<name> [<kind>] = <value>`, with ` [disabled]` at the end of a control that is not enabled. `<kind>` is `text`, `textarea`, `number`, `select`, `combobox`, `slider`, or `color`. The value of a select is the text of the selected option. A control with no accessible name, and a hidden control, are not in the list. With no control, it prints `controls: none`. A name that two lines have needs `--in` for `fill`.

```
$ wishem-driver controls
Model [combobox] = Game
Name [text] =
Side [combobox] = Product
Wish [textarea] =
$ wishem-driver fill Side Workbench
fill: Side = Workbench
```

### Key

```
wishem-driver key <key> [--hold <ms>] [--project <folder>]
```

`key` clicks the stage, then presses the key (the key names of Playwright, for example `ArrowLeft` or `Space`). With `--hold`, it keeps the key down for that time. It prints `key: <key>`. When the page has no stage, it prints `key: the page has no stage` and ends with exit code 1.

### Shot

```
wishem-driver shot <file> [--project <folder>]
```

`shot` saves a PNG screenshot of the whole page. A relative path is relative to the work folder of the session when it has one (`open --work`), and else to the working folder of the command. An absolute path stays as it is. `shot` makes each missing folder of the path. It prints `shot: <absolute path>`.

### State

```
wishem-driver state [--project <folder>]
```

`state` prints the lines `entities:`, one line for each row (`<Component>.<field> = <value>`, with the marks `[saving]` and `[no value]`), `alert:`, `inspector:`, `run:`, and `stage:`, or `panel: none`. The line before the last line is `tasks: working` when the page shows a task status that works, and `tasks: idle` otherwise. The command does not see a task whose status the page does not show. The last line is `agent: busy` when the dock shows the button `Stop` or the text `Wishem is working`, and `agent: idle` otherwise. The format is the format of `page-driver.mjs`.

## Use by an agent

- Run one command for each action: `open`, then `wish`, `wait-reply`, `click`, `key`, `shot`, `state`, then `close`.
- Set `WISHEM_DRIVER_PROJECT` to the project folder one time, so each command finds the session.
- Quote the text of a wish. The shell must pass it as one argument.
- Call `wait-reply` after each `wish`. Read the reply, then decide the next command. On exit code 3, read the question and its buttons, press one with `click`, and call `wait-reply` again.
- Call `close` at the end, also after an error. `close` removes the browser container.

## Session files

All files are in `<project>/.wishem/driver/`.

| File             | Content                                                                                                                       |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `session.json`   | The process ids, the control endpoint, the token, and the work folder (`work`) of the session. Mode 0600. `close` removes it. |
| `session.log`    | The output of the workbench and of the driver. `open` prints its last lines when the start fails.                             |
| `wishes.jsonl`   | One line for each reply that `wait-reply` printed (see "The wish log").                                                       |
| `commands.jsonl` | One line for each command (see "The command log").                                                                            |

## Start the workbench

- With the checkout: build the driver first, then run the bin from the root of the checkout.

```
pnpm exec turbo run build --filter @thrashplay/wishem-designer-driver...
node nodejs/wishem/designer-driver/bin/wishem-driver.js open <project>
```

- With an installed workbench: `wishem-driver open <project> --wishem wishem`. The driver runs `wishem workbench <project> --port <n> --hub-port <n>`.

## The model of the in-app agent

The in-app agent is the Claude command. It reads `ANTHROPIC_MODEL` from its environment. `open` starts the workbench with the environment of `open`. To choose the model, set the variable for `open`:

```
ANTHROPIC_MODEL=<model> wishem-driver open <project>
```

## Example session

The session below ran on a fresh copy of the trial game with the real in-app agent. Times, ports, entity ids, and the reply text change from run to run. `state` prints more entities than the example shows (`...`).

```
$ pnpm --silent --filter @thrashplay/wishem-trial-game fresh-copy /tmp/trial-1
$ export WISHEM_DRIVER_PROJECT=/tmp/trial-1
$ wishem-driver open /tmp/trial-1 --work /tmp/run-1/work
open: http://127.0.0.1:39909/
$ wishem-driver open /tmp/trial-1
open: /tmp/trial-1 has an open session; run close first
$ wishem-driver wish "Describe the product in one sentence"
wish: sent
$ wishem-driver wait-reply
> Describe the product in one sentence

The game is a Space Invaders-style shooter. You move a ship along the bottom of the screen and fire one shot at a time upward. ...
wait-reply: 13 s
$ wishem-driver click Run
click: Run
$ wishem-driver key ArrowLeft --hold 500
key: ArrowLeft
$ wishem-driver state
entities: Player shot e_7a9f6265; Enemy shot e_cf4a2511; ...; Game e_b2678db4
inspector: Select an entity or an asset to change it.
run: Running tick 10 0.50 s [stop pause]
stage: ;
$ wishem-driver shot shots/run.png
shot: /tmp/run-1/work/shots/run.png
$ wishem-driver click Save
click: no control has the name "Save"
$ echo $?
1
$ wishem-driver close
close: done
$ wishem-driver state
state: no open session for /tmp/trial-1
```

## Tests

`pnpm test` runs the unit tests. `pnpm test:ui` runs `tests/*.ui.test.ts`: it starts the browser container, so it needs Docker. `tests/fill-controls.ui.test.ts` runs `fill` and `controls` on a page with each control type.

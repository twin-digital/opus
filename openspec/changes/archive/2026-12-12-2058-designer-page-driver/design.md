# Design

## Context

See proposal.md, "Why". These facts shape the design:

- `runBrowserServer` of `@thrashplay/wishem-browser-server` starts the pinned Playwright image in Docker, runs a command (`process.argv[2]` and the arguments after it) with `WISHEM_BROWSER_WS_ENDPOINT` set, and removes the container when the command ends. The container name is `wishem-playwright-<8 hex of sha1(hostname:packageDir)>`. At start it removes a container of the same name.
- A page in that browser reaches a server of this computer on `127.0.0.1` with `chromium.connect(endpoint, { exposeNetwork: '<loopback>' })`.
- `wishem workbench <folder> --port <n> --hub-port <n>` (the launcher `nodejs/wishem/workbench-archive/bin/wishem.js`, package `@thrashplay/wishem`) installs the packages of the project and starts the workbench. It prints `wishem: workbench at <url>` when the page serves.
- The Claude adapter of the agent runs the command `claude` from `PATH`. `nodejs/wishem/agent/tests/fake-claude.mjs` is a fake of that command. It reads its script from the file of `WISHEM_FAKE_CLAUDE`. With `{ "fixture": "success" }` its reply is "The script Count adds 10 to the count at each tick."
- The wish dock is `aside[aria-label="Wishes"]`. It holds the log `Conversation` (each direct child is one turn), the text box `Wish`, the button `Stop` while a wish runs, and a refusal line with the attribute `data-shown-error`.
- `page-driver.mjs` has the readers and the format of `state` (`readPanel`, `readRun`, `readState`, `formatState`).
- The `.gitignore` of a Wishem project ignores `.wishem/`, and `freshCopy` does not copy it.

## Goals / Non-Goals

**Goals:**

- One action for each command, with a short, stable text output for an agent.
- One session for each project, and two projects at the same time.
- No process and no container stays after `close` or after a failed `open`.

**Non-Goals:**

- No change to the workbench page, the agent, or the trial game.
- No change to `page-driver.mjs`.
- No generic `eval`, `text`, or `logs` command. The trial permits only wishes and page actions.
- No limit of wishes or time for a trial. The trial brief owns them.

## Decisions

### D1. The package

`nodejs/wishem/designer-driver`, name `@thrashplay/wishem-designer-driver`, private, ESM, built with the `build` script of the repository to `dist/`. The bin `wishem-driver` is `bin/wishem-driver.js`, which imports `../dist/cli.js`, as in `fake-image-service`. Source files:

| File                  | Content                                                                     |
| --------------------- | --------------------------------------------------------------------------- |
| `src/cli.ts`          | Parses the command line, runs one command, sets the exit code.              |
| `src/args.ts`         | `parseCommand`: the commands and options of D2.                             |
| `src/session-file.ts` | The session folder, `readSession`, `writeSession`, `isLive`, `findProject`. |
| `src/ports.ts`        | `freePort`: a free port of the system that is not a forbidden port.         |
| `src/session.ts`      | The session process (D3): starts `runBrowserServer` with the page host.     |
| `src/page-host.ts`    | The page host (D3): the workbench, the page, the control endpoint.          |
| `src/page-actions.ts` | The actions of D5 on a Playwright `Page`.                                   |
| `src/page-state.ts`   | The readers and the format of `state`, ported from `page-driver.mjs`.       |
| `src/client.ts`       | `callSession`: one call to the control endpoint.                            |

Dependencies: `@thrashplay/wishem-browser-server` and `@playwright/test` (catalog). Development dependencies: `@thrashplay/wishem` (the default launcher), `@thrashplay/wishem-trial-game` (the test project), and the shared tool packages that `pnpm sync` adds. Scripts: the synced scripts and `test:ui` = `node --test --test-concurrency=1 "tests/*.ui.test.ts"`.

### D2. The command line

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

- The project of a command other than `open`: `--project`, else `WISHEM_DRIVER_PROJECT`, else the working folder. The driver makes it absolute with `realpath`.
- `--width` default 1500; the height is 950 (the size of the #1382 runs). `--start-limit` default 180. `--timeout` default 900.
- Exit codes: 0 done; 1 error or refusal; 2 the limit of `wait-reply`. An error line is `<command>: <message>` on the error output. A usage error prints the usage and ends with exit code 1.
- `wish` takes the text as one argument; an agent quotes it.

### D3. The processes

`open` checks the session file (D4), then starts the session process detached (`spawn(process.execPath, [dist/session.js, <project>, <options JSON>], { detached: true, stdio: ['ignore', log, log] })`, then `unref`). The log is `<project>/.wishem/driver/session.log`. `open` then polls the session file every 250 ms until its `state` is `open` or `failed`, or until the start limit.

The session process sets `process.argv` to `[node, session.js, node, dist/page-host.js, <project>, <options JSON>]` and calls `runBrowserServer({ packageDir, container })` (D6). So the page host is the command of the browser server, and the browser server removes the container when the page host ends.

The page host:

1. Writes the session file with `state: "starting"` and the process IDs.
2. Takes the ports (`freePort`, D7) and starts the workbench: `spawn(<launcher>, ['workbench', project, '--port', p, '--hub-port', h], { detached: true })` with the environment of `open`. The default launcher is `[process.execPath, join(<launcher folder>, 'bin', 'wishem.js')]`, where `<launcher folder>` is `join(dirname(fileURLToPath(import.meta.resolve('@thrashplay/wishem'))), '..')` (the package exports only `import` conditions, so `createRequire` cannot resolve it). `--wishem <command>` replaces it.
3. Reads the output of the workbench into the log. Waits for the line `wishem: workbench at <url>`.
4. Connects to the browser, opens a page with the viewport, goes to the URL, and waits until `aside[aria-label="Wishes"]` is visible.
5. Starts the control endpoint (D4) and writes the session file with `state: "open"`.

When the workbench ends, or the browser disconnects, the page host writes `state: "failed"` with the reason. It keeps the endpoint, and each call except `close` answers with that reason. On `close`, on SIGTERM, or on SIGINT, the page host sends SIGTERM to the process group of the workbench, waits at most 15 s, then SIGKILL, closes the browser, removes the session file, and ends with exit code 0.

### D4. The session file and the control endpoint

The session folder is `<project>/.wishem/driver/` (mode 0700). `session.json` (mode 0600) holds the type `SessionFile` of "Interfaces". `isLive` is true when the process of `sessionPid` exists (`process.kill(pid, 0)`).

- `open` with a live session: refusal (spec). With a file of a dead session: `open` first does the cleanup of `close` for it. `open` also removes each driver container of this host with a `wishem.owner` label whose session process has ended.
- The control endpoint is HTTP on `127.0.0.1`, port 0. Each call is `POST /<command>` with the header `authorization: Bearer <token>` and a JSON body. The token is 32 random bytes in hex. A call with a wrong token gets status 403. The answer is JSON `CallResult`. The client sets no socket time limit; the page host applies the limit of each action. The client of `close` has a limit of 30 s; at the limit it does the cleanup of a dead session.
- The page host runs one action at a time. A call that comes while an action runs waits for it.
- `close` with a dead session process: send SIGTERM to the process group of `workbenchPid` when it is live, run `docker rm -f <container>`, remove the session file, and end with exit code 0.

### D5. The actions

The page host runs each action on its one `Page`. Each locator wait has a limit of 5 s, except where this section says a different limit.

- `wish`: the text box is `getByRole('textbox', { name: 'Wish', exact: true })` in the dock. When it is disabled, print the text of the element of `aria-describedby` of the box, else `the wish box is not enabled`, and give exit code 1. Fill the text, press Enter. Before Enter, count the direct children of the log `Conversation` and the `[data-shown-error]` elements of the dock that are visible. Then wait at most 10 s for one of: the button `Stop` in the dock, or more direct children of `Conversation` than before (the wish started: `wish: sent`), or a `[data-shown-error]` element that was not there before (print its text, exit code 1). When none comes in 10 s, print `wish: the page did not start the wish` and give exit code 1. Record the text and the time of the wish for the wish log.
- `wait-reply`: poll every 1 s. Busy means the dock has the button `Stop` or the text `Wishem is working`. When it is not busy for 4 polls in a row, read the reply. The reply is the `innerText` of the last direct child of the log `Conversation`, or the text `No wishes yet.` when the log has no turn. Print the reply, then `wait-reply: <n> s`, where n is the seconds from the start of the call. At the limit, print the reply as it is and `wait-reply: limit <s> s`, exit code 2. Add one line to `wishes.jsonl` (`WishLogLine`).
- `click`: for each role of `button`, `checkbox`, `radio`, `tab`, `link`, `menuitem`, `switch`, collect `getByRole(role, { name: label, exact: true })` in the scope, and keep the visible ones. The scope is the page, or with `--in`, the one element `[aria-label="<name>"]`. With 0 matches: `click: no control has the name "<label>"`. With 2 or more: the spec message. A control with `aria-disabled="true"` or `disabled`: `click: the control "<label>" is not enabled`. Else click, then wait until the page has no `[aria-busy="true"]` (limit 5 s; a timeout is not an error). Print `click: <label>`.
- `key`: click `section[aria-label="Stage"]` at its centre to give it the focus, then `keyboard.press(key)`, or `keyboard.down`, wait `hold` ms, `keyboard.up`. No stage: `key: the page has no stage`. Print `key: <key>`.
- `shot`: the client makes the path absolute from its working folder. `page.screenshot({ path, fullPage: true })`. Print `shot: <path>`.
- `state`: `formatState(await readState(page))` of `page-state.ts`. The text of each line is the same as `page-driver.mjs` gives. Print it.
- `close`: D3.

### D6. The browser container name

`BrowserServerOptions` gets `container?: string`. When it is set, `runBrowserServer` uses it as the container name; else the name is as before. The driver sets `wishem-playwright-driver-<first 12 hex of sha1(realpath of project)>`. So two projects have two containers, and a session never removes the container of a test run of a package. The driver also sets `idleLimitSeconds` 600 and the label `wishem.owner=<host>:<session pid>`.

### D7. Ports

`freePort()` listens on `127.0.0.1` port 0, reads the port, and closes. It tries again (at most 20 times) when the port is in 4771 to 4773, in the port table of `nodejs/wishem/docs/flow/ports.md`, or in 20000 to 29999 (the range of `runPorts`). `--port` and `--hub-port` skip the choice.

### D8. The tests

- Unit tests (vitest, `src/*.test.ts`): `parseCommand` (each command, each option, each usage error), the session file (write, read, `isLive` with a dead PID, `findProject` order), `freePort` (with a stub that gives a forbidden port first), `formatState` on plain state objects (the readers of `page.evaluate` give plain objects), and the text of the reply and of the wish log line from plain inputs.
- The UI test (`tests/driver.ui.test.ts`, `node --test`, Docker): the acceptance test of the issue. It makes a fresh copy of the trial game (`freshCopy` of `@thrashplay/wishem-trial-game`), writes a `claude` file in a temporary bin folder that runs `fake-claude.mjs` with the fixture `success`, and runs the built bin with that folder first on `PATH`: `open`, `wish "Describe the product in one sentence"`, `wait-reply --timeout 60`, `click Run`, `state` (a line that starts with `run: Running`), `shot`, `close`. It checks the output of each step, that the PNG file starts with the PNG signature, that `wishes.jsonl` has one line, and that after `close` no container with the name of D6 and no process of the session stays. It also checks the refusal of a second `open`.
- More tests of Task 2.4: (a) `open <copy> --wishem <fake launcher>`, where the fake launcher (a Node.js script in the temporary bin folder) writes its arguments to a file and then runs the launcher of the checkout with them: the file holds `workbench <copy> --port <n> --hub-port <n>`; (b) the start limit: a fake launcher that writes a marker file and then waits for a signal (the hold point); the test waits for the marker, `open --wishem <it> --start-limit 5` ends with exit code 1, and no process of the session and no container stays; (c) the workbench ends: after `open`, the test sends SIGKILL to the group of `workbenchPid` of session.json; `state` prints `state: the session failed: <reason>` with exit code 1; `close` ends with exit code 0; (d) `state` after `close` prints `state: no open session for <copy>`, exit code 1.
- More tests of Task 3.3, with the fake script `{ "fixture": "success", "hold": true }`: `wish` gives `wish: sent`; a second `wish` gives exit code 1 and the text of the page; `wait-reply --timeout 5` prints `wait-reply: limit 5 s` with exit code 2 and adds a line with `timedOut: true` to wishes.jsonl. A second test opens two fresh copies at the same time and checks two ports, two containers, and `state` of each.

### D9. The container diagram

The spec of main (architecture/diagrams) requires that the container diagram shows each runtime unit, each store, and each runtime relationship. Add the container `Designer driver` (Container: Node.js; package `designer-driver`): the session process (`runBrowserServer`) and its page host. Add the container `Driver browser` (Container: Chromium, Docker; package `browser-server`), which holds the page of the workbench. Add the store `Driver session files` (Container: JSON and JSONL files; `<project>/.wishem/driver/`: `session.json`, `session.log`, `wishes.jsonl`). Relationships: Designer agent -> Designer driver "Runs wishem-driver commands [CLI, HTTP on 127.0.0.1, bearer token]"; Designer driver -> Workbench process "Starts with wishem workbench [child process group]"; Designer driver -> Driver browser "Drives the page [Playwright WebSocket]"; the page in Driver browser -> Workbench process "Loads the page and the link [HTTP, WebSocket, exposeNetwork]"; Designer driver -> Driver session files "Writes [file system]". Run `render.mjs` and `render.mjs --check`.

## Interfaces

Owned by `@thrashplay/wishem-designer-driver` (`src/`). The package has no public code API: `src/index.ts` exports only these types.

```ts
export type Command = 'open' | 'wish' | 'wait-reply' | 'click' | 'key' | 'shot' | 'state' | 'close'

export interface SessionFile {
  version: 1
  state: 'starting' | 'open' | 'failed'
  project: string // absolute
  url?: string // the page of the workbench
  endpoint?: string // http://127.0.0.1:<port>
  token: string
  sessionPid: number
  pageHostPid?: number
  workbenchPid?: number // the leader of its process group
  container: string
  reason?: string // when state is 'failed'
  startedAt: string // ISO time
}

export interface CallResult {
  exitCode: 0 | 1 | 2
  out: string // the standard output of the command
  err?: string // the error line
}

export interface WishLogLine {
  at: string // ISO time of the reply
  text: string // the wish; '' when no wish was sent in this session
  seconds: number
  timedOut: boolean
  reply: string
}
```

Owned by `@thrashplay/wishem-browser-server`:

```ts
export interface BrowserServerOptions {
  packageDir: string
  /** The name of the browser container. Default: from the host name and `packageDir`. */
  container?: string
  /** Seconds with no client connection after which the container stops and removes itself. Default: no limit. */
  idleLimitSeconds?: number
  /** The labels of the container. */
  labels?: Record<string, string>
  prepare?: (context: Pick<BrowserServerContext, 'fail'>) => void
  afterStart?: (context: BrowserServerContext) => Promise<void>
}
```

## Data Model

New types: `SessionFile`, `CallResult`, `WishLogLine`. Modified type: `BrowserServerOptions`.

```mermaid
classDiagram
  class SessionFile {
    state
    project
    endpoint
    token
    sessionPid
    workbenchPid
    container
  }
  class WishLogLine {
    text
    seconds
    timedOut
    reply
  }
  SessionFile "1" --> "*" WishLogLine : wishes.jsonl of the same folder
```

```mermaid
stateDiagram-v2
  [*] --> starting: open
  starting --> open: page shows the wish dock
  starting --> failed: workbench ends, browser fails, start limit
  open --> failed: workbench ends, browser disconnects
  open --> [*]: close
  failed --> [*]: close
```

## Sequence

```mermaid
sequenceDiagram
  participant A as Agent (wishem-driver)
  participant S as Session process (runBrowserServer)
  participant H as Page host
  participant W as Workbench
  participant B as Browser container
  A->>S: open: spawn detached
  S->>B: docker run (container of D6)
  S->>H: start page host with WISHEM_BROWSER_WS_ENDPOINT
  H->>W: wishem workbench <project> --port --hub-port
  W-->>H: wishem: workbench at <url>
  H->>B: connect, new page, goto url
  H-->>A: session.json state open (polled)
  A->>H: POST /wish (token)
  H->>B: fill Wish, Enter, wait for Stop
  H-->>A: wish: sent
  A->>H: POST /wait-reply
  H-->>A: reply, wait-reply: n s
  alt workbench ends
    W-->>H: exit
    H-->>A: next call: the session failed
  end
  A->>H: POST /close
  H->>W: SIGTERM to the group
  H-->>S: exit 0
  S->>B: docker rm -f
```

## Examples

```
$ pnpm --silent --filter @thrashplay/wishem-trial-game fresh-copy /tmp/trial-1
$ export WISHEM_DRIVER_PROJECT=/tmp/trial-1
$ wishem-driver open /tmp/trial-1
open: http://127.0.0.1:41827/
$ wishem-driver wish "Describe the product in one sentence"
wish: sent
$ wishem-driver wait-reply --timeout 600
A one-screen fixed shooter: the player ship moves along the bottom and fires up at a formation of 21 enemies.
wait-reply: 38 s
$ wishem-driver click Run
click: Run
$ wishem-driver key Space
key: Space
$ wishem-driver state
entities: Game 1a2b; Player 3c4d; ...
run: Running tick 57 2.9 s [stop pause]
stage: Game; SCORE 0 WAVE 1
$ wishem-driver shot run.png
shot: /home/agent/run.png
$ wishem-driver click Save
click: 3 controls have the name "Save"; use --in
$ echo $?
1
$ wishem-driver close
close: done
$ wishem-driver state
state: no open session for /tmp/trial-1
```

The lines of `state` depend on the page; the format is the format of `page-driver.mjs`.

## Failure Modes

| Failure                                     | Behavior                                                                                   | Recovery                                 |
| ------------------------------------------- | ------------------------------------------------------------------------------------------ | ---------------------------------------- |
| Docker is not available                     | `runBrowserServer` ends with code 1; `open` sees a dead session process and prints the log | Start Docker, run `open` again           |
| The workbench ends before `workbench at`    | `state: failed`, page host ends; `open` prints the last 20 log lines, exit 1               | Correct the project, run `open` again    |
| Start limit passes                          | `open` sends SIGTERM to the session process, runs the cleanup of `close`, exit 1           | Run `open` with a larger `--start-limit` |
| The workbench or the browser ends later     | Each call except `close` gets `the session failed: <reason>`, exit 1                       | `close`, then `open`                     |
| The session process was killed (no `close`) | The session file stays; commands see a dead PID and print `no open session`                | `close` or `open` cleans the leftovers   |
| Two calls at the same time                  | The page host runs them one after the other                                                | None needed                              |
| A wish that never ends                      | `wait-reply` ends at its limit with exit code 2; the wish keeps running                    | `wait-reply` again, or `click Stop`      |
| A call with a wrong token                   | Status 403, exit 1                                                                         | None: only the owner of the file has it  |

`open` is not idempotent: a second `open` of a live session is refused. `close` is idempotent. `wish` is not idempotent: each call sends one wish.

## Package Impact

| Package                              | Published | Bump  | Why                                                             |
| ------------------------------------ | --------- | ----- | --------------------------------------------------------------- |
| `@thrashplay/wishem-designer-driver` | private   | minor | New package with the command `wishem-driver`                    |
| `@thrashplay/wishem-browser-server`  | private   | minor | New optional fields `container`, `idleLimitSeconds`, `labels`   |
| `@thrashplay/wishem-docs-check`      | private   | patch | The new package is in the tools that the launcher does not hold |

Changesets (`~/.claude/rules/changesets.md`): `2058-01` designer-driver (Task 1), `2058-02` docs-check (Task 1), `2058-03` browser-server (Task 2), `2058-04` designer-driver page commands (Task 3).

## The test guide

The expected results are the results after the change. Run from the root of the worktree, in one shell, with Docker:

```
T=$(mktemp -d); D="node $PWD/nodejs/wishem/designer-driver/bin/wishem-driver.js"; export WISHEM_DRIVER_PROJECT=$T/copy
```

1. `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run build --filter @thrashplay/wishem-designer-driver...` → exit 0.
2. `pnpm --silent --filter @thrashplay/wishem-trial-game fresh-copy $T/copy` → exit 0.
3. `$D open $T/copy` → `open: http://127.0.0.1:<port>/`, exit 0. `$D open $T/copy` again → the refusal of the spec, exit 1.
4. `$D wish "Describe the product in one sentence"` → `wish: sent`. `$D wait-reply` → one sentence about the game, then `wait-reply: <n> s`, exit 0. `$T/copy/.wishem/driver/wishes.jsonl` has one line.
5. `$D click Run` → `click: Run`. `$D key ArrowLeft --hold 500` → `key: ArrowLeft`. `$D state` → a line that starts with `run: Running` and a line `stage: ...`.
6. `$D shot $T/run.png` → `shot: $T/run.png`. Open the image → the workbench with the trial game on the stage.
7. `$D close` → `close: done`. `docker ps --filter name=wishem-playwright-driver` → no container of this run. `$D state` → `state: no open session for $T/copy`, exit 1.

Step 4 uses the real agent and a logged-in Claude command, so it is not in CI. Task 4 records its result here.

Run of Task 4 (2026-12-11, wish sent at 22:15:15 UTC, real Claude command, claude 2.1.346, logged in with claude.ai): steps 1 to 7 passed with the expected output. The reply of step 4 took 13 s: "The game is a Space Invaders-style shooter. You move a ship along the bottom of the screen and fire one shot at a time upward. The shots hit enemies and break apart shield blocks." followed by two paragraphs of notes. `wishes.jsonl` had one line per reply. One fault: the first `wait-reply` ended with `wait-reply: wait-reply: the session did not answer in the limit of 30 s` after about 5 s, because the agent was still at work. A second `wait-reply` printed the reply. The cause is `callSession` in `src/client.ts`: the default agent of Node.js 26 sets a socket idle limit of 5000 ms, and the `timeout` event of the request raises the error for each command, not only for `close`. The automated form of steps 2 to 7 is `tests/driver.ui.test.ts` with the fake agent. Expected time: about 60 s (the browser container and the workbench start), test timeout 300 s. Each wait for a child process has a limit of 80 % of the test timeout, and the test runs `close` and kills the process group of each child at the end. The `after` hook of each test runs even when a step fails: it runs `close` with a limit of 30 s, then reads session.json when it is there and sends SIGKILL to `sessionPid`, `pageHostPid`, and the group of `workbenchPid` when they are live, and runs `docker rm -f wishem-playwright-driver-<12 hex>` for the copy.

## Other work and open bugs

- No open `Bug` issue touches these files.
- #2057 changes the trial game (3x scale). The UI test reads only `freshCopy` and the button `Run`, so it does not depend on the scale.
- #2059 pins a trial to one commit and a built workbench. It can start that workbench with `--wishem`.

## Risks / Trade-offs

- [`wishem workbench` of the checkout needs the `dist/` of the launcher and its packages] → `test:ui` depends on `^build` and on the `build` of the package (`turbo.json` of the package), and `@thrashplay/wishem` is a development dependency. The guide says to build first.
- [The install step of `wishem workbench` needs the network] → the trial game has no product package, so the install is local. If it fails in CI, Task 2 stops with a question to the lead agent.
- [The wish dock changes its labels] → the readers use the labels of the wish-box spec (`Wishes`, `Conversation`, `Wish`, `Stop`); a change of that spec breaks the UI test of the driver.
- [`state` and `page-driver.mjs` have two copies of the readers] → reported as a finding; `page-driver.mjs` is a milestone document and stays as it is.
- [A detached session outlives the agent] → `open` refuses a second session of one project; `close` cleans a dead session.

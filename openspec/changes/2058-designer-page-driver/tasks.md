# Tasks

Task 2 needs Task 1. Task 3 needs Task 2. Task 4 needs Task 3.

Heavy commands run through `node nodejs/wishem/docs/flow-scripts/heavy.mjs`. The changesets follow `~/.claude/rules/changesets.md`. `PKG` is `nodejs/wishem/designer-driver`. A test with real processes keeps the margin rule (each limit at least 3 times the expected time, each wait below the test timeout, no process or container left behind). The expected time and the timeout of the UI test are in the last paragraph of "The test guide". Run `test:ui` of the package only for its one spec file in work: `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-designer-driver test:ui`. This package runs `node --test`, so the full `test:ui` is also the narrow run; the brief of the task gives the UI test run.

## Task 1: The package, the command line, and the session file

Read: "Context", D1, D2, D4, D7, "Interfaces", "Package Impact"; spec wishem/asset-trial/designer-driver "The commands find the session of the project", "Open uses free ports", "One session for each project".

Files: `$PKG/package.json`, `$PKG/bin/wishem-driver.js`, `$PKG/src/index.ts`, `$PKG/src/cli.ts`, `$PKG/src/args.ts`, `$PKG/src/args.test.ts`, `$PKG/src/session-file.ts`, `$PKG/src/session-file.test.ts`, `$PKG/src/ports.ts`, `$PKG/src/ports.test.ts`, `$PKG/README.md`, `.repo-kit.yml`, `README.md`, `nodejs/wishem/CLAUDE.md`, `nodejs/wishem/docs-check/package.json`, `nodejs/wishem/docs-check/src/wishem-dependencies.test.ts`, `nodejs/wishem/docs/architecture/render.mjs`, `nodejs/wishem/docs/architecture/README.md`, `nodejs/wishem/docs/architecture/packages-*.svg`, `pnpm-lock.yaml`, `.changeset/2058-01-designer-driver-package.md`, `.changeset/2058-02-docs-check-designer-driver.md`
Interfaces: produces `Command`, `SessionFile`, `CallResult`, `WishLogLine`, `parseCommand`, `findProject`, `sessionFolder`, `readSession`, `writeSession`, `isLive`, `freePort`. `cli.ts` runs `parseCommand` and prints the usage; the commands of Tasks 2 and 3 are stubs that print `<command>: not implemented` with exit code 1.

- [ ] 1.1 Make the package as D1 says (`package.json` with the bin, the dependencies, and `test:ui`; `bin/`; `src/index.ts`), then `pnpm install && pnpm sync`. Verify `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-designer-driver build` passes.
- [ ] 1.2 Write failing tests: `parseCommand` for each command and option of D2, the defaults (`--width` 1500, `--start-limit` 180, `--timeout` 900), and each usage error (no command, an unknown command, `wish` with no text, a `--timeout` that is not a positive number); `findProject` order (`--project`, then `WISHEM_DRIVER_PROJECT`, then the working folder); `writeSession` modes 0700 and 0600 and `readSession` of a missing file; `isLive` false for a PID that ended; `freePort` skips 4771 to 4773, a port of the port table, and 20000 to 29999 (with a stub listener). Verify they fail.
- [ ] 1.3 Implement `args.ts`, `session-file.ts`, `ports.ts`, and `cli.ts` (usage, exit codes of D2). Verify the tests of 1.2 pass.
- [ ] 1.4 Register the package: add `designer-driver` to the layer "Checks and releases" of `render.mjs`, to the package table and to the line of the packages that `@thrashplay/wishem` does not depend on in `docs/architecture/README.md`, and to `TOOLS` and the test names of `docs-check` (with a development dependency). Run `node nodejs/wishem/docs/architecture/render.mjs`, look at both SVG files, and verify `node nodejs/wishem/docs/architecture/render.mjs --check` passes. Run `pnpm update-readme`. In `nodejs/wishem/CLAUDE.md`, add a `designer-driver` item ("It is private.") and add it to the list of packages that `workbench-archive` does not depend on. Add the Wishem entry of the package to `.repo-kit.yml` only when `pnpm sync` needs one.
- [ ] 1.5 Write the README start (what the driver is, the commands of D2, the exit codes). Add changesets `2058-01` (designer-driver, minor) and `2058-02` (docs-check, patch). Verify `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run build typecheck lint test --filter @thrashplay/wishem-designer-driver --filter @thrashplay/wishem-docs-check` passes.

## Task 2: Open and close

Read: "Context", D3, D4, D6, D7, "Sequence", "Failure Modes", "The test guide"; spec wishem/asset-trial/designer-driver "Open starts a session of one project", "Open selects the workbench", "Open uses free ports", "One session for each project", "Close stops the session", "A session that fails tells the agent".

Files: `nodejs/wishem/browser-server/src/browser-server.ts`, `nodejs/wishem/browser-server/src/browser-server.test.ts`, `$PKG/src/session.ts`, `$PKG/src/page-host.ts`, `$PKG/src/client.ts`, `$PKG/src/client.test.ts`, `$PKG/src/cli.ts`, `$PKG/tests/driver.ui.test.ts`, `$PKG/tests/support.ts`, `$PKG/README.md`, `.changeset/2058-03-browser-server-container.md`
Interfaces: consumes the exports of Task 1; produces `callSession(session: SessionFile, command: Command, body: object): Promise<CallResult>`, the control endpoint `POST /<command>`, the page host with one `Page` and an action table that Task 3 fills, and `tests/support.ts` (fresh copy, the fake `claude` bin folder, a run of the built bin with a limit, the cleanup).

- [ ] 2.1 Write a failing test in `browser-server.test.ts` for the option `container` of D6 (the name that `docker run` and `docker rm -f` get), then implement it. Verify the tests of `browser-server` pass.
- [ ] 2.2 Write failing unit tests of `client.ts` and the endpoint: a call with a wrong token gets 403; two calls at the same time run one after the other; a call to a failed session gets `the session failed: <reason>`. Use a page host started with a stub page. Verify they fail, then implement `client.ts` and the endpoint, and verify they pass.
- [ ] 2.3 Implement `session.ts` and `page-host.ts` (D3), and `open` and `close` in `cli.ts`, with each exit path of "Failure Modes".
- [ ] 2.4 Write `tests/driver.ui.test.ts` with the steps `open`, the second `open` (refusal), `close`, and the checks of the cleanup (no container with the name of D6, no live PID of the session file, no session file). Add a test: `open` of an empty folder ends with exit code 1 and leaves no process and no container. Verify both tests fail with the Task 1 stubs, then pass. Run the UI test 3 times and give the 3 result lines and the times.
- [ ] 2.5 Add the README sections "Open a project" and "Close", and changeset `2058-03` (browser-server, minor). Verify `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run typecheck lint test --filter @thrashplay/wishem-designer-driver --filter @thrashplay/wishem-browser-server` passes.

## Task 3: The page commands

Read: "Context", D5, D8, "Interfaces", "Examples", "The test guide"; spec wishem/asset-trial/designer-driver "Wish sends a wish", "Wait-reply prints the reply of the agent", "Each wish goes to the wish log", "Click presses one control by its name", "Key presses a key on the stage", "Shot saves a screenshot", "State prints the state of the panel and the stage".

Files: `$PKG/src/page-actions.ts`, `$PKG/src/page-actions.test.ts`, `$PKG/src/page-state.ts`, `$PKG/src/page-state.test.ts`, `$PKG/src/page-host.ts`, `$PKG/src/cli.ts`, `$PKG/tests/driver.ui.test.ts`, `$PKG/README.md`, `.changeset/2058-04-designer-driver-page-commands.md`
Interfaces: consumes the action table of the page host and `tests/support.ts` of Task 2; produces the actions `wish`, `wait-reply`, `click`, `key`, `shot`, `state`.

- [ ] 3.1 Write failing unit tests: `formatState` gives the lines of `page-driver.mjs` for a panel with rows, a row in `saving`, a row with `no value`, alerts, the inspector, a run area, and `panel: none`; the wish log line of `wait-reply` (`WishLogLine`) for a reply and for a limit; the messages of `click` for 0 matches, 2 matches, and a control that is not enabled. Verify they fail.
- [ ] 3.2 Port `readPanel`, `readRun`, `readState`, and `formatState` from `nodejs/wishem/docs/milestones/a4-workbench/page-driver.mjs` to `page-state.ts` with no change of the output text, and implement the actions of D5 in `page-actions.ts` and the client side in `cli.ts` (the absolute path of `shot`, the exit codes). Verify the tests of 3.1 pass.
- [ ] 3.3 Extend the UI test to the acceptance test of D8: a fresh copy, the fake agent with the fixture `success`, `wish`, `wait-reply --timeout 60` (the reply holds "The script Count adds 10 to the count at each tick."), `click Run`, `key ArrowLeft --hold 300`, `state` (a line that starts with `run: Running`; the test runs `state` again until that line shows, at most 20 s), `shot` (a PNG file), one line in `wishes.jsonl`, and `close`. Verify it fails before 3.2 and passes after. Run it 3 times and give the 3 result lines and the times.
- [ ] 3.4 Add the README sections of each page command (options, output, exit codes, the wish log), and changeset `2058-04` (designer-driver, minor). Verify `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run typecheck lint test --filter @thrashplay/wishem-designer-driver` passes.

## Task 4: The tool guide and the run with the real agent

Read: D2, "Examples", "The test guide", "Other work and open bugs"; spec wishem/asset-trial/designer-driver "The tool guide", "Wait-reply prints the reply of the agent".

Files: `$PKG/README.md`, `openspec/changes/2058-designer-page-driver/design.md` (step 4 of "The test guide")
Interfaces: consumes the command of Tasks 2 and 3.

- [ ] 4.1 Run steps 1 to 7 of "The test guide" with the real agent (a logged-in Claude command). Record in step 4 the date, the time of the wish, and the reply. When the Claude command is not logged in, stop with a question to the lead agent.
- [ ] 4.2 Complete the README as the tool guide: how an agent uses the driver (one command for each action, `WISHEM_DRIVER_PROJECT`, quote the wish), the session files, the start with an installed workbench (`--wishem`) and with the checkout (build first), the model of the in-app agent (`ANTHROPIC_MODEL` in the environment of `open`), and one example session from the output of 4.1. Verify that each command of the example, run from the root, gives the output that the README shows, except for times, ports, and the reply text.
- [ ] 4.3 Run `npx prettier --write` on the changed files and verify `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run lint --filter @thrashplay/wishem-designer-driver` passes.

# Design

## Context

See proposal.md "Why". The data below comes from the receipts of `check-change.mjs` (about 7 days, `/workspace/.agent/wishem/receipts/`) and from `heavy-log.csv` (48 hours), read on 2026-12-10.

- `check-change.mjs run --ui` runs each `test:ui` as parts through `heavy.mjs`. A part has at most 140 s in a slot. The table `UI_SPLITS` splits `workbench-app` into 20 parts: 12 shards of the project `style-guide` (`--fully-parallel`, `WISHEM_E2E_SERVERS=none`) and 8 shards of the other spec files.
- Each receipt part has `package`, `id` (for example `ui:g3of20`), `kind` (`ui`), `start`, `durationMs`, and `log` (the absolute path of the log of the part). The log has the output of turbo: each line starts with `<package>:test:ui: `, and can have ANSI color codes.
- Sum of the median wall times of the parts: style-guide shards 316 s, other shards of `workbench-app` 439 s, `three-renderers` 58 s, `product-build` 52 s, `@thrashplay/wishem` (`workbench-archive`) 38 s, `renderer-godot` 28 s, `pixi-page` 23 s, `bench` 11 s.
- The style guide has about 399 tests and 185 s of test time. 36 of them are screenshot tests (27 s). Each shard runs `scripts/browser-server.ts`, which makes a new `vite build --mode style-guide` and starts a new browser container: about 9 s of overhead for each shard. The 8 other shards also make this build, because `browser-server.ts` always makes it. The shards are not balanced: shards 1 and 2 have about 29 s of tests, shards 10 to 12 about 9 s.
- The change #1954 (screenshot tests in CI only) makes a local run skip the screenshot tests. Its plan is in the worktree `1954-plan`. It changes `playwright.config.ts` of `workbench-app` and `docs/flow/scripts.md`. It does not change `browser-server.ts` or `UI_SPLITS`.
- The leaf tests (tests with no subtests) with a median of 10 s or more, on `main` at the time of the plan:

| Test                                                                                     | File                                                               | Median |
| ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------ | ------ |
| the Godot build of the installed workbench                                               | `workbench-archive/tests/godot.ui.test.ts`                         | 24.6 s |
| the three renderers draw the state of the hub                                            | `three-renderers/tests/three-renderers.guide.ui.test.ts`           | 19.2 s |
| the parts wait for the construct, survive its stop, and end on SIGINT                    | `three-renderers/tests/three-renderers.lifecycle.guide.ui.test.ts` | 17.0 s |
| the archive, the install, the launcher, and the removal                                  | `workbench-archive/tests/install.guide.test.ts`                    | 15.9 s |
| steps 2 to 7: the stage draws a smooth value between two ticks                           | `workbench-app/tests/tasks.motion.guide.spec.ts`                   | 15.7 s |
| wishem new and wishem workbench give the scripts to the workbench of an installed layout | `workbench-archive/tests/scripts.guide.test.ts`                    | 14.6 s |
| the page connects the link again when the first handshake stalls                         | `workbench-app/tests/link-retry.spec.ts`                           | 11.4 s |
| npm installs the archive from the path of the release URL                                | `workbench-archive/tests/release-assets.guide.test.ts`             | 10.2 s |

- The suites of `workbench-archive` with 15 s to 33 s (for example "the packages of a project, with the installed workbench") already have one subtest for each step. Their time is the sum of short steps and an install. They are not leaf tests.

## Goals / Non-Goals

**Goals:**

- A script measures the slowest specs, tests, and parts from the receipts.
- One style-guide build for each tree of a clean worktree, and fewer style-guide shards.
- Each leaf test of the table in "Context" is faster or is split into subtests.
- A comment on #1955 gives the time of a full local UI run before and after the change.

**Non-Goals:**

- No change of product code, of `.github/`, or of the screenshot tests (that is #1954).
- No removal of an assertion, and no shorter hold point (a wait that proves that nothing changes).
- No change of the 8 other shards of `workbench-app`.

## Decisions

### D1: The script `ui-times.mjs`

`nodejs/wishem/docs/flow-scripts/ui-times.mjs` reads each receipt `*.json` of `<state>/receipts/` (`STATE_DIR` of `state-dir.mjs`). It uses each part with `kind: "ui"`. It reads the log of the part when the file exists, and skips the part with no error when the file does not exist.

- **Options.** `--since <ISO time>` keeps the parts whose `start` is at that time or later. `--receipt <key prefix>` keeps only the receipts whose file name starts with the prefix. `--top <n>` gives the number of rows of the lists of specs and tests (default 15). `--receipts <dir>` sets the folder (for tests). An unknown option, or an option with no value, gives the usage line and exit code 2.
- **The test lines.** The script removes the ANSI codes and the prefix `<package>:test:ui: `. A Playwright line is `✓ <n> [<project>] › <file>:<line>:<col> › <title> (<time>)`, with `ms`, `s`, or `m`. A failed line (`✘`) also counts. A `node --test` line is `✔ <title> (<time>ms)` or `✖ ...`, with an indent. For `node --test`, the spec is `node`, and a test is a leaf when the line before it (of the same log) has no larger indent.
- **The parts.** The key of a part is the package and the part ID with the number of the shard removed (`ui:g3of20` gives `ui:style-guide` for shards 1 to 12 of `workbench-app`, from the command: the command has `--project=style-guide`; each other shard gives `ui:other`). For each key: the number of runs, the median of `durationMs`, the median of the test time of one log (the sum of the leaf tests), and the median overhead (`durationMs` minus the test time).
- **Output.** Three blocks, each sorted by the median, largest first: `parts`, `specs` (the median of the sum of the tests of the spec file in one log), and `tests` (the leaf tests only). One line for each row, with the times in seconds and one decimal. The last line is `ui-times: <n> receipts, <m> parts, <k> logs`. With no part, the script prints only the last line, and exits 0.

### D2: One style-guide build for each tree

`scripts/browser-server.ts` of `workbench-app` calls `prepareStyleGuide(io)` from a new file `src/test/style-guide-build.ts`, in place of the build in `prepare`.

- **The key.** `git status --porcelain` with no output in the package folder means a clean worktree. Then the key is `git rev-parse HEAD^{tree}`. When the worktree has changes, or a git command fails, there is no key.
- **The reuse.** When there is a key and `dist-style-guide/.wishem-build-key` holds the same key, the function makes no build, and logs `browser-server: reused the style-guide build <first 12 characters of the key>`.
- **The build.** In each other case, the function removes the key file, runs `pnpm exec vite build --mode style-guide`, and writes the key file only after a build with exit code 0 and only when there is a key. A failed build gives `failed`, and `browser-server.ts` calls `fail('the test build failed.')` as now.
- The folder `dist-style-guide` is in the root `.gitignore`, so the key file does not make the worktree dirty. The key file is copied into the container with the build. It is not a page, and no test reads it.
- One worktree runs one UI part at a time (the gate of `check-change.mjs` runs the parts one after the other), so two runs do not write the folder at the same time.

### D3: Fewer style-guide shards

Task 3 starts only after #1954 is on `main`, and after a merge of `main` into the branch of this change. The order is in "Order with #1954".

- The style-guide group of `UI_SPLITS` gets 3 shards in place of 12. The args and the env stay. With #1954 and D2, the expected test time is about 160 s in total, about 53 s for each shard, plus the start of the container.
- The check: in the receipt of the run of Task 3, `ui-times.mjs --receipt <key>` shows each style-guide shard. When a shard is longer than 90 s, the count is 4, and the check runs again. The count goes in the table and in the docs.
- Playwright makes the split (`--shard`). The table holds no list of tests.
- The tests of `check-change.test.mjs` that name the 20 parts (`g1of20` to `g20of20`, `--shard=<n>/12`) change to the new count. Item "Long `test:ui`" of `docs/flow/scripts.md` gives the new count.

### D4: Faster Playwright specs

- **`link-retry.spec.ts`.** The test calls `page.clock.install()` before `page.goto('/')`. The page then has the fake timers of Playwright, and the handshake limit of 10 s of `connectLink` runs on that clock. The test moves the clock in a poll: each poll calls `page.clock.runFor(1000)` and reads `sockets` and the heading `Settings`. The poll ends when `sockets >= 2` and the heading is visible. The real time limit of the poll is `RETRY_MS = 10_000`: 3 times the expected 3 s that Task 4 measures. When the measured time is more than 3.3 s, `RETRY_MS` is 3 times the measured time. Both assertions stay: the heading is visible, and `sockets` is at least 2. The header comment gives the new limit and its reason. When the fake clock stops the page from drawing the panel, the implementer stops and reports to the sublead: no product change is in scope.
- **`tasks.motion.guide.spec.ts`.** `read(page, ms)` gets an optional third argument `until?: Until`, with `type Until = 'moving' | 'smooth' | { see: string; thenMs: number }`. The value goes to `page.evaluate` as data. The frame loop in the page checks it at each frame. The read ends at the first frame where the condition is true, or at `ms` (the limit stays: `ms`, and at most `READ_LIMIT_MS`). So a read is never longer than now. Only these reads get a condition:
  - Step 2 (`running`, `'moving'`): `ticks > 0`, `values.length > ticks`, and one value is not a multiple of 3.
  - Step 5 (`smooth`, `'smooth'`): `ticks > 0` and `values.length > ticks`.
  - Step 6 (`edit`, `{ see: editText, thenMs: READ_MS }`): the read sees `editText`, and then reads for 1 s more. The window after the edit proves that no third value comes.
  - Each other read keeps its full window. They prove that nothing changes (a hold point).
  - Each `expect` stays as it is. The header comment gives the new sum of the waits.

### D5: Split the slow `node --test` tests

Each `node --test` test of the table in "Context" becomes a test with one subtest (`await t.test(...)`) for each step or group of steps of its guide. The step comments of the test give the names, for example `step 8: no change for 1500 ms`. The setup (an install, a start of the construct and of the pages) is a subtest of its own, named `setup: <what>`, so its time shows in `ui-times.mjs`.

- The state of the test (the processes, the folders, the ports) stays in variables of the parent test. The `try`/`finally` cleanup stays in the parent test, around all subtests.
- The order of the steps and each assertion stay. A hold point (`sleep(1500)`) stays.
- After a split, a subtest of 10 s or more is one operation: one install, one start of a container, or one external command. The report names each such subtest with its time.
- `release-assets.guide.test.ts`: "npm installs the archive from the path of the release URL" is already a subtest. It gets subtests for the install and for the checks after it.
- `three-renderers` keeps `--test-concurrency=1`.

### D6: The numbers of a full local UI run

The full local UI run is `check-change.mjs run --ui --packages <the 7 packages with test:ui>`: `@thrashplay/wishem-workbench-app`, `@thrashplay/wishem-three-renderers`, `@thrashplay/wishem-product-build`, `@thrashplay/wishem`, `@thrashplay/wishem-renderer-godot`, `@thrashplay/wishem-pixi-page`, `@thrashplay/wishem-bench`.

- Before: the run on the merge base of the branch with `main` (a detached checkout in the worktree of the change). After: the same run on the head of the branch. The two runs go one after the other, so the load of the machine is similar.
- The numbers: for each run, the sum of `durationMs` of the UI parts (the slot time) and the wall time from the first `start` to the end of the last part. Also the `parts` block of `ui-times.mjs --receipt <key>` for each run, and the top 10 tests of the after run.
- The comment on #1955 holds the numbers, the keys of the two receipts, and the slow tests of D5 that stay above 10 s with the operation that each one is. The comment says that #1954 is in the before run and in the after run, so the difference is from this change only.

## Order with #1954

1. Tasks 1, 2, 4, and 5 can start on the branch at once. They do not touch the files of #1954.
2. #1954 merges to `main`.
3. The sublead merges `main` into the branch of this change. Then Task 3 starts.
4. Task 6 runs last, after Task 3.

When #1954 is not on `main` at the time that Task 3 is next, the sublead reports to the lead agent and does Task 3 later. No blocked-by relation is set on the issues: Tasks 1, 2, 4, and 5 do not need #1954.

## Rules of the tests

- `ui-times.test.mjs` (node:test, in `docs/flow-scripts/`) writes fake receipts and logs in a new folder under `.superpowers/` of the worktree, as `heavy-stats.test.mjs` does.
- `src/test/style-guide-build.test.ts` (vitest) gives `prepareStyleGuide` a fake io (git answers, a key file in memory, a build function that counts its calls). It runs no git, no vite, and no Docker.
- Each new test shows a failing run before the code (the implementer report has the failing line). For D4 and D5, the failing run is a run of the changed test with the code under test broken (for `link-retry`: a route that never connects the second socket; for D5: one assertion of a step changed so that it is false), then put back.
- D4 and D5 change UI tests. The full `test:ui` of `three-renderers` and `workbench-archive` runs only through `check-change.mjs run --ui --packages <package>`. That run, and each narrow `test:ui` run, needs the one UI test run of the lead agent (R-005). The sublead asks the lead agent for it before the task.
- The margin rule: each new limit is at least 3 times its measured expected time.

## The test guide

The users of this change are the agents of the flow. Each step that a program can do is a test of Task 1 or Task 2.

1. Run `node nodejs/wishem/docs/flow-scripts/ui-times.mjs --top 5` in a worktree. Expected (after the change): the three blocks `parts`, `specs`, and `tests`, each with at most 5 rows, and the last line `ui-times: ...`. Test: "prints the three blocks with --top".
2. Run `node nodejs/wishem/docs/flow-scripts/ui-times.mjs --top`. Expected: the usage line and exit code 2. Test: "an option with no value is a usage error".
3. In a clean worktree, run a narrow style-guide run two times (`heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app test:ui -- --project=style-guide --grep tokens`). Expected (after the change): the second run prints `browser-server: reused the style-guide build <key>` and runs no vite build. Test: "a second call with the same key makes no build".
4. Change a file and run it again. Expected: a new build, and no `reused` line. Test: "a dirty worktree always builds and writes no key".

## Examples

```text
$ node nodejs/wishem/docs/flow-scripts/ui-times.mjs --top 3
parts
  @thrashplay/wishem-workbench-app ui:other        runs 52  median 54.9 s  tests 42.1 s  overhead 12.8 s
  @thrashplay/wishem-workbench-app ui:style-guide  runs 60  median 26.3 s  tests 15.4 s  overhead 10.9 s
  @thrashplay/wishem-three-renderers ui            runs 57  median 58.0 s  tests 49.6 s  overhead 8.4 s
specs
  @thrashplay/wishem-workbench-app tests/style-guide.spec.ts   185.3 s
  @thrashplay/wishem-workbench-app tests/run.guide.spec.ts      35.0 s
  @thrashplay/wishem-product-build tests/start.page.ui.test.ts  21.0 s
tests
  @thrashplay/wishem node :: the Godot build of the installed workbench  24.6 s
  @thrashplay/wishem-three-renderers node :: the three renderers draw the state of the hub  19.2 s
  @thrashplay/wishem-three-renderers node :: the parts wait for the construct, survive its stop, and end on SIGINT  17.0 s
ui-times: 144 receipts, 1301 parts, 1288 logs

$ node nodejs/wishem/docs/flow-scripts/ui-times.mjs --since
usage: node ui-times.mjs [--since <ISO time>] [--receipt <key prefix>] [--top <n>] [--receipts <dir>]
```

## Interfaces

`nodejs/wishem/workbench-app/src/test/style-guide-build.ts` (used only by `scripts/browser-server.ts`):

```ts
export interface StyleGuideBuildIo {
  /** Runs git in the package folder. Returns the output, or `undefined` on a failure. */
  git(args: string[]): string | undefined
  /** Reads `dist-style-guide/.wishem-build-key`, or `undefined` when it does not exist. */
  readKey(): string | undefined
  writeKey(key: string): void
  removeKey(): void
  /** Runs the vite build. Returns true on exit code 0. */
  build(): boolean
  log(line: string): void
}

export type StyleGuideBuild = 'reused' | 'built' | 'failed'

export const styleGuideKey: (io: Pick<StyleGuideBuildIo, 'git'>) => string | undefined
export const prepareStyleGuide: (io: StyleGuideBuildIo) => StyleGuideBuild
```

## Failure Modes

| Failure                                                         | Behavior                                                                | Recovery                    |
| --------------------------------------------------------------- | ----------------------------------------------------------------------- | --------------------------- |
| The build fails                                                 | No key file. `browser-server.ts` fails with `the test build failed.`    | The next run builds again.  |
| The run stops during a build                                    | The key file was removed before the build, so no stale key stays.       | The next run builds again.  |
| A git command fails                                             | No key: the run builds, and writes no key.                              | None needed.                |
| A file that no commit holds changes the build (an ignored file) | The key does not see it, and a run can reuse an old build.              | Delete `dist-style-guide/`. |
| A receipt names a log that is gone                              | `ui-times.mjs` skips the part, and counts it in `parts`, not in `logs`. | None needed.                |

The reuse is idempotent: the same key gives the same build. The build has the inputs of the tree only; `node_modules` follows `pnpm-lock.yaml`, which is in the tree.

## Package Impact

| Package                              | Published or private | Bump  | Why                                                                              |
| ------------------------------------ | -------------------- | ----- | -------------------------------------------------------------------------------- |
| `@thrashplay/wishem-workbench-app`   | private              | patch | `browser-server.ts` reuses the style-guide build; two specs are faster (D2, D4). |
| `@thrashplay/wishem-three-renderers` | private              | patch | The two slow tests are split into steps (D5).                                    |
| `@thrashplay/wishem`                 | private              | patch | The slow tests of `workbench-archive` are split into steps (D5).                 |

The flow scripts and docs (D1, D3, D6) belong to no package: they get one empty changeset. The changesets follow `~/.claude/rules/changesets.md`: one changeset for each distinct change. D2 and D4 are two changes of `workbench-app`, so they are two changesets. D5 is the same change in two packages, so it is one changeset.

## Bugs that touch the same files

- #1693 (the 320 px scroll check of `asset-list.guide.spec.ts` cannot fail): this change does not touch that spec. No action.
- No other open `Bug` of `app:wishem` touches the files of this change.

## Architecture

No package, process, relationship, or import of a package changes. The architecture document and the READMEs need no change, except the section of the browser server in the README of `workbench-app` (Task 2).

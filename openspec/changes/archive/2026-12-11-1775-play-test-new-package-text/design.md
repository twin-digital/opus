# Design

## Context

See proposal.md, "Why". `readScriptSources` in `nodejs/wishem/scripts/src/read-sources.ts` selects the text of a new package from the side of the scripts folder only (`NEW_PACKAGE_TEXT`, `projectSide`). The product construct process (`nodejs/wishem/construct-manager/src/product-construct-process.ts`) loads the scripts in `onStart` with `loadScriptSet(folder)`, and in `checkScripts` with `loadScripts(folder)`. The start message of a play-test launch holds `playTest: true` (`launchers.ts`, `startMessage`). `onStart` sets the variable `playTest` after the load. `checkProductScripts` (`launchers.ts`) forks the product construct process with the slot read paths, sends `check-scripts`, and kills the child after the answer.

## Goals / Non-Goals

**Goals:**

- A play-test launch gets a text that tells what to do next: start the play-test again.
- The check of the product scripts gets a text that tells what to do next: check the scripts again.
- The text of `play` and the text of the workbench scripts do not change.

**Non-Goals:**

- No change to the read paths of a play-test launch or of the check.
- No change to `launchers.ts`.

## Decisions

### D1: The loader option `productProcess`

`ReadScriptSourcesOptions` gets `productProcess?: 'play' | 'play-test' | 'check'`. When the scripts folder is `<root>/product/scripts`, `newPackageText` gives the text of the value. The option has no effect on the workbench side. Default: `'play'`, so each caller that does not set it keeps its text.

Alternative: an option `restarts: boolean`. Rejected: a process that does not restart still needs its own next step (start the play-test again, or check again).

### D2: The texts

- `'play'`: `The package <name> was installed after the start of play. Play starts again to load <name> when no task runs and no fault is held.` (no change)
- `'play-test'`: `The package <name> was installed after the start of the play-test. Start the play-test again to load <name>.`
- `'check'`: `The package <name> was installed after the start of the check. Check the scripts again to load <name>.`

A play-test and a check are a new process at each call. A new process reads the slot folders again, so a second call loads the package.

### D3: `loadScriptSet` and `loadScripts` pass the option

`loadScriptSet(folder, options?)` and `loadScripts(folder, options?)` take `{ productProcess? }` and pass it to `readScriptSources`.

### D4: The product construct process sets the option

In `onStart`, set `playTest = message.playTest === true` before the load, and call `loadScriptSet(folder, { productProcess: playTest ? 'play-test' : 'play' })`. In `checkScripts`, call `loadScripts(folder, { productProcess: 'check' })`. `inProcessLauncher` does not change: it loads in the test process with no `--permission`, so the text of a new package never occurs there. The watch of `play` (`watch-product-scripts.ts`) and the task process do not change: they belong to `play`, which starts again.

## Interfaces

Package `@thrashplay/wishem-scripts`, entry `./node`:

```ts
export type ProductProcess = 'play' | 'play-test' | 'check'

export interface ReadScriptSourcesOptions {
  token?: number
  onRead?: (file: string, content: string | Uint8Array) => void
  /**
   * The product process that loads, for the text of a new package. Default: `'play'`.
   */
  productProcess?: ProductProcess
}

export const loadScriptSet: (folder: string, options?: { productProcess?: ProductProcess }) => Promise<ScriptSet>
export const loadScripts: (
  folder: string,
  options?: { productProcess?: ProductProcess },
) => Promise<readonly LoadedScript[]>
```

## Examples

The error of a `playTest` call when an install added `noise` during the launch:

```
Count.ts: the code file cannot be loaded: The package noise was installed after the start of the play-test. Start the play-test again to load noise.
```

The `message` of `checkProductScripts` with the same script (`reason: 'scripts'`):

```
Count.ts: the code file cannot be loaded: The package noise was installed after the start of the check. Check the scripts again to load noise.
```

The terminal of `play` with the same script does not change:

```
wishem: construct play: the scripts cannot be loaded again: Count.ts: the code file cannot be loaded: The package noise was installed after the start of play. Play starts again to load noise when no task runs and no fault is held.
```

## The test guide

A person cannot make the race with the CLI: each launch and each check computes the slot read paths at its start, so an install before the call grants the new package. The steps use the fixtures of `script-packages.child.test.ts`, which hold the options of the time before the install. Steps 2 to 4 are the automated tests of Task 2.1. Run each step from the root of the worktree.

1. Build the product construct process: `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-construct-manager build`. Result: exit 0, and `nodejs/wishem/construct-manager/dist/product-construct-process.js` exists.
2. Run the play-test test: `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-construct-manager exec vitest run src/script-packages.child.test.ts -t "in a play-test"`. The test makes a temporary project with the product script `Count.ts` that imports `noise`, computes the options of the launch, adds `noise`, forks the process, and sends the play-test start. Result (after the change): 1 test passes; the process answers `failed` with the play-test text of "Examples", with no `Play starts again`.
3. Run the check test: the same command with `-t "in the check"`. The test sends `check-scripts` in place of the start. Result (after the change): 1 test passes; the process answers `refused`, `reason: 'scripts'`, with the check text of "Examples".
4. Run the play test: the same command with `-t "in play when the read path"`. The test sends the start with no `playTest`. Result: 1 test passes; the process answers `failed` with the text of `play`. This text is also the text on main: the test "does not load in play a package that an install adds after the start" passes on main.

## Rules of the tests

- Task 1 uses the fork pattern of `read-sources.slots.test.ts` (`--permission`, the read paths with one slot not granted). The child file `read-sources.slots.child.ts` gets the value of `productProcess` from a second argument.
- Task 2 uses the fixtures of `script-packages.child.test.ts` (`makeProject`, `addPackage`, `ensurePackageFolders`). To make the read path of `noise` absent, compute `scriptProcessOptions(scripts, { link: true, slots: true })` before `addPackage`, then fork `dist/product-construct-process.js` with its `execArgv` and `env`. For a launch, send `{ t: 'start', id: 'play-test', model, running: false, productScripts: scripts, playTest: true }` (or the same with no `playTest`); the process answers `{ t: 'failed', message }`. For the check, send `{ t: 'check-scripts', folder: scripts }`; the process answers `{ t: 'refused', reason: 'scripts', message }` after `{ t: 'checking' }`.
- Margin rule: push the pid of each fork to `pids` before the first send, so `afterEach` kills it on a pass or a failure. Wait for the answer with `within(..., 'failed')` or `within(..., 'refused')` (`WAIT_MS` 15000 = 3 x an expected start of under 5 s; below `TEST_MS` 40000). Kill the child after the answer.
- Hold point: the options before `addPackage`.
- Restored values: not applicable (no restore step).
- Run the new tests of Task 1 and Task 2 five times (five runs) and report the five passes.
- Each new test must fail before the code change. Show the failing run.

## Package Impact

| Package                                          | Published or private | Bump  | Why                                                         |
| ------------------------------------------------ | -------------------- | ----- | ----------------------------------------------------------- |
| `@thrashplay/wishem-scripts`                     | private              | minor | New option `productProcess` of the loader and `loadScripts` |
| `@thrashplay/wishem-construct-manager`           | private              | patch | A play-test launch and the check get their texts            |
| dependents of scripts and construct-manager (14) | private              | patch | Version of the dependency                                   |

The dependents (from `withDependents` of `check-change.mjs`): `@thrashplay/wishem`, `-agent`, `-bench`, `-command`, `-docs-check`, `-pixi-page`, `-product-build`, `-renderer-godot`, `-renderer-react`, `-sample-product`, `-three-renderers`, `-update`, `-workbench`, `-workbench-app` (each with the prefix `@thrashplay/wishem`).

## Risks / Trade-offs

- [A new caller of the product side that does not set the option gets the text of `play`] → The default keeps each current caller of `play` correct. A new caller that does not restart sets its value.

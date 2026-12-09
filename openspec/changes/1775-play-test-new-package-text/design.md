# Design

## Context

See proposal.md, "Why". `readScriptSources` in `nodejs/wishem/scripts/src/read-sources.ts` selects the text of a new package from the side of the scripts folder only (`NEW_PACKAGE_TEXT`, `projectSide`). The product construct process (`nodejs/wishem/construct-manager/src/product-construct-process.ts`) loads the scripts in `onStart` with `loadScriptSet(folder)`. The start message of a play-test launch holds `playTest: true` (`launchers.ts`, `startMessage`). `onStart` sets the variable `playTest` after the load.

## Goals / Non-Goals

**Goals:**

- A play-test launch gets a text that tells what to do next: start the play-test again.
- Each other load keeps its text.

**Non-Goals:**

- The check of the product scripts (`onCheckScripts`) keeps its text. The issue names only the play-test launch.
- No change to the read paths of a play-test launch.

## Decisions

### D1: The loader option `playTest`

`ReadScriptSourcesOptions` gets `playTest?: boolean`. When it is `true` and the scripts folder is `<root>/product/scripts`, `newPackageText` gives the play-test text. The option has no effect on the workbench side. Default: `false`, so each caller that does not set it keeps its text.

Alternative: an option `restarts` with the default `true`. Rejected: the text names the play-test, so the option names it too.

### D2: The text of a play-test

`The package <name> was installed after the start of the play-test. Start the play-test again to load <name>.`

A play-test is a new process at each call (`playTest`, `runPlayTests`, a kept play-test). A new launch reads the slot folders again, so a second start loads the package.

### D3: `loadScriptSet` passes the option

`loadScriptSet(folder, options?)` takes `{ playTest?: boolean }` and passes `playTest` to `readScriptSources`. `loadScripts` does not change.

### D4: The product construct process sets the option

In `onStart`, set `playTest = message.playTest === true` before the load, and call `loadScriptSet(folder, { playTest })`. The in-process launcher (`inProcessLauncher` in `launchers.ts`) passes `playTest: start.playTest !== undefined` to its `loadScriptSet`. The watch of `play` (`watch-product-scripts.ts`) and the task process do not change: they belong to `play`, which starts again.

## Interfaces

Package `@thrashplay/wishem-scripts`, entry `./node`:

```ts
export interface ReadScriptSourcesOptions {
  token?: number
  onRead?: (file: string, content: string | Uint8Array) => void
  /**
   * The load is of a play-test launch, which does not start again. Default: `false`.
   */
  playTest?: boolean
}

export const loadScriptSet: (folder: string, options?: { playTest?: boolean }) => Promise<ScriptSet>
```

## Examples

The error of a `playTest` call when an install added `noise` during the launch:

```
Count.ts: the code file cannot be loaded: The package noise was installed after the start of the play-test. Start the play-test again to load noise.
```

The terminal of `play` with the same script does not change:

```
wishem: construct play: the scripts cannot be loaded again: Count.ts: the code file cannot be loaded: The package noise was installed after the start of play. Play starts again to load noise when no task runs and no fault is held.
```

## Rules of the tests

- Task 1 uses the fork pattern of `read-sources.slots.test.ts` (`--permission`, the read paths with one slot not granted). The child file `read-sources.slots.child.ts` gets the option from a second argument.
- Task 2 uses the fixtures of `script-packages.child.test.ts` (`makeProject`, `addPackage`, `ensurePackageFolders`). The launcher computes the slot read paths at each launch, so a launch after `addPackage` grants the slot of `noise`. To make the read path of `noise` absent, compute `scriptProcessOptions(scripts, { link: true, slots: true })` before `addPackage`, then fork `dist/product-construct-process.js` with its `execArgv` and `env`, and send the start message `{ t: 'start', id: 'play-test', model, running: false, productScripts: scripts, playTest: true }`. The process answers `{ t: 'failed', message }`. Send the same message with no `playTest` for the text of `play`.
- Each new test must fail before the code change. Show the failing run.

## Package Impact

| Package                                | Published or private | Bump  | Why                                                     |
| -------------------------------------- | -------------------- | ----- | ------------------------------------------------------- |
| `@thrashplay/wishem-scripts`           | private              | minor | New option `playTest` of the loader and `loadScriptSet` |
| `@thrashplay/wishem-construct-manager` | private              | patch | A play-test launch gets the play-test text              |

## Risks / Trade-offs

- [A caller of the product side that is not `play` and not a play-test keeps the text of `play`] → The check is reported as a finding outside the scope.

# Design

## Context

See proposal.md "Why". Two packages compare screenshots with `toHaveScreenshot`:

- `workbench-app`: 43 baselines. Most come from tests whose title ends with `: screenshot` (the style guide, `workbench.spec.ts`, `product.spec.ts`, `run.guide.spec.ts` "...: screenshot"). One test, "run narrow dark" in `run.guide.spec.ts`, has behavior checks and then one screenshot.
- `pixi-page`: one test, `pixi-page.spec.ts`, mixes the behavior checks with three `toHaveScreenshot` calls. The behavior checks (`Buffer.compare` of `canvas.screenshot()`) depend on the wait that `toHaveScreenshot` does until the picture is stable.

GitHub Actions sets `CI=true`. `turbo.json` passes `CI` to each task (`globalPassThroughEnv`). The job `ui-part` of `ci.yaml` uploads `playwright-report/` and `test-results/` of each package when a part fails. A local run (`heavy.mjs`, `check-change.mjs run --ui`) sets no `CI`.

Playwright 1.65.1 (`ignoreSnapshots`): each `toHaveScreenshot` passes at once and takes no screenshot. For a changed or a missing baseline in a CI run, Playwright writes `<name>-actual.png` in the folder of the test in `test-results/`. A real artifact (run 48484789101) has this layout: `playwright-report-style-guide/wishem/workbench-app/test-results/style-guide-components-menu-light-screenshot-style-guide/components-menu-light-actual.png`. The baseline path is `tests/__screenshots__/<name>.png` (`snapshotPathTemplate` `{testDir}/__screenshots__/{arg}{ext}`).

## Goals / Non-Goals

**Goals:**

- A local UI run takes no screenshot for a comparison, and runs each behavior and accessibility test.
- One command makes the baselines from the images of a CI run.

**Non-Goals:**

- No change of `.github/workflows/` or of the `test:ui` task of `turbo.json` (out of the permitted paths).
- No change of the Godot test of `renderer-godot`: it checks the color of a picture, and has no baseline.
- No change of `heavy.mjs`. Its pattern for `test:ui:update` stays and matches no script.

## Decisions

### D1: One helper gives the options of a local run

`@thrashplay/wishem-browser-server/visual-runs` exports `visualRunOptions(env)`. Both `playwright.config.ts` files spread its result at the top level of the config. With `env.CI` set to a value that is not empty, it gives `{}`. With no `CI`, it gives `{ ignoreSnapshots: true, grepInvert: /: screenshot$/ }`. One helper keeps the two configs equal, and a unit test covers it. Alternative: a copy of the condition in each config. Rejected: two copies drift, and a config file has no unit test.

`grepInvert` in the config only removes the tests whose only check is a screenshot. A `--grep-invert` on the command line adds to it; such a run still compares nothing (`ignoreSnapshots`).

### D2: The pixi-page test does not depend on the wait of the matcher

In `pixi-page.spec.ts`, the test keeps each `toHaveScreenshot` call. Before the first one, it waits with `expect.poll` until two `canvas.screenshot()` calls give the same bytes (the picture of tick 0 is stable). After the period key, it waits with `expect.poll` until `canvas.screenshot()` differs from the tick 0 bytes, and then takes `tick1`. After the wait of 1500 ms, it checks that `canvas.screenshot()` equals `tick1` with `Buffer.compare`. The picture changes within about 200 ms of the key and the picture of tick 0 is stable within about 500 ms, so each poll has its own limit of 5000 ms: more than 3 times the expected time, and less than the test timeout of 30 s. The test then proves the behavior with and without `CI`.

### D3: The baselines come from a CI run

`ci-baselines.mjs <run-id>` runs `gh run download <run-id> -R twin-digital/opus --pattern 'playwright-report-*' --dir <root>/.superpowers/ci-baselines/<run-id>` with `GH_ORG=twin-digital`. It finds each file `wishem/<package>/test-results/<folder>/<name>-actual.png`, and copies it to `nodejs/wishem/<package>/tests/__screenshots__/<name>.png`. It ignores each other file (for example `test-failed-1.png`). It prints one line for each copied file and a last line with the count. A download that fails with the stderr "no valid artifacts found to download" is an empty download (exit 0, the line "has no images"). The command removes its download folder before the download and at each exit. `--dry-run` prints the lines and copies nothing. Alternative: keep `test:ui:update` for a local update. Rejected: the issue requires that the baselines come from the CI images, and a local update runs each screenshot test in a slot.

`test:ui:update` is removed from `workbench-app` and `pixi-page`.

### D4: The documents say where the baselines come from

The READMEs of `workbench-app` and `pixi-page`, `nodejs/wishem/CLAUDE.md`, `docs/flow/briefs-and-reviews.md` ("Reviews", the items of `test:ui`), `docs/flow/scripts.md` (a new item for `ci-baselines.mjs`), and the agent files `implementer.md` and `gate-runner.md` say: a local `test:ui` compares no screenshot; the pull request checks compare them; take a new or changed baseline from the failed CI run with `ci-baselines.mjs`, look at each image, and commit it. A change of an agent file applies after the owner starts the lead session again.

## Interfaces

```ts
// @thrashplay/wishem-browser-server/visual-runs (src/visual-runs.ts)
export interface VisualRunOptions {
  ignoreSnapshots?: boolean
  grepInvert?: RegExp
}
export const visualRunOptions: (env: NodeJS.ProcessEnv) => VisualRunOptions
```

```js
// nodejs/wishem/docs/flow-scripts/ci-baselines.mjs
/** @returns {{ from: string, to: string }[]} paths relative to the download folder and to the root */
export const baselineCopies = (files) => {}
/** Exit code: 0 copied (or nothing to copy), 1 conflict or bad input, 2 download failed */
export const main = (argv, { root, download, copy, log }) => {}
```

`baselineCopies` takes the relative paths of the download folder. Two files that give the same target are an error (exit 1, no copy), because two parts must not test the same screenshot.

## Examples

```
$ node nodejs/wishem/docs/flow-scripts/ci-baselines.mjs 48484789101
workbench-app: tests/__screenshots__/components-menu-light.png
workbench-app: tests/__screenshots__/components-menu-dark.png
ci-baselines: 2 baselines from run 48484789101

$ node nodejs/wishem/docs/flow-scripts/ci-baselines.mjs 48617729332
ci-baselines: run 48617729332 has no images of a failed screenshot

$ node nodejs/wishem/docs/flow-scripts/ci-baselines.mjs abc
usage: ci-baselines.mjs <run-id> [--dry-run]
```

## Failure Modes

| Failure                                                                           | Behavior                                         | Recovery                         |
| --------------------------------------------------------------------------------- | ------------------------------------------------ | -------------------------------- |
| `gh run download` fails (no access, no run)                                       | exit 2 with the stderr of `gh`, no file changed  | Check the run ID and credentials |
| The run has no report artifact (`gh` says "no valid artifacts found to download") | exit 0, the line "has no images", no file change | None needed                      |
| Two images for one baseline                                                       | exit 1, names both, no file changed              | Look at the run                  |
| A second run of the same command                                                  | Same files again: the command is idempotent      | None needed                      |

## Risks / Trade-offs

- [A local run does not find a visual fault] → The pull request checks find it. The cost is one CI run before the fix.
- [`CI` is a pass-through variable, not in the turbo hash] → A turbo cache of a local run could hide the screenshots in CI only if CI used a local cache. CI uses only its own cache (`actions/cache`). Reported as outside the scope: `test:ui` in `turbo.json` could list `CI` in `env`.
- [The download is large: up to 2.4 MB for each part] → The script removes its folder at the end.

## Package Impact

| Package                             | Published | Bump  | Why                                                                  |
| ----------------------------------- | --------- | ----- | -------------------------------------------------------------------- |
| `@thrashplay/wishem-browser-server` | private   | minor | New subpath `visual-runs`                                            |
| `@thrashplay/wishem-workbench-app`  | private   | patch | Local runs skip screenshots; no `test:ui:update`                     |
| `@thrashplay/wishem-pixi-page`      | private   | patch | Local runs skip screenshots; no `test:ui:update`; test in both modes |

Changesets: one for `browser-server` (the helper); one for `workbench-app` and `pixi-page` (local runs compare no screenshot, the same change in both); one for `workbench-app` and `pixi-page` (`test:ui:update` is removed, the baselines come from CI). The flow script is in no package. The other dependents of `browser-server` do not change.

## Open Bug issues

No open `Bug` issue of `app:wishem` touches the Playwright configs or the baselines. #1693 (a 320 px check of `asset-list.guide.spec.ts`) is a behavior test; this change does not touch it.

#1976 (`test:ui -- <args>` adds `--list` after the `--`) touches the same command. This change does not fix it. The scenarios and the test guide use the form with no `--`, or the direct call `node scripts/browser-server.ts playwright test`.

## Plans of other changes

Four open changes have steps that use `test:ui:update` or `--update-snapshots`:

- `1638-view-problems/tasks.md:41`
- `1641-problems-filters/tasks.md:14` and `:37`
- `1658-panel-sizes/tasks.md:14` and `:60`
- `713-add-remove-entities-components/tasks.md:26` and `:38`

This change does not edit these files. After the merge, each such step takes its baselines with `ci-baselines.mjs <run-id>` from the failed CI run of its pull request. A local `test:ui` verifies only the accessibility and behavior tests.

## Follow-up

- Update the UI tasks of the open changes 713, 1638, 1641, and 1658 to take baselines from CI (the lines above). The finisher creates the issue and sets it as a block of each of the four issues.

## The test guide

Results are the results after the change.

1. In the worktree, run `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app exec node scripts/browser-server.ts playwright test --project=style-guide --fully-parallel --shard=<n>/3` for n = 1, 2, 3 (one shard fits in one slot; `test:ui -- <options>` through pnpm starts the list of the tests with the options after `--` as filters, and the list of the whole project does not end in 30 s). Result: the list shows each `: accessibility` test and no `: screenshot` test; the three runs pass (112, 112, and 111 tests); `git status --short nodejs/wishem/workbench-app/tests/__screenshots__` prints nothing.
2. Run `CI=1 node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app exec node scripts/browser-server.ts playwright test --project=style-guide --grep "components-forms-light: screenshot"`. Result: one test runs and passes (the comparison runs). The same run with no `CI` ends with "No tests found".
3. Run `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-pixi-page test:ui -- tests/pixi-page.spec.ts`. Result: the tests pass with no `CI`.
4. Run `node nodejs/wishem/docs/flow-scripts/ci-baselines.mjs 48484789101 --dry-run`. Result: lines for `components-menu-light.png` and `components-menu-dark.png` of `workbench-app`, a count line, and `git status --short` prints no change.
5. Run `node nodejs/wishem/docs/flow-scripts/ci-baselines.mjs 48651727281`. Result: "ci-baselines: run 48651727281 has no images of a failed screenshot", exit 0, no file change.
6. Run `pnpm --filter @thrashplay/wishem-workbench-app run test:ui:update`. Result: pnpm says that the script is missing.

## Tests and fixtures

- `browser-server/src/visual-runs.test.ts` (vitest): `CI` set (`'true'`, `'1'`) gives `{}`; `CI` absent or `''` gives both options; the regex matches `forms-light: screenshot` and not `forms-light: accessibility`.
- `docs/flow-scripts/ci-baselines.test.mjs` (`node --test`): `baselineCopies` with the real layout above, with `test-failed-1.png`, with a conflict; `main` with a fake `download` and `copy` for a copy, `--dry-run`, an empty download, a download that fails with the stderr "no valid artifacts found to download" (exit 0, "has no images"), a failed download, and a bad run ID. No test calls GitHub.
- `pixi-page.spec.ts` runs with real processes: the five runs (3 plain, 2 with `under-load.mjs`) apply, and the implementer breaks the poll after the period key to show a failure.

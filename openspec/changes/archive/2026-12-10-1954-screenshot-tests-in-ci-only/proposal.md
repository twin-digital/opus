---
issue: https://github.com/twin-digital/opus/issues/1954
milestone: https://github.com/twin-digital/opus/milestone/49
---

# Proposal

## Why

The UI tests use most of the time of the heavy slots on the machine of the agents (93 of 143 minutes on 2026-12-10). The screenshot tests are a large part of these runs, and the pull request checks run them again in the pinned image. The owner does not want the local UI runs to take so long.

## What Changes

- A local run of `test:ui` (no `CI` variable) skips each screenshot comparison. In `workbench-app`, it also skips each test whose only check is a screenshot. The behavior tests and the accessibility tests still run.
- The pull request checks (`CI` set) run all the tests, with the screenshot comparisons.
- The PixiJS page test proves its behavior with no screenshot comparison, so it is a real test in a local run.
- **BREAKING** (private packages only): the scripts `test:ui:update` of `workbench-app` and `pixi-page` are removed. New baselines come from the images of a CI run. A new flow script `ci-baselines.mjs` copies them from the report artifacts of the run into `tests/__screenshots__/`.
- The READMEs, `nodejs/wishem/CLAUDE.md`, and the flow documents and agent files say that the screenshot tests run in CI only and that baselines come from the CI images.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/design-system/visual-tests`: only the pull request checks compare screenshots; the baselines come from a run of the checks (this replaces "The same result on each computer"); the command that updates the baselines takes them from a run of the checks.
- `wishem/renderer-pixi/page`: a new requirement says that a local run of the screenshot test of the PixiJS page compares no baseline and still checks the behavior.

## Impact

- `nodejs/wishem/browser-server` (new subpath `visual-runs`), `nodejs/wishem/workbench-app` and `nodejs/wishem/pixi-page` (`playwright.config.ts`, `package.json`, README), `nodejs/wishem/pixi-page/tests/pixi-page.spec.ts`.
- `nodejs/wishem/docs/flow-scripts/ci-baselines.mjs` and its test (new).
- Docs: `nodejs/wishem/CLAUDE.md`, `nodejs/wishem/docs/flow/briefs-and-reviews.md`, `nodejs/wishem/docs/flow/scripts.md`, `nodejs/wishem/docs/flow/agents/implementer.md`, `gate-runner.md`.
- No change in `.github/`: the job `ui-part` already sets `CI` and uploads the report and `test-results/` of a failed part.

---
issue: https://github.com/twin-digital/opus/issues/2067
milestone: https://github.com/twin-digital/opus/milestone/49
---

# Proposal

## Why

The gate of each change runs the full `test:ui` of each changed package and of each dependent. The gate runs wait for heavy slots and take most of the run time. Over 6 hours, the UI calls waited 6.0 h and ran 7.9 h. The owner approved a new design: the gate runs only the UI specs of the changed code, and a periodic run checks the full UI suite on `main` every 2 hours.

## What Changes

- A new module `ui-select.mjs` maps the changed files of a change to UI specs. It holds the UI map of `workbench-app` and `pixi-page` (source paths to spec files). The result for each package with `test:ui` is no spec, a list of spec files, or all specs.
- `check-change.mjs run --ui` runs only the selected specs. A change with no UI code runs no UI part. The option `--ui-all` selects all specs of each changed package and each dependent with `test:ui`. The option `--ui-only` runs the build group and the UI parts only.
- The receipt records the UI selection. `check-change.mjs verify --need ui` computes the same selection again and needs the parts of that selection. Parts of all specs satisfy each selection. `review-gate.mjs` keeps `--need build,typecheck,lint,test,ui`.
- A new script `ui-sweep.mjs` runs the full `test:ui` of each package on `origin/main` in its own worktree, through `check-change.mjs` and `heavy.mjs`. The due item `ui-sweep` (`every: 2h`) of the control folder makes the lead agent start it. The script starts the run as a detached process and returns at once.
- Each sweep run adds one row to `<state>/ui-sweep.csv`: time, SHA, result, bug number, failing spec files, the SHA of the last green run, and the run time.
- A failed sweep run files a `Bug` issue at once: the failing specs, the commit range since the last green run, and the pull requests merged in that range. It sends a `now` mail to the lead agent. The lead agent puts the bug first and starts a fixer at once.
- The flow documents describe the UI selection, the sweep, the log, and the bug rule.

## Capabilities

### New Capabilities

- `wishem/flow/ui-gate`: the gate runs the UI specs of the changed code, and the receipt check needs the same selection.
- `wishem/flow/ui-sweep`: the full UI run on `origin/main` every 2 hours, its log, and the bug of a failed run.

### Modified Capabilities

None.

## Impact

- Code: `nodejs/wishem/docs/flow-scripts/` (new `ui-select.mjs`, `ui-sweep.mjs`, and their tests; `check-change.mjs`, `review-gate.test.mjs`, `mail-lib.mjs`, `heavy.mjs` header and refusal text, and their tests).
- Docs: `nodejs/wishem/docs/autonomous-flow.md`, `nodejs/wishem/docs/flow/scripts.md`, `flow/briefs-and-reviews.md`, `flow/lead-card.md`, `flow/concierge.md`, `flow/agents/gate-runner.md`, `flow/agents/final-review.md`, `flow/agents/implementer.md`.
- State folder: the due file `control/due/ui-sweep.md` (the concierge writes it after the merge), `ui-sweep.csv`, and `ui-sweep/` (run logs and the lock).
- No package: `docs/flow-scripts/` is in no package. The changeset is empty.
- Out of scope: the graphs of the Metrics tab (#2068) and #2069. Issue #2068 reads `ui-sweep.csv`.

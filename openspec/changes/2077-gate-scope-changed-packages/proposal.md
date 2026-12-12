---
issue: https://github.com/twin-digital/opus/issues/2077
milestone: https://github.com/twin-digital/opus/milestone/49
---

# Proposal

## Why

`check-change.mjs run --ui` selects 189 to 192 parts when a change edits `pnpm-lock.yaml`. At 3 parts for each 9 minutes, one gate needs many hours and many resumes, and under load it does not finish (gate 1 of #2058, gate 6 of #1664). The cause: the scope of the check counts each change of a file that no package owns as a change of all packages. The lock file of a change that adds a package, or adds a dependency to one package, changes only the importer blocks of those packages.

## What Changes

- `check-change.mjs` compares `pnpm-lock.yaml` at the merge base and at the checked commit. Each importer block that the change adds, removes, or changes selects the package of its folder and the dependents of that package. An added or removed entry of `packages:` or `snapshots:` selects nothing. Each other difference selects all packages, as before.
- The `CHECK scope` line names the packages of the changed importers, or the cause when all packages are needed.
- `run` and `verify` use the same rule, so a receipt of a narrow scope is valid.
- The root `README.md` already selects nothing (documentation that no test reads). A test covers a change of a new package with the lock file and the README package list.
- The flow text of the gate (`flow/scripts.md` "check-change.mjs" and `flow/briefs-and-reviews.md`) names the rule.

## Capabilities

### New Capabilities

- `wishem/flow/gate-scope`: the packages that the gate checks for a change of the lock file.

### Modified Capabilities

None.

## Impact

- Code: `nodejs/wishem/docs/flow-scripts/check-change.mjs` and `check-change.test.mjs`.
- Docs: `nodejs/wishem/docs/flow/scripts.md`, `nodejs/wishem/docs/flow/briefs-and-reviews.md`.
- No package: `docs/flow-scripts/` is in no package. The changeset is empty.
- Out of scope: `turbo.json`, `pnpm-workspace.yaml`, `.repo-kit.yml`, and the other root files keep the rule "all packages".

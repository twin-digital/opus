---
issue: https://github.com/twin-digital/opus/issues/2059
milestone: https://github.com/twin-digital/opus/milestone/51
---

# Proposal

## Why

Each run of the asset designer trial, and its analysis, must use one known version of the code. The owner asked for a git tag for each trial and a record of the commit SHA. The released workbench `0.2.3` has no session action record (`wishem actions`, PR 2013). The trial must use a workbench that is built from one commit of `main`.

## What Changes

- New script `trial-pin` in `@thrashplay/wishem-trial-game`, with two commands:
  - `pin <trial> --out <folder> [--commit <ref>]`: it builds the workbench archive from the commit (default: `origin/main` after a fetch) in a temporary git worktree, installs the archive into the folder, creates the annotated tag `wishem/trial/<trial>` on the commit, and writes `trial-pin.json`.
  - `check <folder>`: it checks that the installed workbench agrees with `trial-pin.json` (commit, tag, archive sha256, version) and that it has `wishem actions`.
- Each build step goes through `heavy.mjs`, one package for each call.
- The script does not push the tag. The lead pushes it.
- The guide of the trial game gets the section "Pin a trial", and "Start a trial run" starts the workbench of the pin.

## Capabilities

### New Capabilities

- `wishem/asset-trial/trial-pin`: pin a trial to one commit (tag, build, install, record) and check the pin.

### Modified Capabilities

None.

## Impact

- `nodejs/wishem/trial-game`: new `src/trial-pin.ts`, `scripts/trial-pin.ts`, tests, the package script `trial-pin`, and two sections of `README.md`.
- No new package and no new dependency between packages. No change to `@thrashplay/wishem` (`workbench-archive`).
- The row `trial-game` of the architecture document and the bullet `trial-game` of `nodejs/wishem/CLAUDE.md`.
- Out of scope: the page driver (#2058) and the scale of the trial game (#2057). The record of the pin in the art judge result and in the run report is issue #2064.

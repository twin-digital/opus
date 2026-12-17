---
issue: https://github.com/twin-digital/opus/issues/1672
milestone: https://github.com/twin-digital/opus/milestone/43
---

# Proposal

## Why

The review #1613 (finding F4) found that `README.txt` of a new project gives only the commands. The format of a definition file, of `state.json`, of a sidecar, and of a prop map is only in the guide topics of the agent, in the repository. A person must also make each ID by hand. The controls of the milestone now let a person make a game in the page, but nothing in the project tells the person how.

## What Changes

- `wishem new` writes `PROJECT-GUIDE.md` into the new project. `README.txt` names `PROJECT-GUIDE.md` and the command `wishem id`.
- `PROJECT-GUIDE.md` has two parts. Part 1 gives the steps in the page, in the order of a first game: an entity, a component type with its fields, a script, a view, and a run. Part 2 gives each file of the project and its format, and one full example: a player that moves with the arrow keys, a coin, and a score.
- The source of `PROJECT-GUIDE.md` is a file of the package `@thrashplay/wishem-agent`, next to the guide topics. Each format text of part 2 is a shared part: the same text is in one guide topic of the agent, between two markers. The docs check fails when the two texts are different.
- A new launcher command `wishem id <kind>` prints a new ID of a kind: `entity`, `component`, `component-type`, `field`, or `asset`.
- The workbench serves the guide of the project at `/@wishem/guide`. Issue #1921 adds the link `Guide` of the menu `Project` to this address.
- The docs check reads the guide: the shared parts, and no path of a computer.
- An automatic test copies the example files of part 2 into a new project, and runs the kept play-test and the build of the product.

## Capabilities

### New Capabilities

- `wishem/distribution/project-guide`: the guide file of a project: its two parts, its example, its shared parts with the guide topics of the agent, and its checks.

### Modified Capabilities

- `wishem/distribution/project`: a new project has `PROJECT-GUIDE.md`, its `README.txt` names it, and the launcher has `wishem id`.
- `wishem/distribution/workbench-archive`: the installed `wishem` command has the subcommand `id`, and its usage lines name each subcommand.
- `wishem/workbench/start`: the page server gives the guide of the project.
- `wishem/agent/guide`: the guide topics hold the shared parts of the guide of a project.

## Impact

- `nodejs/wishem/agent`: a new folder `project-guide/` with `PROJECT-GUIDE.md`, `src/project-guide.ts`, markers in `guide/model-contract.md`, `guide/script-api.md`, `guide/view-api.md`, and `guide/sidecars.md`, the example check of `src/guide-examples.test.ts`, `package.json` (`files`), and `README.md`.
- `nodejs/wishem/workbench-archive`: `src/launcher/new-project.ts`, a new `src/launcher/new-id.ts`, `src/launcher/cli.ts`, `src/launcher/usage.ts`, `src/archive/copy-rules.ts`, their tests, and `README.md`.
- `nodejs/wishem/workbench-app`: a new `scripts/guide-routes.ts`, `scripts/start.ts`, `src/tools/page-parts.ts`, a new `scripts/e2e-server.ts` mode, a new browser test `tests/guide-walk.guide.spec.ts`, and `README.md`.
- `nodejs/wishem/docs-check`: a new test `src/project-guide.test.ts`, `package.json` (description), and `README.md`.
- `nodejs/wishem/docs`: `designer-guide.md` and `milestones/manual-game-creation-r1.md`. `nodejs/wishem/CLAUDE.md`: the lines of the four packages.
- No new package and no new dependency between packages. No change of the model, the store, or the record.
- Part 1 names the controls of #1667 (`New script`, `New view`). Task 5 starts after #1667 is on `main`.

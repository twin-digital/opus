---
issue: https://github.com/twin-digital/opus/issues/2110
milestone: https://github.com/twin-digital/opus/milestone/49
---

# Proposal

## Why

The flow reads and writes the project board with GraphQL (`gh project`). `state.mjs` reads the full board (about 880 items, 9 pages) after each compact and at each start. On 2026-12-12 the GraphQL limit of 5000 points an hour was used up, and 9 after-merge steps failed. GitHub has REST `projectsV2` calls for each board read and write that the flow makes. `board-sync.mjs` and `break-test-issue.mjs` use them already.

## What Changes

- New module `board-rest.mjs`: find the item of an issue, add an issue to the board, and set the status of an item, with REST only.
- `board.mjs` takes issue numbers, not item IDs. `board.mjs add <issue>...` adds issues to the board. `board.mjs <issue>=<status>...` sets the status, and adds the issue first when it has no item. **BREAKING** for the lead agent: the argument `<item ID>=<status>` is refused with the usage line.
- `board.mjs` has no GraphQL read (`readItems` is removed).
- `ui-sweep.mjs` adds its `Bug` issue to the board with REST.
- `rate-limit.mjs` has no branch for `gh project`.
- `state.mjs` reads the board section with one REST read, filtered to `In Progress` and `Blocked`. Its lines do not change.
- The flow documents name `board.mjs` in place of `gh project`. A guard test fails when a flow script or a flow document uses `gh project`.

Part B of the issue (old copies of the flow scripts) is issue #2124. It is not in this change.

## Capabilities

### New Capabilities

- `wishem/flow/project-board`: the reads and writes of the project board by the flow scripts, with REST only.

### Modified Capabilities

None. `wishem/flow/ui-sweep` keeps its requirement "add it to the project 6". Only the call changes.

## Impact

- Files: `nodejs/wishem/docs/flow-scripts/` (`board-rest.mjs` new, `board.mjs`, `ui-sweep.mjs`, `rate-limit.mjs`, `state.mjs`, their tests, `no-gh-project.test.mjs` new), `nodejs/wishem/docs/autonomous-flow.md`, `nodejs/wishem/docs/flow/scripts.md`, `nodejs/wishem/docs/flow/lead-card.md`.
- No package changes. One empty changeset.
- The lead agent uses issue numbers with `board.mjs` after the merge.

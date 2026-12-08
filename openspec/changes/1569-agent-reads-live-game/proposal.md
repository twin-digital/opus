---
issue: https://github.com/twin-digital/opus/issues/1569
milestone: https://github.com/twin-digital/opus/milestone/36
---

# Proposal

## Why

The milestone Play-test says that the agent reads the live values. Today `query` reads the authored state, and `playTest` reads a new construct that ends with the call. Neither reads the game that the designer plays. When the designer pauses at a problem, the agent cannot see the values of that moment.

## What Changes

- The tool server of the agent gets the read tool `readGame`, with the argument `read` (at most 20 component IDs).
- The result gives the time of the construct `play` (`ticks`, `now`, `running`), the values of the listed components in the form of a value item of `playTest`, the held fault of `play` or `null`, and the waiting scripts of `play` (from #1581). All of it comes from one state of `play`.
- `readGame` sends no input to `play` or to the workbench, and does not pause the game. It has no argument `target`: it reads the product only.
- When `play` does not run, the result is an error in plain words that tells the agent to ask the designer to press Run. No construct starts.
- `workbench-app`: the `start` script gives the tool server a reader of the state of `play`, from the construct manager. The dev script `call-tools.ts` can also send an input to the workbench hub (an item `input`), so that a test and the test guide can start, advance, pause, and stop `play`.
- The system prompt names the tool and says which state each of `query`, `playTest`, and `readGame` reads. The READMEs, the glossary, the test guide of the milestone, and the component diagram of the workbench process show the tool and the new relationship.
- No **BREAKING** change. Each changed package is private.

## Capabilities

### New Capabilities

- `wishem/agent/read-game`: the tool `readGame`: its argument, its result, its errors, the one state, no input, and the text of the system prompt about the three reads.

### Modified Capabilities

- `wishem/agent/tool-server`: the list of the tools names `readGame`, with the annotation `readOnlyHint`.
- `wishem/workbench/start`: the tool server of the `start` script reads `play` through the construct manager; `call-tools.ts` can send an input to the workbench hub.
- `wishem/architecture/diagrams`: the component diagram of the workbench process shows the read of `play` by the tool server.

## Impact

- `@thrashplay/wishem-agent`: `src/tools/read-game.ts` (new), `src/tools/schemas.ts`, `src/tools/types.ts`, `src/mcp.ts`, `ToolServerOptions.game`, `prompt/system.md`, `README.md`.
- `@thrashplay/wishem-workbench-app`: `scripts/start.ts` (the option `game`, and `Workbench.hub`), `scripts/call-tools.ts` (the item `input`), a new guide test.
- `@thrashplay/wishem-construct-manager`: no change. The tool server uses `ConstructManager.running` and `LaunchedConstruct.reader`, which exist.
- Docs: `nodejs/wishem/docs/architecture/` (`render.mjs`, `README.md`, the SVG files), `docs/glossary.md`, `docs/milestones/play-test.md`.

---
issue: https://github.com/twin-digital/opus/issues/1439
milestone: https://github.com/twin-digital/opus/milestone/36
---

# Proposal

## Why

The agent writes a script and cannot see what the script does. The tools of the agent read only the authored state. No tool starts, steps, or reads a product construct. A game with many rules needs a check that the agent can run while it works on a wish. This change is the first part of the milestone `[WSH] Play-test` (marker issue #1438).

## What Changes

- The tool server of the agent gets the tool `playTest`. It is a read tool: it sends no input to the workbench.
- `playTest` takes a list of steps and a list of components to read. A step is `set` (set a field), `send` (send a custom event to a component), or `advance` (advance the time by a number of ticks).
- Each call runs in a new product construct `play-test-<n>`, with its own hub and no clock. The construct starts from the authored product model and the byte index of the product. The input port of the agent has the wish ID, so the record of the construct holds `update/start` and each step.
- The result gives the values of the listed components at the start and after each `advance`, and each fault of a script. After a fault, the play-test sends `update/resume` and continues. A step that the hub refuses stops the play-test.
- Two runs of the same steps give the same values, also when a script uses `random()`. The play-test changes no file of the product and does not change the construct `play`.
- A call waits until the product script files agree with the code part of the product, so a play-test after `writeScript` runs the new code.
- `construct-manager`: a launch of a product construct can be a play-test launch: no clock, no watch of the scripts folder, and an input port with a given ID.
- `workbench-app`: the `start` script gives the launcher of the construct manager to the tool server.
- The system prompt, the READMEs, the glossary, and the components diagram of the workbench process name the tool and the relationship.
- No **BREAKING** change. Each changed package is private.

## Capabilities

### New Capabilities

- `wishem/agent/play-test`: the tool `playTest`: its arguments and checks, the play-test construct, the steps, the values, the faults, the stop of a run, the agreement of the script files, and the end of the construct.

### Modified Capabilities

- `wishem/agent/tool-server`: the list of the tools names `playTest` (and the package tools, which the list does not name today).
- `wishem/workbench/construct-manager`: a product construct can start for a play-test, with no clock, no watch, and a given input ID.
- `wishem/workbench/start`: the tool server of the `start` script runs play-tests with the launcher of the construct manager.

## Impact

- `@thrashplay/wishem-construct-manager`: `ProductConstructStart.playTest`, `ProductConstructOptions.clock`, the start message of the product construct process.
- `@thrashplay/wishem-agent`: `src/tools/play-test.ts`, the schema, `mcp.ts`, `ToolServerOptions.playTest`, `ToolContext.playTest`, `prompt/system.md`, `README.md`, a new fixture folder `fixtures/play-test/`.
- `@thrashplay/wishem-workbench-app`: `scripts/start.ts`, a guide test with `call-tools.ts`.
- `@thrashplay/wishem` (workbench archive): it holds the changed packages.
- `nodejs/wishem/docs/architecture/` (README and `render.mjs`, components diagram of the workbench process) and `nodejs/wishem/docs/glossary.md`.
- No new package, no new dependency between packages, no change of a container.

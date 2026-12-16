---
issue: https://github.com/twin-digital/opus/issues/2136
milestone: https://github.com/twin-digital/opus/milestone/34
---

# Proposal

## Why

In the hands-on test of #1382, a wish took up to 446 s on a game of 6 scripts and 6 views (#1432). No part of Wishem records where that time goes: the model turns, the tool calls, or the code checks. This change records it. Then the fix of #2137 (an edit of a part of a file) and later fixes can show a gain with numbers.

## What Changes

- The Claude adapter reports each model turn (its time of receipt and its output tokens) and the totals of the `result` line of the Claude command.
- The tool server times each tool call, and the time of each code check in that call.
- The agent subsystem joins these into one time record of each wish. The entry of the wish in the part `agent` holds the totals. The terminal gets one line with the totals.
- The workbench writes the full record to `.wishem/wish-times/<wish>.json` of the workbench model folder.
- A bench case (`pnpm bench:wish` of `workbench-app`) runs the real workbench with the scripted adapter on a fixture game of 6 scripts and 6 views. It replays the 22 writes of the 446 s wish, and it times a hand save of a product script, because a hand save does not go through the checker.
- A measurement note gives the numbers of one run on the machine.

## Capabilities

### New Capabilities

- `wishem/bench/wish-time-bench`: the bench case that times the tool calls of a wish and a hand save on a fixture game.

### Modified Capabilities

- `wishem/agent/claude-adapter`: the adapter reports the turns and the totals of the stream.
- `wishem/agent/tool-server`: each tool call and each code check of a call has a time.
- `wishem/agent/agent-subsystem`: the subsystem makes the time record of each wish, and gives the totals in the end report.
- `wishem/agent/wish-list`: an entry holds the time totals of its wish.
- `wishem/workbench/start`: the start script writes the time record of each wish to the model folder.
- `wishem/architecture/diagrams`: the entity diagram of the wish times, and the write of the file in the component diagram of the workbench process.

## Impact

- `@thrashplay/wishem-agent`: `adapters/claude-stream.ts`, `adapters/claude.ts`, `adapters/types.ts`, `mcp.ts`, `sessions.ts`, `tool-server.ts`, `runner/attach.ts`, `wishes/wish-list.ts`, README.
- `@thrashplay/wishem-workbench-app`: `scripts/start.ts`, the new `scripts/bench-wish.ts` and its fixture, `package.json` (script `bench:wish`), README.
- `nodejs/wishem/docs/architecture/` (render script, README, one new pair of SVG files, one changed pair) and `nodejs/wishem/docs/measurements/wish-time.md`.
- No UI change. No new package and no new dependency between packages.

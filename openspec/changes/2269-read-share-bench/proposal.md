---
issue: https://github.com/twin-digital/opus/issues/2269
milestone: https://github.com/twin-digital/opus/milestone/34
---

# Proposal

## Why

Issue #2149 (a code map and part reads) starts only when the reads of scripts and views use a large share of the model time of a wish. No real-model measure of that share exists for a large game. The bench case of #2136 has no real model, and the time record has no input tokens and no tools for each turn.

## What Changes

- The time record of a wish gets the input tokens and the tool names of each turn, and the bytes of code of each successful read call. All new fields are optional, and the record stays version 1.
- A new generator in `@thrashplay/wishem-agent` makes a large fixture game: 20 component types, 20 scripts and 20 views of about 150 lines each, 2 helper files, and 1 input map. Tests check its size and shape, and the code check of each file.
- `bench:wish` gets the options `--fixture large` and `--adapter claude`. The real-model mode sends one fixed wish that changes one handler. The bench writes the time record, the share of the reads (model time and input tokens, for the turns that read and for the turns after a read), and the bytes of code in the read results.
- A measurement note gives the share. The share goes on #1432 as the "no map" number of #2149.
- Stop rule: when both median time shares (the share of the turns that read, and the share of the turns after a read) are under 20 %, that the lead agent asks the owner in a Question issue before #2149 starts.
- Work by hand: `--keep` keeps the folder of the large game, so a person can open it in the workbench and change it by hand. The bench also times 5 hand saves of `Trap` on the large game.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/agent/claude-adapter`: the `turn` event also holds the input tokens and the tool names of the turn.
- `wishem/agent/tool-server`: the row of a successful read call holds the bytes of the code that it gives.
- `wishem/agent/agent-subsystem`: the turn rows and the call rows of the time record hold the new fields.
- `wishem/bench/wish-time-bench`: the large fixture, the real-model mode, and the share of the reads. The requirements of the test fixture, the replay, and the hand save name the fixture `test`.

## Impact

- `nodejs/wishem/agent`: `adapters/claude-stream.ts`, `adapters/types.ts`, `runner/attach.ts`, `runner/times.ts`, `mcp.ts`, `tools/types.ts`, new `fixtures/large-game.ts`.
- `nodejs/wishem/workbench-app`: `scripts/bench-wish.ts`, new `src/bench/read-share.ts`, README.
- `nodejs/wishem/docs/measurements/read-share.md` (new).
- No new package and no new dependency. No UI change.

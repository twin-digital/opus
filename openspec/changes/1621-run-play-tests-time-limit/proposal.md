---
issue: https://github.com/twin-digital/opus/issues/1621
milestone: https://github.com/twin-digital/opus/milestone/36
---

# Proposal

## Why

The tool `runPlayTests` (#1570) runs each kept play-test in one call. It has no limit for the number of play-tests or for the time of the call. One run can take 60 seconds after its launch. The Claude command waits at most 900 seconds for one tool call (`MCP_TOOL_TIMEOUT`). Thus 15 slow play-tests can make the call fail with no result.

## What Changes

- `runPlayTests` gets a total time limit of 240 seconds for one call. After the limit, it starts no new run.
- The result gets the field `notRun`: the names, in the order of the names, of each play-test that did not start because of the limit. When each play-test ran, `notRun` is empty.
- The agent calls `runPlayTests` again with `names` set to `notRun` to run the remaining play-tests. The tool description, the system prompt, and the README of `agent` tell this.
- The option `PlayTestOptions.runAllLimitMs` sets the limit for tests.
- No **BREAKING** change. The changed package is private.

## Capabilities

### New Capabilities

### Modified Capabilities

- `wishem/agent/kept-play-test`: the new requirement "runPlayTests has a total time limit", and the field `notRun` in the scenario of "runPlayTests runs each kept play-test".

## Impact

- `@thrashplay/wishem-agent` (private): `src/tools/kept-play-tests.ts`, `src/tools/types.ts`, `src/mcp.ts`, `prompt/system.md`, `README.md`, and the tests.
- The command `wishem test` does not change. It runs outside a tool call, and the limit of the tool call does not apply to it.

---
issue: https://github.com/twin-digital/opus/issues/1718
milestone: https://github.com/twin-digital/opus/milestone/23
---

# Proposal

## Why

The script of the generator in the guide topic `generators` refuses a list setting that is not `this batch` and not `all`. No behavior test does this check. When a person removes the check from the script, the tests of the guide and the type check pass.

## What Changes

- The test `start.generators.guide.test.ts` of `@thrashplay/wishem-workbench-app` gets one step between the rewind and replay (step 12) and the batch size 9 (step 13). The step sets the list setting to `some` and sends `generate`.
- The step expects the task of the generator to be `failed` with `The list setting is not "this batch" or "all".`. The service gets no request, and no field of the generator, of `Latest`, or of the product changes.
- The step sets the list setting back to `this batch`.
- The script of the topic `generators` does not change.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/agent/guide`: the requirement "The example of the topic generators runs in the workbench" gets the scenario "A list setting that is not valid".

## Impact

- `nodejs/wishem/workbench-app`: `src/start.generators.guide.test.ts` only.
- No package code changes. The change has one patch changeset for `@thrashplay/wishem-workbench-app` and the packages that depend on it (`@thrashplay/wishem`, `@thrashplay/wishem-docs-check`, `@thrashplay/wishem-three-renderers`).

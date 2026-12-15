---
issue: https://github.com/twin-digital/opus/issues/2234
milestone: https://github.com/twin-digital/opus/milestone/58
---

# Proposal

## Why

In run 1 of the asset designer trial (#2065), a workbench script stopped, and the agent did not know why. The cause is in the comment on #2234 (trace of `r01-20261212T1500Z`):

1. The agent kept a test PNG with `putImage` and the target `workbench`. The bytes went into the byte index `bytes` of the workbench only.
2. A pure `changed` handler of the workbench wrote that hash through a ref into the `bytes` field of a scratch asset of the product.
3. The store `product` checks each hash against the byte index `product-bytes`. That index had no entry, so the store refused the write and the script faulted.
4. The agent then loaded four more versions of the script. A reload does not clear a fault, so each test had no effect. No tool result named the fault, and the agent has no tool to resume.

The removal of the scratch asset is not the cause. A task put already goes into each byte storage of the construct, so only `putImage` and pure handlers have this gap.

## What Changes

- `putImage` with the target `workbench` keeps the bytes in the byte storage of the workbench and in the byte storage of the product, when the workbench has a product. A put of a task does the same.
- Each tool result that sends an input (the change tools, `writeScript`, `writeView`, and the other tools that call `submit`) holds `fault` when the part `update` holds a fault after the input. `fault` gives `script`, `event`, `entity`, `component`, `message`, and `seq` (the input that caused it).
- The result of `reply` holds `fault` when the part `update` holds a fault. The agent then names the fault in its answer and tells the designer to press Resume.
- The topic `assets` says that a workbench image of `putImage` can go into a product asset. The topic `script-api` says what `fault` in a tool result means.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/agent/tool-server`: `putImage` for the workbench also keeps the bytes in the product; a tool result and the result of `reply` hold `fault`.
- `wishem/agent/guide`: the topics `assets` and `script-api`.

## Impact

- `nodejs/wishem/agent`: `src/tools/image-tool.ts`, `src/tools/change.ts`, `src/tools/reply.ts`, `guide/assets.md`, `guide/script-api.md`, the tool descriptions in `src/mcp.ts`, and their tests.
- `nodejs/wishem/workbench-app`: two new tests with the real construct (`src/start.workbench-image.test.ts` and `src/start.held-fault.test.ts`), and the fixture `tests/fixtures/refs-write`.
- Draft PR #2252 holds a first version of the `fault` result. Task 2 takes its code and its test. Close #2252 when the implementation PR of this change opens, and keep the branch `2234-bug` until that PR is merged.
- No new package, no new dependency, no change of a container or of a store schema.

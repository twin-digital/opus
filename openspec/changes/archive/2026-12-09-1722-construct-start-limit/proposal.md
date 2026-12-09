---
issue: https://github.com/twin-digital/opus/issues/1722
milestone: https://github.com/twin-digital/opus/milestone/35
---

# Proposal

## Why

The limit of 10 seconds for the start of a product construct starts at the fork of its process. It includes the start of Node.js and the load of the Wishem modules, which is not the work of the construct. A busy computer can fail a correct construct.

## What Changes

- The product construct process sends `starting` when it starts the construct. The limit of 10 seconds starts at that message.
- The start of the process has its own limit of 20 seconds, the same as the check of the product scripts. Its message is `The process of the construct did not start in 20 seconds.`
- Each wait of an item `input` of `call-tools.ts` has a limit of 40 seconds, which is longer than the two limits of a start.

## Capabilities

### Modified Capabilities

- `wishem/workbench/construct-manager`: the limits of the start of a product construct.
- `wishem/workbench/start`: the limit of the waits of `call-tools.ts`.

## Impact

`construct-manager`: the launcher `childProcessLauncher` and the product construct process. `workbench-app`: the script `call-tools.ts`.

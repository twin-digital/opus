---
issue: https://github.com/twin-digital/opus/issues/1446
milestone: https://github.com/twin-digital/opus/milestone/38
---

# Proposal

## Why

A custom event has a name and no value. The payload of `update/send` is `{ component, name }` only. In the hands-on test #1382, the agent sent the position of a stick as 202 named events (`stick-x-n50` to `stick-x-50`, and the same for y). A player input such as a direction or a position needs a value.

## What Changes

- The payload of `update/send` gets the optional key `values`: an object of numbers, texts, and booleans, with a small limit of size.
- The event of a handler of a custom name gets `values`: `context.event.values`. It is an empty object when the input has no values. A task of a custom name gets the same event.
- `wishem.send(name, values)` of a view sends the values. `wishem.send(name)` sends the same input as today.
- The update subsystem refuses values that are not correct with the reason `invalid`. `wishem.send` gives `invalid` for them and sends nothing.
- The stage and the page of a product build send the values with no new permission.
- The guide topics `view-api` and `script-api` and the system prompt show the values.
- **BREAKING** for a TypeScript value of the type `CustomEvent`: it needs the key `values`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/scripts/script-contract`: the values of a custom event, their rules, and the type of the event.
- `wishem/update/update-subsystem`: `update/send` carries the values, and refuses values that are not correct.
- `wishem/update/tasks`: the event of a task of a custom name holds the values.
- `wishem/renderer-html/views`: `wishem.send(name, values)`, and the stub.
- `wishem/workbench/stage`: the stage sends the values.
- `wishem/distribution/product-page`: the page of a product build sends the values.
- `wishem/agent/guide`: the topics `view-api` and `script-api` and the system prompt give the values.

## Impact

- `scripts`: `src/custom-event.ts` (the payload, the check of the values), `src/types.ts` (`CustomEvent`), `src/index.ts`, `README.md`.
- `update`: `src/send.ts`, `src/events.ts`, `src/update.ts`, `README.md`.
- `renderer-react`: `src/view-tools.ts`, `README.md`.
- `agent`: `guide/view-api.md`, `guide/script-api.md`, `prompt/system.md`.
- `workbench-app`: the fixture `tests/fixtures/stage-send` and `tests/stage-send.guide.spec.ts`. No source file of the stage changes.
- `construct-manager`, `product-build`: tests only.
- Documents: `docs/glossary.md`, `docs/concepts.md`, `docs/designer-guide.md`.
- The link, the record, and the hub do not change: the values are part of the payload of an input.

---
issue: https://github.com/twin-digital/opus/issues/676
milestone: https://github.com/twin-digital/opus/milestone/37
---

# Proposal

## Why

The limit 1 of `nodejs/wishem/docs/milestones/smooth-motion-measurement.md` is a tick below 4 ms (95th percentile, one link client, each step). The report of 2026-12-08 gives 10.91 ms at 16 ms, so the limit fails. The owner approved this issue on 2026-12-08 (#1440), with the profile of one tick as the first step.

The profile of one tick of the model of the full size is in design-record.md "The full profile of one tick". The check of the whole model (`validateModel`) takes 87 % of the tick. The store runs it one time for each write, and each write of a handler goes through the store two times: one time in the write session of the update subsystem, and one time in the wrapped store. A tick of 9 movers makes 18 writes, so the tick runs 36 checks of the whole model.

A batch write alone does not reach the limit. A prototype with one check of the model for each batch in the wrapped store gives a 95th percentile of 9.0 ms to 9.4 ms. The other 18 checks stay in the write session, because each handler must read the writes before it and a refused write is the fault of its handler. A prototype that skips the check of the whole model for a number value gives 1.14 ms.

## What Changes

- The store gets the input `write-fields`: a list of `set-field` and `clear-field` writes that the store applies as one input. The result is the result of the writes as single inputs in the same order. When one write is refused, the store refuses the whole input with the problems of the first refused write.
- The store checks a write of a `string`, `number`, or `boolean` field with the type of the field only, and not with the check of the whole model. This applies to `set-field`, `clear-field`, and each write of `write-fields`. The result and the problems stay the same as before.
- `validateModel` makes each pattern of an ID one time, not one time for each ID.
- The wrapped store of the update subsystem applies the writes of one input to its store as one `write-fields` input.
- The bench runs again, and `smooth-motion-measurement.md` holds the new numbers. `docs/concepts.md` gives the cost of a tick.

The behavior of a refused write does not change: a refused write of a handler is a fault of its script with the same message, and the input keeps no write of a handler.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/core/store`: the input `write-fields`, the check of a scalar write, and the record of the new input.
- `wishem/update/update-subsystem`: the wrapped store applies the writes of one input as one `write-fields` input.

## Impact

- `@thrashplay/wishem-core`: `src/store.ts`, `src/validate-model.ts`, `README.md`.
- `@thrashplay/wishem-update`: `src/write-store.ts`, `README.md`.
- `@thrashplay/wishem-bench`: `src/write-fields.test.ts` (new).
- `nodejs/wishem/docs/milestones/smooth-motion-measurement.md` (written by `bench:report`) and `nodejs/wishem/docs/concepts.md`.
- No new package, no new process, and no new relationship or import between packages. The architecture document does not change.

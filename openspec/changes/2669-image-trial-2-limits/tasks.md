# Tasks

Run each test, lint, and type check from the root of the worktree as `node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>`, for example `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-image-trial test`.

## Task 1: No safety stop with `modelCalls` `null`

Read: design.md "Context", D5, "Interfaces", "Failure Modes", "Package Impact", "The test guide"; spec `wishem/asset-trial/image-trial-run` requirement "The run configuration"; spec `wishem/asset-trial/trial-gateway` requirement "The model command holds the limits of the model calls"

Files: `nodejs/wishem/image-trial/src/config.ts`, `nodejs/wishem/image-trial/src/run.test.ts`, `nodejs/wishem/image-trial/src/model-command.ts`, `nodejs/wishem/image-trial/src/model-command.test.ts`, `nodejs/wishem/image-trial/README.md`, `.changeset/2669-model-calls-null.md`
Interfaces: produces `RunLimits` (exported from `src/config.ts`) with `modelCalls: number | null`; `RunConfig.limits` has the type `RunLimits`.

- [x] 1.1 Add tests to `run.test.ts`: `init` with `limits.modelCalls` `null` makes the run and `run.json` holds `modelCalls` `null`; a missing `modelCalls` still gives `limits.modelCalls is missing`; the values `0`, `1.5`, and `"none"` give `limits.modelCalls is not a whole number above 0 or null`. Run them and verify that they fail.
- [x] 1.2 Add tests to `model-command.test.ts`: with `modelCalls` `null` and 500 model calls of the phase `run` in the record, the call runs the fake Claude command and ends with its exit code; with `modelCalls` `null` and the time ended, the call gives exit code 3 and `The time of the run ended.` These tests cover step 5 of "The test guide". The tests with real processes follow briefs-and-reviews.md "The steps that a person does": each wait limit at least 3 times the expected time and below the test timeout, each server and child process closed in `finally`, and 5 runs (3 plain, 2 with under-load.mjs) in the report. Run them and verify that they fail.
- [x] 1.3 Export the type `RunLimits` from `src/config.ts`, and accept `null` for `limits.modelCalls` in `parseConfig` with the fault text `is not a whole number above 0 or null`. Verify that the tests of 1.1 pass.
- [x] 1.4 Skip the safety stop in `runModelCommand` when `facts.limits.modelCalls` is `null`, and keep the doc comment true. Verify that the tests of 1.2 and all tests of the package pass.
- [x] 1.5 In `README.md`, say in "The run folder" and in "The model command" that `modelCalls` can be `null` and that `null` means no safety stop, so no count of model calls stops a submit or ends a run. In "submit" and "status", say that the end `model-calls` applies only when `modelCalls` is a number. Run Prettier on the changed files.
- [x] 1.6 Add `.changeset/2669-model-calls-null.md` (`@thrashplay/wishem-image-trial`: minor, `@thrashplay/wishem-docs-check`: patch) with one line: the run configuration accepts `limits.modelCalls` `null` for no safety stop of the model calls. Verify that the type check and the lint of the package pass.

## Task 2: Slot groups and the limit of a group

Read: design.md "Context", D1, D2, D3, D4, "Interfaces", "The flow of a refused request", "Examples", "Failure Modes", "The test guide"; spec `wishem/asset-trial/image-trial-run` requirement "The slot groups of a run"; spec `wishem/asset-trial/trial-gateway` requirement "The gateway holds the limits of the image calls"

Files: `nodejs/wishem/image-trial/src/config.ts`, `nodejs/wishem/image-trial/src/run.test.ts`, `nodejs/wishem/image-trial/src/gateway.ts`, `nodejs/wishem/image-trial/src/gateway.test.ts`, `nodejs/wishem/image-trial/README.md`, `.changeset/2669-slot-group-limit.md`
Interfaces: consumes `RunLimits` of Task 1; adds `groups?: Readonly<Record<string, readonly string[]>>` and `groupUsd?: number` to it.

- [x] 2.1 Add tests to `run.test.ts` for each scenario of the requirement "The slot groups of a run" in `specs/wishem/asset-trial/image-trial-run/spec.md`: two groups, a group with no `groupUsd`, a slot that the manifest does not have, a group slot that the manifest does not have with `slots` `all`, a slot in two groups, an empty group, a `groupUsd` that is not a number above 0, and a configuration of trial 1 with no groups. The tests of a missing `groupUsd` and of a slot that the manifest does not have cover steps 1 and 2 of "The test guide". Run them and verify that they fail.
- [x] 2.2 Add tests to `gateway.test.ts` for the scenarios "The limit of a group", "A slot with no group", "A run with no groups", and "The cost of a group after a restart" of `specs/wishem/asset-trial/trial-gateway/spec.md`; they cover steps 3 and 4 of "The test guide". The tests with real processes follow briefs-and-reviews.md "The steps that a person does": each wait limit at least 3 times the expected time and below the test timeout, each server and child process closed in `finally`, and 5 runs (3 plain, 2 with under-load.mjs) in the report. Add one test that a reserved price of one slot of a group counts for the next request of another slot of the group. Run them and verify that they fail.
- [x] 2.3 In `parseConfig`, read the optional `limits.groups` and `limits.groupUsd`: each group a list of one or more texts, no slot in two groups, and `groupUsd` required when there is a group. In `checkSlots`, refuse a group slot that the manifest does not have with `limits.groups names no slot of the manifest: <names>`. Check the group slots against the manifest also when `slots` is `all`. Keep `limits` of a configuration with no groups free of the two keys, so `run.json` of a trial 1 run does not change. Verify that the tests of 2.1 pass.
- [x] 2.4 In the gateway, find the group of the located slot from `facts.limits.groups`, and refuse after the slot check and before the run check when the sum of the costs of the slots of the group plus the price is more than `groupUsd`, with `The limit of the group <group> is $<groupUsd>: $<spent> is spent, and this request can cost $<price>.` Treat a `run.json` with no `groups` as no group. Verify that the tests of 2.2 and all tests of the package pass.
- [x] 2.5 In `README.md`, describe `limits.groups` and `limits.groupUsd` in "The run folder", and in "The limits" of the gateway add the group refusal in its place in the list and the rule that the cost of a group is the sum of the costs of its slots. Run Prettier on the changed files.
- [x] 2.6 Add `.changeset/2669-slot-group-limit.md` (`@thrashplay/wishem-image-trial`: minor) with one line: the gateway of a run holds an image limit for each slot group of `limits.groups`. Verify that the type check and the lint of the package pass.

## Task 3: The example configuration of image trial 2

Read: design.md D6, "Package Impact"; spec `wishem/asset-trial/image-trial-procedure` requirement "The example configuration holds no private text"; spec `wishem/asset-trial/image-trial-procedure` requirement "The README names the limits of image trial 2"

Files: `nodejs/wishem/image-trial/run-config.example.json`, `nodejs/wishem/image-trial/src/examples.test.ts`, `nodejs/wishem/image-trial/README.md`, `.changeset/2669-example-trial-2-limits.md`
Interfaces: consumes `parseConfig` with `groups`, `groupUsd`, and `modelCalls` `null` from Tasks 1 and 2.

- [x] 3.1 Change `examples.test.ts`: the limits of the example are `runUsd` 25, `slotUsd` 3, `groupUsd` 3, `minutes` 300, and `modelCalls` `null`; each slot of `limits.groups` is a slot of the manifest of the fixture (`readAssetSlots()` of `@thrashplay/wishem-trial-game`); the check of the example with a pin path passes `checkSlots` with that manifest. Run the test and verify that it fails.
- [x] 3.2 Change `run-config.example.json` to these limits, with the groups `enemy-a` (`enemy-a`, `enemy-a-2`) and `shield-block` (`shield-block`, `shield-block-2`, `shield-block-3`). Verify that all tests of `examples.test.ts` pass, also the test that the only fault with no pin is the missing `pin`.
- [x] 3.3 In "The example files" of `README.md`, name the limits of the example as the limits of image trial 2 (25 USD for the run, 3 USD for one slot group and for one slot, 300 minutes, no safety stop), and say that the operator writes the slot groups of the fixture of the trial into `limits.groups`. Run Prettier on the changed files.
- [x] 3.4 Add `.changeset/2669-example-trial-2-limits.md` (`@thrashplay/wishem-image-trial`: patch) with one line: the example run configuration holds the limits of image trial 2. Verify that the test, the type check, and the lint of the package pass.

## Workflow follow-up

- Run `pnpm exec openspec validate 2669-image-trial-2-limits`.
- Archive the change after the merge of the apply pull request.

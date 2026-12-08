# Tasks

Each implementer writes each test before its code and shows the failing run. Run each build, lint, type check, test, and bench command from the root of the worktree with `node nodejs/wishem/docs/flow-scripts/heavy.mjs`. Use no port from 4771 to 4773. Commit and push with `--no-verify`. Start no Godot test.

Order: Task 1, Task 2, Task 3.

## Task 1: The check of a scalar write and the input write-fields in the store

Read: design.md "Context", D1, D2, D4, "Interfaces", "Examples", "Tests and fixtures", "Risks / Trade-offs"; spec `wishem/core/store` "An input writes a list of field values", "A refused write refuses the whole list", "A scalar write needs no check of the whole model", "A list of writes and the byte index", "The input write-fields is in the record"

Files: `core`: `src/store.ts`, `src/validate-model.ts`, `src/index.ts` (export the types `FieldWrite` and `WriteFieldsPayload`), `src/store.test.ts`, `src/store.write-check.test.ts` (new), `src/store.hub.test.ts`, `README.md` (the table of the inputs: twenty inputs, the row of `store/write-fields`, one sentence about the check of a scalar write, and `writeFields` in the list of the functions of `storeInputs(id)`)
Interfaces: produces `FieldWrite`, `WriteFieldsPayload`, `storeInputs(id).writeFields`, and the input type `<id>/write-fields` (Task 2 and Task 3 use them).

- [x] 1.1 Write the tests of "Tests and fixtures" for Task 1 first: the scenarios of the five requirements, the comparison with the check of the whole model, and the spy on `validateModel`. Write the literal messages and paths of the refused cases from a run of the current code. Show the failing run.
- [x] 1.2 Write `checkWrite` (D1) and use it in `set-field` and `clear-field`. Then write the input `write-fields` (D2) with one working model, one copy of each changed owner, and one freeze.
- [x] 1.3 Write D4 in `validate-model.ts`. The tests of `validate-model.test.ts` pass with no change.
- [x] 1.4 Do a break check: make `checkWrite` accept a number in a `string` field with no check. The comparison test fails. Restore the code, and report the failing line. Update the README. Run build, typecheck, lint, and test of `@thrashplay/wishem-core`.

## Task 2: The wrapped store applies the writes of one input as one input

Read: design.md "Context", D2, D3, "Tests and fixtures", "Failure Modes", "The test guide"; spec `wishem/update/update-subsystem` "The wrapped store applies the writes of one input as one input"; spec `wishem/core/store` "An input writes a list of field values", "A refused write refuses the whole list"

Files: `update`: `src/write-store.ts`, `src/write-store.test.ts`, `README.md` (the sentence of the wrapped store in the section of the writes)
Interfaces: consumes `storeInputs(id).writeFields` and the input type `<id>/write-fields` of Task 1.

- [x] 2.1 Write the three scenarios of the new requirement in `write-store.test.ts` first, with a spy store. Show the failing run.
- [x] 2.2 Change `createWritesStore` (D3). Keep `writeInput` exported. Do not change the write session.
- [x] 2.3 Run the tests of `update` with no change of another test: the faults (`fault.test.ts`), the order of the writes, the writes through a reference, and the replays. Run step 1 of the test guide, then step 3, and report the three lines. Update the README. Run build, typecheck, lint, and test of `@thrashplay/wishem-update`.

## Task 3: The batch through the link, the run of the bench, and the documents

Read: design.md D5, "Tests and fixtures", "The test guide", "Package Impact"; spec `wishem/core/store` "An input writes a list of field values", "A refused write refuses the whole list", "The input write-fields is in the record"

Files: `bench`: `src/write-fields.test.ts` (new); `nodejs/wishem/docs/milestones/smooth-motion-measurement.md` (written by `bench:report`, never by hand; when #1556 merges first, merge `main` and run the bench again); `nodejs/wishem/docs/concepts.md` (the item "The cost of a tick")
Interfaces: consumes Task 1 and Task 2.

- [x] 3.1 Write `src/write-fields.test.ts` (step 4 of the test guide as a program, with the margin rule). Show a failing run: remove `write-fields` from the operations of the store, run the test, and restore the code. Run it 5 times (3 plain, 2 with `under-load.mjs`), and report the 5 result lines.
- [x] 3.2 Do the steps 1, 2, and 4 of the test guide, and report the output lines.
- [x] 3.3 Delete the folder `.results` of the bench. Run the 9 cases and `bench:report` (step 5), one command for each case. When a 95th percentile is from 75 % to 125 % of its limit, run that case two more times, as the bench README says. Report the limit lines and the held work lines.
- [x] 3.4 Make the change of D5 in `docs/concepts.md`. Read the report: it holds no host name and no path. Run build, typecheck, lint, and test of `@thrashplay/wishem-bench` and `@thrashplay/wishem-docs-check`.

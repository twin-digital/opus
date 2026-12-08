# Tasks

Each implementer writes each test before its code and shows the failing run. Run each build, lint, type check, test, and bench command from the root of the worktree with `node nodejs/wishem/docs/flow-scripts/heavy.mjs`. Use no port from 4771 to 4773. Commit and push with `--no-verify`. Start no Godot test.

Order: Task 1, Task 2, Task 3.

## Task 1: The check of a scalar write and the input write-fields in the store

Read: design.md "Context", "The profile of one tick", D1, D2, D4, "Interfaces", "Examples", "Tests and fixtures", "Risks / Trade-offs"; spec `wishem/core/store` "An input writes a list of field values", "A scalar write needs no check of the whole model", "A list of writes and the byte index", "The input write-fields is in the record"

Files: `core`: `src/store.ts`, `src/validate-model.ts`, `src/index.ts` (only when the new types need an export line), `src/store.test.ts`, `src/store.write-check.test.ts` (new), `src/store.hub.test.ts`, `README.md` (the table of the inputs: twenty inputs, the row of `store/write-fields`, and one sentence about the check of a scalar write)
Interfaces: produces `FieldWrite`, `WriteFieldsPayload`, `storeInputs(id).writeFields`, and the input type `<id>/write-fields` (Task 2 and Task 3 use them).

- [ ] 1.1 Write the tests of "Tests and fixtures" for Task 1 first: the scenarios of the four requirements, the comparison with the check of the whole model, and the spy on `validateModel`. Write the literal messages and paths of the refused cases from a run of the current code. Show the failing run.
- [ ] 1.2 Write `checkWrite` (D1) and use it in `set-field` and `clear-field`. Then write the input `write-fields` (D2) with one working model, one copy of each changed owner, and one freeze.
- [ ] 1.3 Write D4 in `validate-model.ts`. The tests of `validate-model.test.ts` pass with no change.
- [ ] 1.4 Do a break check: make `checkWrite` accept a number in a `string` field with no check. The comparison test fails. Restore the code, and report the failing line. Update the README. Run build, typecheck, lint, and test of `@thrashplay/wishem-core`.

## Task 2: The wrapped store applies the writes of one input as one input

Read: design.md "Context", D2, D3, "Tests and fixtures", "Failure Modes"; spec `wishem/update/update-subsystem` "The update subsystem and the wrapped store can be made one by one"; spec `wishem/core/store` "An input writes a list of field values"

Files: `update`: `src/write-store.ts`, `src/write-store.test.ts`, `README.md` (the sentence of the wrapped store in the section of the writes)
Interfaces: consumes `storeInputs(id).writeFields` and the input type `<id>/write-fields` of Task 1.

- [ ] 2.1 Write the three new scenarios of the modified requirement in `write-store.test.ts` first, with a spy store. Show the failing run.
- [ ] 2.2 Change `createWritesStore` (D3). Keep `writeInput` exported. Do not change the write session.
- [ ] 2.3 Run the tests of `update` with no change of another test: the faults (`fault.test.ts`), the order of the writes, the writes through a reference, and the replays. Do step 3 of the test guide and report the three lines. Update the README. Run build, typecheck, lint, and test of `@thrashplay/wishem-update`.

## Task 3: The batch through the link, the run of the bench, and the documents

Read: design.md "The profile of one tick", D5, "Tests and fixtures", "The test guide", "Package Impact"; spec `wishem/core/store` "An input writes a list of field values", "The input write-fields is in the record"

Files: `bench`: `src/write-fields.test.ts` (new); `nodejs/wishem/docs/milestones/smooth-motion-measurement.md` (written by `bench:report`, never by hand; when #1556 merges first, merge `main` and run the bench again); `nodejs/wishem/docs/concepts.md` (the item "The cost of a tick")
Interfaces: consumes Task 1 and Task 2.

- [ ] 3.1 Write `src/write-fields.test.ts` (step 4 of the test guide as a program, with the margin rule). Show a failing run: remove `write-fields` from the operations of the store, run the test, and restore the code. Run it 5 times (3 plain, 2 with `under-load.mjs`), and report the 5 result lines.
- [ ] 3.2 Do the steps 1, 2, and 4 of the test guide, and report the output lines.
- [ ] 3.3 Delete the folder `.results` of the bench. Run the 9 cases and `bench:report` (step 5), one command for each case. When a 95th percentile is from 75 % to 125 % of its limit, run that case two more times, as the bench README says. Report the limit lines and the held work lines.
- [ ] 3.4 Add the sentence of D5 to `docs/concepts.md`. Read the report: it holds no host name and no path. Run build, typecheck, lint, and test of `@thrashplay/wishem-bench` and `@thrashplay/wishem-docs-check`.

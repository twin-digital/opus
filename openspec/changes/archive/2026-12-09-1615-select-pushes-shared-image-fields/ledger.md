# Ledger

## Plan review (draft PR #1630)

- Ruling: R1 (F1): accepted. An item with no usable candidate image or field pushes only `bytes`, and the target keeps its other fields. #1633 adds the clear of a field by a task result.
- Ruling: R2 (F2): accepted. The task context of `run-task.ts` gets `assetComponent`. Task 1 holds the code, the docs, and the failing test. `wishem-update` is minor.
- Ruling: R3 (F3): accepted. D1 records the rejected byte index.
- Ruling: R4 (F4): accepted. The shared field of the example is `prompt`, not the picture size. The ruling names the type `text`. The model has no such type, so the plan uses `string`.
- Ruling: R5 (F5): accepted. The select step uses the candidate image only when its `bytes` is the image of the item.
- Ruling: R6 (F6): accepted. The context of a handler and of a task has the lookup, with one test for each path.
- Ruling: R7 (F7): accepted. R2 does it.
- Ruling: R8: the shared field `prompt` has the type `string`.
- Ruling: R9: the case of a candidate with other bytes is a step of the automated workbench test, not a guide-check fixture.
- Ruling: R10: the time sum counts each field write of the test guide; the sum is 318 s, under 360 s.

## Apply

- Merged the remote plan rulings into the local branch before Task 1.
- Task 1: complete (commits a582460..c626caa, review clean, 3 Minor). T1-M1 to T1-M3 go to the implementer of Task 2.
- Note: `wishem-command` depends on `scripts` and is not in "Package Impact". Changeset `1615-01` has it as patch.
- Ruling: R11: the delta scenario "A batch of 1 gives the result of Image generation" gets the name "Two generations" of `main` (#1611), because `openspec validate` refuses a MODIFIED block that drops a scenario. The text does not change. If wrong, one heading changes.
- Task 2: complete (commits 6320c76..6b12d5b, review clean, 3 Minor). Box 2.3 closes with Task 3: `start.generators.guide.test.ts` fails until 3.1.
- T2-M1 and T2-M2 wait for a follow-up issue of the lead agent. T2-M3 goes to the implementer of Task 3.
- Task 3: complete (commits 3524f72..0387e66, review clean, 3 Minor text faults fixed in `0387e66`). Box 2.3 is closed.
- The tasks are done. Open: the gate, the final review, the archive, and the finish. Node.js 24: not run, not installed.

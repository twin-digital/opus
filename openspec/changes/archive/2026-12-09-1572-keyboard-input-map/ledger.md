# Ledger of #1572

Plan review of 7a1d433a8 (2026-12-08): approve after one fix round. One plan fix commit. No second plan review.

- Ruling: R3. I1, I2, and I3 are accepted. The delta modifies "The stage keeps the full game reachable". The e2e mode `--input-map` uses the scripted adapter. The test guide joins an agent write, a hand edit, and a stop and a start. The design names #1602 and #1603. Task 4 merges `main` first.
- Ruling: R4. M1 to M8 are accepted. M3: the MODIFIED "The stage frame" holds the full text of the frame that takes the keys. M5: `state.json` of a model folder holds no time, so D12 gives the step and the `running` value as values of the product construct.
- Ruling: R5. The names are neutral (`PlayerInputOptions`, `attachPlayerInput`, `usePlayerInput`, `src/player-input.ts`, "player input subsystem"). `actionValues` takes an `InputState`.

Review of Task 1 (2026-12-08).

- Ruling: R1 of Task 1. A value name is in one action only. The later action gets `The value name "<value>" is in more than one action.` at `actions.<later action>`.
- Ruling: R2 of Task 1. `"actions": {}` is refused with `The input map has no action.` at `actions`. The diagram stays `1..*`.
- Ruling: R3 of Task 1. A file with a name that is not valid owns no component type. The `CLAUDE.md` line (T1-M3) is not done: the owner must permit that edit.

## Tasks

- Task 1: closed. Implemented in `5118679f2`, corrected in `76b2b9b7e`, and the re-review approved the corrections.
- Stop: plan fault T1-I2. D10 and Task 4 give no rule for the name of an input map in `checkInputMap` and `writeInputMap`. The lead decides it, and T1-M4 (D9 and Task 7) with it.
- Next after the ruling: Task 2. Tasks 2 to 7 are not started. Tasks 2 and 3 do not depend on the ruling.

Rulings on the stop (2026-12-08). The design, the specs, and the tasks hold them.

- Ruling: R1 of the re-review of Task 1 (T1-I2). `readInputMap`, `checkInputMap`, and `writeInputMap` refuse a name that does not match `^[A-Za-z][A-Za-z0-9]*$`, before each check group. The second map check counts only maps whose name matches that rule.
- Ruling: R2 of the re-review of Task 1 (T1-M4). `buildProduct` takes the problems of `collectInputMaps`, then checks the component type of each map against the model.
- Ruling: R3 of the re-review of Task 1 is one line of the design of #1573, on its branch. It is not work of this change.
- Task 2: closed. Implemented in `93d72524e`, corrected in `349e79853`, and the re-review approved the corrections. T2-M1 and T2-M2 are open design points of D6 for the lead.
- Note for Task 6 and Task 7: `usePlayerInput` needs a stable `maps` list, else it restarts and sends the released values.
- Task 3: closed. Implemented in `3cdab65ea`, corrected in `2abed44c1`, and the re-review approved the corrections.
- Merged `main` after #1581 (`5cadbc063`): typecheck, lint, and test of `renderer-react`, `sample-product`, and their dependents passed.
- Task 4: not closed. Implemented in `ba6c7e650`, corrected in `f59102dd7`, and the re-review approved the corrections. T4-I2 is open.
- Stop: design choice T4-I2. D10 gives no rule for a hand edit of the map during the check of `writeInputMap`. The lead decides it, and T4-M1, T4-M2, and T4-M10 with it.
- Open for the lead: T4-M4, T4-M6, T4-M7, T4-M8, and T4-M9. The Task 5 prompt test must assert the rule sentence of D11, because the tool names are in `prompt/system.md`.
- Next after the ruling: close Task 4, then Task 5. Tasks 5 to 7 are not started.

Rulings on the stop at Task 4 (2026-12-08). The design, the specs, and the tasks hold them.

- Ruling: R1 (T4-I2). `writeInputMap` refuses the write when the map file changed while the check ran. Fix in code.
- Ruling: R2 (T4-M1). `writeInputMap` refuses a path that the disk has and the state does not have. Fix in code.
- Ruling: R3 (T4-M2). `writeInputMap` refuses a name that differs only in case from an input map. Fix in code.
- Ruling: R4 (T4-M10). Closed by plan text: D10 states that a change of the script or the model during the check does not stop the write.
- Ruling: R5 (T4-M4). The two tools give at most 50 problems and `more`. Fix in code.
- Ruling: R6 (T4-M6). D4 and the "Interfaces" line of Task 4 are correct now. D10 rule 3 and the code stay.
- Ruling: R7 (T4-M7). With no object literal, a union gives only the names that each member requires. Fix in code.
- Ruling: R8 (T4-M8). Closed by plan text. The rule of the code stays. The guide text comes with Task 5.
- Ruling: R9 (T4-M9). Closed by plan text: only the object literal counts.
- Ruling: R10 (T2-M1). A keyup of a held key always releases it. Fix in code before Task 5.
- Ruling: R11 (T2-M2). A keydown with Ctrl or Meta is not taken, except a Control key. Fix in code before Task 5.
- Ruling: R12. The Task 5 prompt test asserts the full rule sentence of D11.
- Task 2: closed again. R10 and R11 are in `9cb8378aa`, and the re-review approved them. T2-M7 (AltGr) is open for the lead.
- Task 4: closed. The rulings are in `19c7d7be4`, the test corrections are in `2cfb9fca3`, and the re-review approved them. T4-M12 and T4-M13 are open for the lead.
- Task 5: closed. Implemented in `c70e27869`, text corrections in `5965d193d` (text only, no re-review).
- Task 6: not closed. Implemented in `8ebf97605` to `ada581184`. Boxes 6.1 to 6.4 are checked. Not reviewed.
- Stop: exit code 124. The full project `style-guide` of `test:ui` does not fit in one run of `heavy.mjs` (`--shard` does not split one spec file without `--fully-parallel`). The locks at that time were of other sessions.
- Next: run the rest of `style-guide` in shards, as `check-change.mjs` does, and the projects `script-waits`, `code`, `order`, `refs`, `refs-write`, `refs-play`, and `refs-fault`. Then check box 6.5, review Task 6, and do Task 7.
- The lead: exit code 75 or 124 of `heavy.mjs` is not a stop. Split the command or retry.
- Task 6: closed. `test:ui` of `workbench-app` passed in parts (`834f43f05`). The review correction is in `883c54aae`, and the re-review approved it.
- Merged `main` (`3706d8ee8`) with conflicts in `StageFrame.tsx` and two baselines. The delta of `component-catalog` uses the word "Stopped" of `main`. The review of the integration had no finding.
- Task 7: not closed. Implemented in `1022d3e11` to `6c6e7c55a`. The review approved the code (6 Minor findings). Boxes 7.1 to 7.3 are checked.
- Blocked: the GitHub credentials are stalled and `docker info` fails. Not run: `page`, `images`, `start`, and `godot` of `test:ui` of `product-build`.
- Next: run these, check box 7.4, and push. Then the gate runner and the final review.
- To confirm in the final review: the builder gives `The component type <id> does not exist.` for an unknown component type.
- Gate (2026-12-08): merged `main` (`bfb9f3992`). The conflicts needed no design decision. The tool list has thirty tools, and `playwright.config.ts` has thirty-five projects. Steps 1 to 16 of the test guide pass.
- Gate fix: `tests/input-map.guide.spec.ts` opens its links with `openTestLink`, which `src/e2e-link-ids.test.ts` of `main` requires (`af2daadae`). The project `input-map` passed 5 runs, 2 of them under load.

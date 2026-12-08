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

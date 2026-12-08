# Ledger

Plan. Branch 1569-agent-reads-live-game. One fix round after the plan review.

- Ruling: R1 (I1, I2, I3, I5): accept the corrections of the review. Remove the held play-test from the guide test. The Task 1 agent test covers the scenario, and `WorkbenchOptions` gets no new member.
- Ruling: R2 (I4): `readGame` reports `waiting` in Task 1, and the apply of #1569 starts only after #1581 merges.
- Ruling: R3 (M1, M2, M3): all three Minor findings go into the fix round.
- Next: start the apply after #1581 merges, and rebase the branch on `main` first.
- Merged `origin/main` (#1581). The plan fits the code.
- Task 1: done (8ddcd71d). Review: 0 Critical, 0 Important, 3 Minor (triage.md).
- Next: Task 2. Its first commit fixes T1-M3. Set the option `game` only when a manager exists (step 2.2).
- Task 2: done (a94bd6b6, 754b34e6, 57776505). Fixes 06f2d003 and eb3b000e (T2-M2 also changes design.md step 3). Re-review: all 6 fixed, 1 new Minor (T2-M4).
- Next: the gate runner, then the final review. The owner must see the images of the workbench process component diagram.
- Ruling: R1 (M1): fix in the final fix wave, with no follow-up issue. A failed `play` with a message gives the message with no end period. A failed `play` with no message gives the "does not run" error.
- Ruling: R2 (M2): ask the owner in a Question issue before an edit of `nodejs/wishem/CLAUDE.md`. The edit does not block the merge.
- Ruling: R3 (M3): no fix and no follow-up issue. If the owner asks for a layout change, make a follow-up issue in `[WSH] R1 Tech Debt`.
- Ruling: R4 (M4): no action. The break-test record holds the limit of the tests.
- Ruling: R5 (M5): make a Task issue for `review-gate.mjs`. Until it merges, each final review and re-review that runs the gate gives `--guide <path>`.

## Break-test record

The one-state tests find an await between two reads. They cannot find a second synchronous game.read(). The structure of read-game.ts holds D3.

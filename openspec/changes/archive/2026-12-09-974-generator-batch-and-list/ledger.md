# Ledger

## Plan review (commit 869b5fa95)

- Ruling: R1: accept I1 to I5 in one plan fix round. I2 keeps the #954 push sentence as the rule of the push of one image (follow-up #1615). I3 adds the dropped items, the `generate` after a hand edit, and the stop and start — with each gap the implementer guesses a value or the gate runner fails a correct product — one more plan fix if wrong.
- Ruling: R2: M1, M2, M3, M5, M6, and the link condition of M4 go into the same fix round. M7 is a task of the lead — the implementer or the gate runner needs each text change — a text edit if wrong.
- Ruling: R3: the lead sends the I4 correction to #1258. The field of the product image is `bytes`, so #975 changes its plan and #974 does not — `attach.ts` prints a line for each write into the product, and `main` uses `bytes` — a small text fix of the other plan if wrong.

## Apply

- Task 1: done (44510f568, text fix dad8c24b0, no re-review: text only). Review: `.superpowers/T1-review.txt`.
- Task 2: done (2cfb03e0b), approved with 2 Minor. Review: `.superpowers/T2-review.txt`. Task 3 closes both.
- Task 3: done (49b0ba860, test fix e1ada8629, re-review 0 findings). Reviews: `.superpowers/T3-review.txt`, `.superpowers/T3b-review.txt`. The limits table of the design now matches the test (286 s).
- All tasks are done. Next (lead): break-test, gate runner, final review. The page observations of the test guide were not made (no browser); `test:ui` was not run.
- Note: the verify of 1.3 ran for `@thrashplay/wishem-agent` only. The topic tests of `workbench-app` need Task 2, so `...agent` cannot pass after Task 1.
- Plan text fix: the delta of `wishem/agent/guide` omitted the scenario `Two generations` of `main` (#1258). The scenario of the batch of 1 now has that name.
- Open for the lead: `image-filters.md` (#975) uses `image` for the requirement of a select step, and says that the generator reads the list with `ref`. It is not a file of this change.

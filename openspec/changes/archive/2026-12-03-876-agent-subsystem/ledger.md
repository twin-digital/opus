# Ledger of 876-agent-subsystem

Branch: 876-agent-subsystem. Base head 2fb957d0. origin/main had no new commit at start (2026-12-03).

| Task | State                 | Commit   | Notes                                                     |
| ---- | --------------------- | -------- | --------------------------------------------------------- |
| 1    | done (0C 0I 3M)       | see log  | pushed                                                    |
| 2    | done (0C 5I fixed 4M) | 7f73de4f | re-review clean; T2-review, T2-rereview                   |
| 3    | done (0C 4I fixed 6M) | ed5df51a | two fix rounds; T3-review, T3-rereview, T3-rereview2      |
| 4    | done (0C 4I fixed 5M) | f4f90956 | step 7 not run (blocked by #1197); T4-review, T4-rereview |

Rulings on the final review (6f5f1118):

- Ruling: G1 (F-I1): accepted. `reconcile()` recounts changes from the live inputs; unit test and spec scenario added.
- Ruling: G2 (F-I2): accepted. The design names "ended = state Z or PF_EXITING"; one test each for Z, PF_EXITING, and live; the guide test uses the same check.
- Ruling: G3 (F-M1, F-M2): accepted. The wording and the places of the review apply.
- Ruling: G4 (F-M3): accepted. The reaper test runs the source or builds the file first; a break of the source fails the test.
- Ruling: G5 (F-M4): accepted. The real stream of step 7 is a fixture with fixed fake values for account data; the verified points and the 5 built-in plugins of `init` (known limit, `--restricted` stays) are in design-record.
- Ruling: G6 (F-M5): accepted. docs-check is in the changeset.
- Ruling: G7 (F-M6): no change in the branch. The lead re-runs CI; a repeat failure gets a flaky-test issue.
- Ruling: G8 (F-M7): accepted. A stop before the start of the wish is kept and ends the wish at start; test added.
- Ruling: G9 (F-M8): deferred to #1175 (a person checked it: exit code 0, no process left).
- Ruling: G10: prettier --write on `ledger.md` and `triage.md`.
- Ruling: G11: the long requirement "A rewind stops the running wish and keeps the part true" of the delta spec `wishem/agent/agent-subsystem` is two requirements, "A rewind stops the running wish" and "A rewind keeps the part true". No rule dropped.

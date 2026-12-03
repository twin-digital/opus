# Ledger #968

Branch 968-two-workspaces. Plan head 1c27808a. Draft PR #1195. Main (with #1015) merged at c71efc69.

| Task | State | Notes |
| ---- | ----- | ----- |
| 1 | done, reviewed (2 Minor, fixed or deferred) | commits ec724167..d2263936 |
| 2 | done, reviewed (3 fix rounds, T2-I4 fixed d476fdd5, re-reviewed) | diagram lane of the code check moved to Task 3 (3.5) |
| 3 | implemented 1c5f5d40, reviewed, STOPPED | T3-C1 Critical (a specifier noise/../../../workbench/... reads the other side and files outside the root); T3-I1, T3-I2 open |
| 4 | open | |

Deferred (follow-up #1175): T1-M1, T2-M1, T2-M3, T2-M5, T2-M6, T3-M1.

## Stop: T3-C1

`packageNameOf` gives the name before the first `/`, and the host resolves the full specifier, so `..` segments after the name leave the package. Report: `.superpowers/t3-review.txt` (not committed). Fix ideas for the lead: refuse a specifier whose subpath has a `..`, an absolute, or an empty segment (rule), and make the host refuse a resolution outside the real package folder. Then T3-I1 and T3-I2 (tests), re-review, then Task 4. Task 4 not started.

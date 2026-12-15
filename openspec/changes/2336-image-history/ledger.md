# Ledger of 2336-image-history

Plan check against main: fits (readPipeline of 2332 exists; no `ensure` in host-nodejs yet).

| Task | State                                                        | Commit                             |
| ---- | ------------------------------------------------------------ | ---------------------------------- |
| T1   | done (review + text-only fix)                                | 0272c5f39                          |
| T2   | done (review, fix, re-review)                                | 43cf9bc31, 85307f56e               |
| T3   | done (review, fix, re-review)                                | d74472d77..a552103ca, 9db691102    |
| T4   | done (review, 2 fix rounds, re-review)                       | a8a4a9cb2, b0beb93d0, 4842d82dc    |
| T5   | done (review, fix, re-review)                                | see git log (T5 commit, T5-I1 fix) |
| T6   | committed 65e843c2e; T6-I1..I6 fixed (fixer), re-review open | 65e843c2e, see git log (T6 fix)    |

Next: Task 6 review findings (ruling on T6-I2), then Task 7. Open: workbench-app not fully run (start.test needs product-build dist); Plan.ensure and copyToProduct optional until Task 5; T3-M2.

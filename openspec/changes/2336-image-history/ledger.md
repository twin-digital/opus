# Ledger of 2336-image-history

Plan check against main: fits (readPipeline of 2332 exists; no `ensure` in host-nodejs yet).

| Task            | State                                                                                                            | Commit                             |
| --------------- | ---------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| T1              | done (review + text-only fix)                                                                                    | 0272c5f39                          |
| T2              | done (review, fix, re-review)                                                                                    | 43cf9bc31, 85307f56e               |
| T3              | done (review, fix, re-review)                                                                                    | d74472d77..a552103ca, 9db691102    |
| T4              | done (review, 2 fix rounds, re-review)                                                                           | a8a4a9cb2, b0beb93d0, 4842d82dc    |
| T5              | done (review, fix, re-review)                                                                                    | see git log (T5 commit, T5-I1 fix) |
| T6              | done (review, fix, re-review 0 findings)                                                                         | 65e843c2e, 1d5c8e010               |
| T7              | done (review 0 findings)                                                                                         | bc70db3a0                          |
| Gate fix        | done (the stage helpers of image-tab and generate ignore the item Earlier states; step 9 of image-tab covers it) | this commit                        |
| Final fix FR-I1 | done (the dialogs of the garbage collect plan again from the current state at the confirmation; 3 tests)         | this commit                        |

Next: tasks done; the lead agent runs the break-test, the gate, and the final review. Open: workbench-app not fully run (start.test needs product-build dist); T3-M2.

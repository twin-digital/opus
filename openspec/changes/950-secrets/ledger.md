# Ledger (#950, sublead run 4)

Branch 950-secrets. No new commit on origin/main (merged up to 067484d0).

| Task | State                                                                         |
| ---- | ----------------------------------------------------------------------------- |
| 1    | reviewed, 0 C/I, 1 M rejected                                                 |
| 2    | reviewed and re-reviewed; 0 open                                              |
| 3    | D4 applied (guide starts with `--product`); reviewed: T3-C1, T3-I1 open; STOP |

Stop (run 4): T3-C1 is Critical (stray `src/views/AppBar.view.gen.ts` in 78d9d786; fix: restore from 78d9d786~1). T3-I1 is a plan decision (the error text of D8 is in the docs, but the code comes with #1272). Seven Minor findings are deferred. Review: `.superpowers/T3-review.txt`.

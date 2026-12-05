T1-I1 | I | sum of test waits not below test timeout | fixed | waits shortened, timeout 40 s, re-review clean
T1-I2 | I | fourteen single-line doc comments | fixed | all multi-line, re-review clean
T1-M1 | M | render.mjs cardW 176 to 190 for long name | rejected | plan fault, acceptable, reported to lead as deviation
T1-M2 | M | log write failure crashes the bin | fixed | defined message and exit 1, real-process test
T1-M3 | M | empty body logged as null | fixed | logged as empty text, test added
T2-I1 | I | fetch limit longer than test timeout | fixed | limit 10 s, timeout 30 s, re-review clean
T2-I2 | I | child wrote two files in shared scratchpad | escalated | write already done, cannot be undone, lead must check
T2-M1 | M | three single-line doc comments in new test | fixed | multi-line, re-review clean
T2-M2 | M | 422 detail list stated without not verified mark | fixed | mark added, re-review clean
T2-M3 | M | usage both present and optional in topic | fixed | text made consistent, re-review clean

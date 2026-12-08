T1-M1 | M | D1 text about rejected calls contradicts D2 and spec | fixed | text-only fix of design.md D1
T1-M2 | M | notes value that is not an object gives no error | fixed | ruling R2: notes that is not a plain object gives a TypeError
T2-I1 | I | architecture document gives the cache to the wrong process | fixed | text-only fix a7d0d03a2
T2-M1 | M | secret guard does not check the images counts | fixed | ruling R3: the secret guard checks images
T3-I1 | I | topic says a panel shows a failed task, none does | fixed | 35fb76ab, re-reviewed; lead told of D4 mismatch
T3-I2 | I | several spec scenario clauses have no failing test | fixed | 35fb76ab, re-reviewed
T3-M1 | M | topic omits that other PNG formats pass unchanged | fixed | 35fb76ab, re-reviewed
T3-M2 | M | summary says each step uses eachImage | fixed | 35fb76ab, re-reviewed
T3-M3 | M | three empty-list requirement clauses have no failing test | fixed | ruling R4: three text checks, break check seen
T4-M1 | M | report plain runs are not all in heavy log | fixed | reviewer added 2 plain passes; the log has 3
I1 | I | delta spec of the guide has no MODIFIED requirement for the topic list | fixed | ruling R1, 3b8a88eb4
I2 | I | main is not merged, 6 files conflict | fixed | ruling R2, d76530229
M1 | M | design.md other work is old; context list of tasks has no eachImage | fixed | ruling R3, 3b8a88eb4
M2 | M | topic image-filters does not point to the topic generators | fixed | ruling R4, c423f4024 and 3b2eb5fb2
M3 | M | ledger lines are missing | accepted | ruling R5: the lead agent writes the ledger lines
M4 | M | page has no product panel with no --product | accepted | ruling R6: intended behavior
M5 | M | review-gate.mjs fails outside the gate worktree | accepted | ruling R7: fault of the gate tool

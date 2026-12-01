T1-M1 | M | generators parse the sidecar JSON a second time | deferred | follow-up: low value, behavior equal
T1-M2 | M | dead text undefined branch in generateScriptTypes | deferred | follow-up: defensive guard, no effect
T1-M3 | M | no new test of the generator no-definition warning | deferred | follow-up: existing generator tests unchanged and pass
T2-I1 | I | findNoCheck flags any comment that mentions ts-nocheck | fixed | exact line match like TypeScript, 64ffc901
T2-I2 | I | no-absolute-path test cannot fail | fixed | new test names a path, fails with cleanMessage bypassed, 64ffc901
T2-M1 | M | no test refuses import x = require of a file | fixed | TS1294 test and exact load comparison, 64ffc901
T3-I1 | I | probe refuses class component with no wishem | fixed | class adapted to function of its props, 5219ece6, re-review closed
T3-I2 | I | D10 puts @types in dependencies but lint:deps fails | escalated | lead: the types stay in devDependencies and the archive names them (D10, task 7.1)
T3-M1 | M | pixi sidecar passes props through, no test | deferred | follow-up
T3-M2 | M | view-test-support.ts built into dist | deferred | follow-up
T3-M3 | M | optional wishem refused, D5 text silent | deferred | follow-up with the D5 text update
T4-I1 | I | fork-kill test does not discriminate, no break proof | escalated | lead ruling: 4.5 sends a check of union before the kill, so the worker holds the process; sublead 3 fixes
T4-I2 | I | 4.4 time2 never aborts, only SIGABRT mutation proves it | escalated | lead ruling: 4.4 gets a case with a real SIGABRT, and its failing run; sublead 3 fixes
T4-I3 | I | files error kills the process, design silent | escalated | lead ruling: the kill stays, D2 says it; no code change
T4-M1 | M | /proc polls in the fork test and checker.child | deferred | follow-up: no event exists for a grandchild process
T4-M2 | M | listOthers runs before the time timer starts | deferred | follow-up: D2 says the timer starts at check
T4-M3 | M | tasks.md files list lacks messages.ts and limit-cases.ts | fixed | the lead added the two files to the list of Task 4

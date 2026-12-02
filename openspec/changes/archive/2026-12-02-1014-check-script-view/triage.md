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
T4-I1 | I | fork-kill test does not discriminate, no break proof | fixed | lead ruling 2: outcome test, fails with the three guards removed (c7c19b6b), re-review closed
T4-I2 | I | 4.4 time2 never aborts, only SIGABRT mutation proves it | fixed | real SIGABRT case added, c7c19b6b, re-review closed
T4-I3 | I | files error kills the process, design silent | escalated | lead ruling: the kill stays, D2 says it; no code change
T4-M1 | M | /proc polls in the fork test and checker.child | deferred | follow-up: no event exists for a grandchild process
T4-M2 | M | listOthers runs before the time timer starts | deferred | follow-up: D2 says the timer starts at check
T4-M3 | M | tasks.md files list lacks messages.ts and limit-cases.ts | fixed | the lead added the two files to the list of Task 4
T4-M4 | M | one inline comment in checker.child.ts is far over one line | deferred | follow-up: no effect on behavior
T5-I1 | I | README says a reaper kills the code check process | fixed | row rewritten (disconnect, worker thread), text only, 5d33c4a7
T5-M1 | M | test of --views of another folder cannot tell root from no root | deferred | follow-up: other tests prove importRoot
T5-M2 | M | check-code.ts SIDECAR_LIMIT duplicates MAX_SIDECAR_BYTES | deferred | follow-up: equal values
T5-M3 | M | default checker of toolContext is never closed | deferred | follow-up: no process starts before the first check
T6-I1 | I | guide teaches .gen.ts as import path of generated types | fixed | guide says .gen.js like the product, text only, 777436a6
T6-M1 | M | missing comma in the agent entry of CLAUDE.md | fixed | comma added, 777436a6
T6-M2 | M | plan names CLAUDE.md of agent, file does not exist | deferred | follow-up: plan text fix, the entry in nodejs/wishem/CLAUDE.md changed
T6-M3 | M | no guide example imports a generated file | deferred | follow-up: statement not proven by a test
T6-M4 | M | scripts folder wording differs between two guide files | fixed | both say can have, 777436a6
T7-I1 | I | docs-check test changed with no changeset and no Package Impact row | fixed | changeset 1014-08 (patch docs-check) and design row, by the sublead
T7-M1 | M | main install figures use the branch archive with the type packages removed | deferred | follow-up: the method is stated in the report

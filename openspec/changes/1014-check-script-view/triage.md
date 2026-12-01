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

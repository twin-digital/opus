T1-M1 | M | generators parse the sidecar JSON a second time | deferred | follow-up: low value, behavior equal
T1-M2 | M | dead text undefined branch in generateScriptTypes | deferred | follow-up: defensive guard, no effect
T1-M3 | M | no new test of the generator no-definition warning | deferred | follow-up: existing generator tests unchanged and pass
T2-I1 | I | findNoCheck flags any comment that mentions ts-nocheck | fixed | exact line match like TypeScript, 64ffc901
T2-I2 | I | no-absolute-path test cannot fail | fixed | new test names a path, fails with cleanMessage bypassed, 64ffc901
T2-M1 | M | no test refuses import x = require of a file | fixed | TS1294 test and exact load comparison, 64ffc901

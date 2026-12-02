T1-I1 | I | rewind tests could not fail under the in-place break | fixed | second first file removed by last input; 5 tests fail under the break; re-review clean
T1-M1 | M | name limit of 128 counts code points, not pinned by a test | deferred | follow-up: the unit (code points or bytes) is for the lead to decide
T1-M2 | M | one-line doc comments in code.ts | fixed | all made multi-line; re-review clean
T2-I1 | I | boundary test used an invalid second helper name | fixed | valid pair a.js and a.json; fails under the break; re-review clean
T2-I2 | I | no test for a sidecar with no code file | fixed | test added, fails under a break; re-review clean
T2-M1 | M | one-line doc comments | fixed | all made multi-line; re-review clean
T2-M2 | M | invisible BOM literal in a test | fixed | written as ﻿; re-review clean
T2-M3 | M | readScriptDigests reads code files of a folder with no script | deferred | follow-up: spec gap in D3 and script-contract, for the lead to decide

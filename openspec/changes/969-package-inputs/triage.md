T1-M1 | M | design.md state diagram says running to running, spec says pending | deferred | follow-up: lead fixes the diagram text at the plan fix
T2-M1 | M | no test fails without name, side, or manifest-shape check | fixed | 14 tests added, each check removed and seen to fail
T2-M2 | M | storage copies a hand edit to replaced outside a rewind, not in spec | escalated | spec gap 4 for the lead to decide
T2-M3 | M | single-line doc comments in package-storage.ts | fixed | converted to multi-line
T2-M4 | M | PACKAGE_STORAGE_WAIT_MS can exceed the test timeout | fixed | clamp to 30 s
T2-M5 | M | empty lines inside converted doc comments | fixed | lines removed
T2-I1 | I | the clamp accepts a negative value | fixed | positive finite only; lead read the diff, no re-review

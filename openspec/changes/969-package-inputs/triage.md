T1-M1 | M | design.md state diagram says running to running, spec says pending | fixed | ruling A4: lead ordered the diagram fix, done by sublead 2
T2-M1 | M | no test fails without name, side, or manifest-shape check | fixed | 14 tests added, each check removed and seen to fail
T2-M2 | M | storage copies a hand edit to replaced outside a rewind, not in spec | fixed | ruling A2: spec requirement and 2 tests added
T2-M3 | M | single-line doc comments in package-storage.ts | fixed | converted to multi-line
T2-M4 | M | PACKAGE_STORAGE_WAIT_MS can exceed the test timeout | fixed | clamp to 30 s
T2-M5 | M | empty lines inside converted doc comments | fixed | lines removed
T2-I1 | I | the clamp accepts a negative value | fixed | positive finite only; lead read the diff, no re-review
T3-M1 | M | no spec text for a stopped install message | fixed | ruling A3: spec sentence, scenario and exact-text tests added
T3-M2 | M | no test for a link found at start that must not stop the workbench | deferred | follow-up (lead files the issue)
T3-M3 | M | architecture README says Packages tool exists before Task 5 | deferred | follow-up: Tasks 5 and 6 add the code
T3-M4 | M | fatal not-resolved test uses one setImmediate tick | deferred | follow-up (lead files the issue)
T3-M5 | M | no test of the run-phase limit message through projectPackages | deferred | follow-up (lead files the issue)
T4-M1 | M | package-file scenarios tested only at unit level, no hub test | deferred | follow-up (lead files the issue)
T4-M2 | M | doc comment of laterChanges omits package changes | fixed | text-only fix, lead reads the diff
T4-M3 | M | no agent tool sends packages/add so a wish cannot make it | escalated | plan gap outside Task 4 for the lead
T5-M1 | M | one name in two fields of a side gives two rows and two checks | fixed | one row for each side and name; sublead read the diff, no re-review
T5-M2 | M | Cancel and Remove of an open check stay enabled when the panel is disabled | fixed | disabled prop and a walk test; sublead read the diff
T5-M3 | M | Side select is taller than the other fields in the problems specimen | deferred | follow-up (lead files the issue)
T6-I1 | I | test "closes the check when its row goes away" cannot fail | fixed | focus test at PackagesTool level fails with the logic broken (BODY not H3); fix diff read by sublead
T6-M1 | M | packageImports returns names that fail packageNameProblem | deferred | follow-up (lead files the issue)
T6-M2 | M | name checked untrimmed so the trim is dead code | fixed | trim before the check; 3 tests
T6-M3 | M | packages.guide.spec is serial so one test run with -g fails | deferred | follow-up (lead files the issue)

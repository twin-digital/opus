T1-M1 | M | held-fault and pending-promotion scenarios have no running test | fixed | fixed by the integration (R4 A7)
T1-M2 | M | update README omits empty script of restored entry | fixed | text-only fix, README line 191
T1-M3 | M | no test of outOfDate of existing target at cycle | fixed | test added, fails on the mutant (integration review M1)
T1-M4 | M | doc comment of TaskEntry.event omits restored entry | fixed | text-only fix (integration review M2)
T2-I1 | I | no test of the storage close in stop and failed starts | fixed | new test file, re-reviewed
T2-M1 | M | no test fails when close keeps the listener | fixed | test changed, re-reviewed
T2-M2 | M | no test that a large file is not read | fixed | test added, re-reviewed
T2-M3 | M | no test of the order of the component IDs | fixed | test added, re-reviewed
T2-M4 | M | no test of the problems in the refusal line | fixed | test added, re-reviewed
T2-M5 | M | unreadable tasks.json is ignored and later replaced | fixed | ruling T2-M5, item 2.5 (3905d022), re-reviewed
T2-M6 | M | write follows a symbolic link at tasks.json.tmp | fixed | rm and flag wx, test added
T2-M7 | M | README wrong for a file that is not valid | fixed | text corrected
T2-M8 | M | guide test limit comment counts too few inputs | fixed | comment, tasks.md, and a limit corrected
T2-M9 | M | close test comment false and no margin | fixed | limits corrected, re-reviewed
T2-M10 | M | three one-line doc comments | fixed | multi-line comments
T2-M11 | M | text omits that a missing file is no read failure | fixed | text-only fix by the sublead
T3-M1 | M | renderer-react README list of core values is incomplete | fixed | text-only fix 024cbb7b
T3-M2 | M | one-line doc comments | fixed | text-only fix 024cbb7b
T4-M1 | M | README says tasks retries a failed create | fixed | text corrected
T4-M2 | M | no test of one event that changes both parts | fixed | test added, re-reviewed
T4-M3 | M | no test of the guide topic renderers | fixed | two tests added, re-reviewed
T4-M4 | M | test limit comment counts too few waits | fixed | text-only fix by the sublead
T5-I1 | I | no test that a restart keeps the state | fixed | spec check added, re-reviewed
T5-I2 | I | spec wait limits exceed the test timeout | fixed | limits and sums corrected, re-reviewed
T5-I3 | I | package view alt text counts 61 arrows | fixed | text corrected, re-reviewed
T5-M1 | M | page component diagram text names only store | fixed | text and SVG corrected, re-reviewed
T5-M2 | M | wishem CLAUDE.md ui list omits TaskStatus | escalated | the lead decides a CLAUDE.md edit
T5-M3 | M | spec says idle shows event, design does not | escalated | spec text for the lead before the archive
T5-M4 | M | design says break-words, code needs wrap-anywhere | escalated | design text for the lead
T5-M5 | M | README hand step 9 cannot be done | escalated | same fault as test guide P2
T5-M6 | M | designer guide example starts with a semicolon | fixed | example changed, re-reviewed
T5-M7 | M | false comment in start-failure test | fixed | comment corrected
T5-M8 | M | packages diagram card is clipped, also on main | deferred | follow-up issue for the lead

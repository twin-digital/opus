T1-M1 | M | targets-model edge rule survives a mutant in graph nodes | rejected | equivalent mutant: models of targets give no references; the unit test holds the rule
T2-I1 | I | invalidReference refuse skips tasks/result, a decision outside the plan | fixed | fixed per R12: refuse fails the task with no write; re-review has no finding
T2-I2 | I | no test pins the writes of the faulted part | fixed | test with a handler write before the throw; the mutation fails
T2-M1 | M | error payload path of the runner untested | fixed | test added; the mutation fails
T2-M2 | M | disabled target test used a component never started | fixed | test of a started then disabled component
T2-M3 | M | redundant store filter and three layers of the asset rule | rejected | defense in depth; no behavior gap
T2-M4 | M | replay tests close the runner without finally | fixed | close in finally
T2-M5 | M | doc comment line of 147 characters | fixed | line wrapped
T2-M6 | M | resume path of a missed changed untested | fixed | test added; the mutation fails
T3-I1 | I | no test pins the order and the rest of the pending list | fixed | six tests added; each mutation fails; re-review has no finding
T3-I2 | I | a fault of a target in the same input promotes the pending mark | fixed | fixed per R13: no promotion while a fault is held at the end of the input
T3-I3 | I | optional target field in taskResult is not in the design Interfaces | fixed | fixed per R14: the target field is removed; confirmed by R17
T3-I4 | I | the spec scenario of the rewind before the pending mark has no coherent reading | fixed | fixed per R15: the text of the scenario is corrected; tasks.md 3.3 corrected per R17
T3-M1 | M | removing the return after the rewind interrupt in the runner survives | rejected | code of #949, out of scope of Task 3
T3-M2 | M | swapping fromMarks and fromResult survives | rejected | not observable in a real flow
T3-I5 | I | the spec says a target with no entry gets its entity while the code gives empty text | fixed | spec text changed to entity and script empty text; text-only fix, a flow never reaches this case
T3-M4 | M | the new fault test attaches no runner | rejected | no working entry pins that the runner starts nothing
T4-I1 | I | the branch of an outright refusal of a task result prints no tested line | fixed | fixed per R16: test added; mutation fails; fix of R16 (T4-I1 and T4-I2 get their re-review with the review of Task 4)
T4-I2 | I | no test for the failed line of a held fault | fixed | fixed per R16: test added; mutation fails
T4-M1 | M | a close race leaves an entry in reports and prints no line | rejected | a test cannot reach it; low risk
T4-M2 | M | no test for the order of lines of a promoted pending mark | fixed | test added; mutation fails
T4-M3 | M | the ledger text about the refusal line is stale | fixed | ledger line rewritten
T4-I3 | I | the sum of the own limits of the waits is above the test timeout | fixed | limits and timeout set; numbers in the design; re-review closed it
T4-M4 | M | the guide does not mention the cycle warning after the change of next | fixed | one sentence added to steps 4 and 5
T4-M5 | M | two changesets join several changes | fixed | seven changesets, one change each
T4-M6 | M | the expected time of the test disagrees with the expected times of its waits | fixed | text corrected to 25 s on CI
T4-M7 | M | step 4 says the warning shows in step 4 or step 5, which no test pins | fixed | text says the test does not check the step

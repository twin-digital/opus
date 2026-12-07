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
T3-I2 | I | a fault of a target in the same input promotes the pending mark | escalated | design choice for the lead: promote or idle with pending dropped
T3-I3 | I | optional target field in taskResult is not in the design Interfaces | escalated | design choice for the lead: accept the field or move the lookup
T3-I4 | I | the spec scenario of the rewind before the pending mark has no coherent reading | escalated | plan text fault for the lead; the code is right
T3-M1 | M | removing the return after the rewind interrupt in the runner survives | rejected | code of #949, out of scope of Task 3
T3-M2 | M | swapping fromMarks and fromResult survives | rejected | not observable in a real flow

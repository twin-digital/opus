T1-M1 | M | targets-model edge rule survives a mutant in graph nodes | rejected | equivalent mutant: models of targets give no references; the unit test holds the rule
T2-I1 | I | invalidReference refuse skips tasks/result, a decision outside the plan | fixed | fixed per R12: refuse fails the task with no write; re-review has no finding
T2-I2 | I | no test pins the writes of the faulted part | fixed | test with a handler write before the throw; the mutation fails
T2-M1 | M | error payload path of the runner untested | fixed | test added; the mutation fails
T2-M2 | M | disabled target test used a component never started | fixed | test of a started then disabled component
T2-M3 | M | redundant store filter and three layers of the asset rule | rejected | defense in depth; no behavior gap
T2-M4 | M | replay tests close the runner without finally | fixed | close in finally
T2-M5 | M | doc comment line of 147 characters | fixed | line wrapped
T2-M6 | M | resume path of a missed changed untested | fixed | test added; the mutation fails

T1-M1 | M | no loader test of a bad timeLimit load error message | deferred | follow-up: the lead files an issue; task() throws the tested TypeError
T2-I1 | I | script process joined state lacks the part tasks | fixed | fixer round 1, test with a real script process
T2-I2 | I | one mark per component in one input has no failing test | fixed | fixer round 1; rule follows the spec "one task at a time"
T2-M1 | M | LoadedScript.handlers types Handler only, tests cast a Task | deferred | follow-up: design D1 says LoadedScript does not change; the lead decides
T2-M2 | M | faulted proxy part sets no taskResult, entry stays working | deferred | follow-up: Task 5 tests the real host; the lead files an issue if Task 5 does not cover it
T2-M3 | M | two guards survive their breaks | rejected | equivalent breaks; the reviewer asks for no action

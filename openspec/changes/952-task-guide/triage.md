# Triage of #952

T1-M1 | M | process test has its own request and pgrep helpers | rejected | requestOf is in a test support file of construct-manager that the plan says not to edit and that #951 and #1264 change
T1-M2 | M | expect in finally can hide the first error | deferred | follow-up: the lead files one test-hygiene issue; cleanup still runs and no process stays
T2-I1 | I | unchanged test did not reach the equality branch | fixed | 3295454a uses a state text that the tool did not write; re-review break check fails the test
T2-M1 | M | hand edit test had the keep fixture | fixed | 3295454a adds a hand-edited state with a third name and another key order
T2-M2 | M | refusal tests checked only the file name | fixed | 3295454a asserts the message text in both test files

# Triage of #952

T1-M1 | M | process test has its own request and pgrep helpers | rejected | requestOf is in a test support file of construct-manager that the plan says not to edit and that #951 and #1264 change
T1-M2 | M | expect in finally can hide the first error | deferred | follow-up: the lead files one test-hygiene issue; cleanup still runs and no process stays
T2-I1 | I | unchanged test did not reach the equality branch | fixed | 3295454a uses a state text that the tool did not write; re-review break check fails the test
T2-M1 | M | hand edit test had the keep fixture | fixed | 3295454a adds a hand-edited state with a third name and another key order
T2-M2 | M | refusal tests checked only the file name | fixed | 3295454a asserts the message text in both test files
T3-M1 | M | plan and manual guide step 2 wait only for the Fetcher reload | escalated | the plan text belongs to the lead; the test waits for the Keyed reload and fails 6 of 6 without it; plan text fixed in e8f2f5d6
T3-M2 | M | guide.connect had no own limit | fixed | 342d85d9 wraps it in within with CALL_MS; sum 295 s under 360 s
T3-M3 | M | README claimed the page check and named the change | fixed | 342d85d9 README names the checks of the test and no change
T3-M4 | M | prompt test passed when the prompt asks for a key value | fixed | 342d85d9 adds a negative test; re-review break fails it
T3-M5 | M | topic log line said name, host prints the event | fixed | 342d85d9 writes event; checked against task-runner.ts

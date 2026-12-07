T1-M1 | M | no loader test of a bad timeLimit load error message | fixed | ruling E8; loader test added in load-version.test.ts, break shown
T2-I1 | I | script process joined state lacks the part tasks | fixed | fixer round 1, test with a real script process
T2-I2 | I | one mark per component in one input has no failing test | fixed | fixer round 1; rule follows the spec "one task at a time"
T2-M1 | M | LoadedScript.handlers types Handler only, tests cast a Task | rejected | ruling E8; design D1 keeps LoadedScript; a cast in a test is accepted
T2-M2 | M | faulted proxy part sets no taskResult, entry stays working | deferred | follow-up: Task 5 tests the real host; the lead files an issue if Task 5 does not cover it
T2-M3 | M | two guards survive their breaks | rejected | equivalent breaks; the reviewer asks for no action
T3-I1 | I | no test finds live timers after a task ends | fixed | fixer round 1, fake-timer count tests
T3-I2 | I | attach-time interrupt untested for a running hub | fixed | fixer round 1, attach to a running hub test
T3-M1 | M | RunTaskOptions.byteIndex is never read | fixed | option removed; design D6 has no such option
T3-M2 | M | strict JSON check of undefined is not documented | fixed | sentence in update/README.md
T3-M3 | M | seq condition of the start loop untested | fixed | test with an input queued before the interrupt
T3-M4 | M | late progress after the end can send a refused input | fixed | tests after a stop and after a result
T3-M5 | M | abort on stopping and close and some guards untested | fixed | tests added; three guards are covered by other code
T4-I1 | I | task process child imports the update index and so the hub | fixed | fixer: import from update/run-task; static import test added
T4-I2 | I | targets of runTask have no path into the task process | escalated | ruling E1: targets? in TaskProcessOptions; plan commit now, code and test in Task 5 (5.0)
T4-M1 | M | child does not check 32 MiB before the put crosses IPC | deferred | follow-up: ruling E3, Task 5 step 5.0 checks the limit
T4-M2 | M | no changeset for Task 4 packages | rejected | Task 8.5 adds the changesets
T4-I3 | I | task process still loads the hub through core, design line says no hub import | escalated | ruling E2: core stays; design text and test name change; plan commit now, code and test in Task 5 (5.0)
T4-M3 | M | doc comments of the import test are single-line | fixed | made multi-line
T5-I1 | I | script process death mid-task leaves the entry working (T2-M2) | fixed | ruling E5; faulted() gives taskResult; unit and host tests, break shown
T5-I2 | I | host targets wiring to the task process had no failing test | fixed | fixer: host test with context.ref to a target store; break shown
T5-M1 | M | no test finds a hub that waits for a task | fixed | ruling E6; time assertion; 6 s hub wait breaks it
T5-M2 | M | 32 MiB check after await bytes and no exact-boundary test | fixed | check moved before the await; boundary test; break shown
T5-M3 | M | init message missing from design Interfaces | fixed | added to the type and D10 text
T5-M4 | M | time assertion starts after the hold so a hub wait passes | fixed | ruling E6; start time before service.hold()
T5-M5 | M | new Failure Modes row fails prettier | fixed | prettier --write of design.md
T5-M6 | M | no test that a result for another component or seq leaves its entry after a fault | fixed | ruling E12; fromResult tests, break shown
T6-I1 | I | product construct process prints task warnings only at start | fixed | fixer: lines at each reload; reload test, break shown
T6-I2 | I | task-bytes-add refusal, answerMs and the await had no test | fixed | fixer: launcher-tasks tests; breaks shown
T6-I3 | I | 8 product-build tests list the parts without tasks | fixed | fixer: expectations list tasks; 652 tests pass
T6-M1 | M | the launcher task process gets no targets and no test can see it | rejected | a product has no target store; no break can be tested
T6-M2 | M | no test with a workbench hub and none with two constructs | fixed | fixer: two tests; the workbench hub test has no small break (relay has no hub)
T6-M3 | M | plan unclear on limit of task-bytes-add and the answer name | fixed | design names task-bytes-answer and answerMs; the lead may check the reading
T7-I1 | I | no test of execArgv in startTaskProcess used by the run.mjs bundle | fixed | fixer: task-process.execargv.test.ts, break shown
T7-I2 | I | build-product test allows hub names module in run.mjs, spec says no hub module | fixed | ruling E10; names.ts has literal regexes, run.mjs holds no hub module, test expects []
T7-I3 | I | findProjectModule refuses the scripts package root entry in an installed layout | fixed | ruling E9; root entry accepted by both paths, tests, breaks shown
T7-M1 | M | README line of allowed construct-manager modules is stale | fixed | README matches module-check.ts
T7-M2 | M | entry of a build put has no width or height | rejected | ruling E12; both are optional in the spec and D9
T7-M3 | M | docs-check expects old card text of construct-manager | fixed | expectation updated; render.mjs --check passes
T7-I4 | I | no test fails when the status check of fromResult is broken | fixed | tests for idle, failed and interrupted; break shown
T7-M4 | M | design.md line 14 says a build with no asset has no byte index | fixed | exception for a build whose scripts have a task
T7-M5 | M | no test of the node_modules root check of isScriptsRootEntry | fixed | refused case under product/node_modules; break shown
T7-M6 | M | doc comment of isScriptsRootEntry is one line | fixed | made multi-line

Rulings E9 to E14 (apply 2): E9 scripts root entry accepted in an installed layout. E10 run.mjs loads no hub module. E11 the product-process delta modifies the byte index requirement. E12 T7-M2 rejected, T5-M6 fixed, T6-M1 rejected, T6-M3 reading accepted. E13 Task 8 adds the dev dependency and the guide fixture; page steps wait for #1275. E14 sublead 3 runs the fix round and Task 8.
T8-I1 | I | step 9 absence check can pass before a second run sends its request | fixed | held service and probe task; break shown
T8-I2 | I | no test finds a put that misses the product store | fixed | both blobs asserted, bytes.get task; break shown (design line 90: put goes to each store)
T8-M1 | M | step 6 image check cannot fail | fixed | held different PNG, no other hash applied; break shown
T8-M2 | M | step 7 does not assert the failed entry | fixed | entry asserted; break shown
T8-M3 | M | concepts.md names the wrong parent of a task process | fixed | sentence corrected
T8-M4 | M | architecture document shows no task process for the command process | escalated | design choice: document it or change the code; the lead decides
T8-M5 | M | guide step 1 command fails with Command not found | escalated | plan text; the README uses the working command; the lead corrects design.md
T8-M6 | M | guide step 6 expects a failed-stopped terminal line that is not printed | escalated | plan text; the part tasks holds the failed entry; the lead decides
T8-M7 | M | guide step 9 says run the time again; rewind alone gives interrupt | escalated | plan text; the lead decides
T8-M8 | M | guide step 6 uses the never-answering port; the test holds the fake service | escalated | plan text; the lead decides
T8-M9 | M | stray comment after release in step 6 | fixed | comment removed

Rulings E15 to E17 and H1 to H4 (final review, finisher part 1).
E15 (T8-M4) | fixed | the architecture document shows that the Wishem command process starts a task process: arrow, alt text, and table rows; `render.mjs --check` passes
E16 (T8-M5 to T8-M8) | fixed | design.md test guide: step 1 uses the command of the README, step 6 says that the part `tasks` holds the failed entry and names the held fake service, step 9 says that the rewind alone gives `tasks/interrupt`
E17 | deferred | the dead spec link resolves at the archive; check it after the archive
H1 (F-I1) | fixed | changesets 949-07, 949-08, and 949-09; the Package Impact table of design.md has the rows of host-nodejs, hub, and command
H2 (F-I2) | fixed | the texts for a tasks/result payload with no component or no seq follow the spec; `tasks.test.ts` tests each refusal text; breaks B03 to B08 fail
H3 (F-M8) | fixed | `cli.ts` gives `writeBytes` to the product construct; the test in `cli.product-scripts.guide.test.ts` fails without it
H4 (F-M1) | fixed | the requirement text of product-process is 440 characters; `openspec validate --strict` passes
H4 (F-M2) | fixed | the first-execute test waits 500 ms; break B26 fails
H4 (F-M3) | fixed | the done boxes of tasks.md are ticked; step 8.3 stays open for the hand guide
H4 (F-M4) | fixed | `byteIndex` removed from `RunTaskOptions` in design.md
H4 (F-M5, F-M6, F-M7) | fixed | construct-manager README, product-build README, and glossary text corrected
H4 (F-M9) | fixed | the guide fixture scripts import `task`; the guide test fails when the import hook is off

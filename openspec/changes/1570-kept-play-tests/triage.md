T1-M1 | M | no construct-manager test for stopped reasons ended, limit, faults | deferred | follow-up: agent tests cover them; add in a later task
T1-M2 | M | runPlayTest returns ok false when launch rejects after abort | deferred | follow-up: contract wording versus behavior
T1-M3 | M | JSDoc of Stop ends on one line with stray spaces | deferred | follow-up: text only, Prettier-level
T2-M1 | M | no test that kept-play-test.ts uses no Node.js module | deferred | follow-up: the file has no Node.js import now
T2-M2 | M | step and tick limits duplicated from playTest | deferred | follow-up: out of scope of the task
T3-I1 | I | no result line of five runs for start.code and start.test | fixed | five runs, 3 plain and 2 under load, all pass (T3-fixer.txt)
T3-I2 | I | no failing run before the code for new start.test tests | fixed | production change reverted, 3 tests failed, restored (T3-fix-red.txt)
T3-M1 | M | reader tests pass at once, no break check | deferred | follow-up: readers already read only their role
T3-M2 | M | no test with tests entry for read-files and loadPart | deferred | follow-up: needs a change of the child fixture
T3-M3 | M | report list of readers incomplete | fixed | the fixer report lists each reader
T3-M4 | M | no option test for call-tools.ts | deferred | follow-up: OPTION_SPEC test in start.test.ts covers the path
T3-M5 | M | new container in the SVGs was not looked at | deferred | follow-up: UI run needed, a human looks at containers-light.svg
T4-I1 | I | no failing run before the code for the process tests | fixed | wiring disabled, 3 of 3 failed, restored (T4-fix-red.txt)
T4-M1 | M | exit code 130 on Ctrl+C is not in D7 or the cli spec | deferred | follow-up: lead decides the spec text; design choice
T4-M2 | M | test-only variable WISHEM_TEST_PROCESS_LINES not in D7 | deferred | follow-up: lead decides the spec text; design choice
T4-M3 | M | several failures print one FAIL line each, spec says one per play-test | deferred | follow-up: lead decides spec or code
T4-M4 | M | withProblemText patches problems of a refused step that runPlayTest drops | deferred | follow-up: out of scope, fix in runPlayTest
T4-M5 | M | no test for serves no port; runs no task has no break test | deferred | follow-up
T5-I1 | I | no result line for each of five runs of the new tests | fixed | ten run lines, all pass (T5-fixer.txt)
T5-M1 | M | mkdirSync of product/tests outside try block in workbench.ts | deferred | follow-up: spec names no error text for a file at that path
T5-M2 | M | build test has no failing run before code | deferred | follow-up: D9 needs no code; break proof is in prose
T6-M1 | M | replaced flag of keepPlayTest uses a snapshot from before the run | deferred | follow-up: only a change during the run matters
T6-M2 | M | keepPlayTest sends an input when the file text is unchanged, no test | deferred | follow-up: spec is silent
T7-M1 | M | no test for busy refusal, launch error item, or duplicate names | deferred | follow-up: paths are small

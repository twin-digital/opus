T1-I1 | I | task process kills a partial task after 5 s | fixed | commit 56583031e, re-reviewed
T1-I2 | I | stop at the time limit drops pending marks | fixed | commit 56583031e, re-reviewed
T1-M1 | M | no test that later inputs keep the 10 s wait | deferred | follow-up logged
T1-M2 | M | TaskView has no stopping for a view | deferred | follow-up logged
T1-I3 | I | kill at 12 s fails a task started after 10 s | fixed | fix round 2, ruling T1-I3, re-reviewed
T1-I4 | I | delta spec lacks the change of the pending rule | fixed | fix round 2, ruling T1-I4, no re-review
T1-M3 | M | no test that a plain stopped task keeps the process | deferred | follow-up logged
T1-M4 | M | README and TSDoc of close are stale | deferred | follow-up logged
T2-I1 | I | fake service gives usd 0, not 0.08 | fixed | commit b399af7b6, re-reviewed
T2-I2 | I | the --hold test has no waiting request at SIGTERM | fixed | commit b399af7b6, re-reviewed
T2-I3 | I | delta spec adds only, main spec becomes false | fixed | ruling R1, commit cd01c5aa3, text only, no re-review
T2-M1 | M | no test of the order of fail-at and failNext | deferred | follow-up logged
T3-I1 | I | new type Generate fails 5 tests of 4 packages | fixed | commit 433ec4d94, re-reviewed
T3-M1 | M | time limit text wrong in a narrow window | deferred | follow-up logged
T3-M2 | M | price of an answer with no picture not in spent | deferred | follow-up logged
T3-M3 | M | wait() ignores an already aborted signal | deferred | follow-up logged
T3-M4 | M | refine runs to count, sketch prices 1 picture | deferred | follow-up logged
T3-M5 | M | docs name only File and Pipeline | deferred | follow-up logged
T3-I2 | I | 9 tests of 3 packages fail for new type | fixed | commit bd74ac379, re-reviewed
T3-I3 | I | guide test expects price 0, fake gives 0.08 | fixed | commit bd74ac379, re-reviewed
T4-I1 | I | setReferences cannot keep an item with a gone target | fixed | ruling T4-I1, commit e89af3da9, re-reviewed
T4-M1 | M | Asset view does not show the file of the asset | deferred | follow-up logged
T4-M2 | M | approval card price lacks two decimals | deferred | follow-up logged
T4-M3 | M | no test of the component filter of projectCost | deferred | follow-up logged
T4-M4 | M | keep drops a duplicate or unnamed item | deferred | follow-up logged
T5-C1 | C | price helper leaks into File and Asset stage types | escalated | Critical; fixed by ruling T5-C1 in d162ea79c, re-reviewed
T5-I1 | I | stage-types test fails on the new secrets key | fixed | ruling T5-I1, commit d162ea79c, re-reviewed
T5-I2 | I | disabled Generate with Write a prompt not built | fixed | ruling T5-I2, commit d162ea79c, re-reviewed
T5-I3 | I | no service setting row when a view exists | fixed | ruling T5-I3, commit d162ea79c, re-reviewed
T5-I4 | I | raw reference row writes without setReferences | fixed | ruling T5-I4, commit d162ea79c, re-reviewed
T5-M1 | M | spawnSync limit equals the test timeout | deferred | follow-up logged
T5-M2 | M | no five runs reported for copy-rules test | deferred | follow-up logged
T5-M3 | M | rename of a reference loses keyboard focus | deferred | follow-up logged
T5-M4 | M | refine fails for a stage name with comma | deferred | follow-up logged
T5-M5 | M | viewOf drops a helper of a helper | deferred | follow-up logged
T5-M6 | M | two new test checks have no failing line | deferred | follow-up logged
T5-M7 | M | cost spec has two texts for one state | deferred | follow-up logged
T6-I1 | I | refine sends reference_images to edit-images-v2, real service has none | fixed | ruling applied in b879e0f35, re-reviewed
T6-I2 | I | one generate request gives up to 64 pictures, count and price do not fit | fixed | ruling applied in b879e0f35, re-reviewed
T6-M1 | M | no price or spent note for usage type generations | deferred | follow-up logged
T6-M2 | M | code price table has fewer rows than the guide table | deferred | follow-up logged
T6-M3 | M | Generate.ts and generate-requests.ts outside the file list | deferred | follow-up logged
T6-M4 | M | a refine still checks 4 references and loads them, request sends none | deferred | follow-up logged
T6-M5 | M | step 9 assertion in the UI spec has no failing run | deferred | follow-up logged
T7-I1 | I | five runs only for call-tools, not the other changed tests | fixed | five runs done, all green (.superpowers/T7-fix-run-1..5.txt), no code change
T7-M1 | M | address of the fake service repeated in two tests and calls.json | deferred | follow-up logged

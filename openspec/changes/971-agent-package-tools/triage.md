T1-M1 | M | refusal texts invented, spec names none | deferred | follow-up (lead to file an issue to name them in the spec)
T1-M2 | M | no test pins payload.wish check and agent/ skip in changedTargets | deferred | follow-up (lead to file an issue)
T2-I1 | I | abort during a run had no test | fixed | test aborts after the hold event; fails without the listener
T2-I2 | I | no test guards no-shell spawn | fixed | metachar name test; fails with shell: true
T2-I3 | I | hang and abort tests lacked hold points | fixed | socket event waits, 5 s limit
T2-M1 | M | version with no time entry counts as old | deferred | follow-up (lead to file an issue; design D2 is silent)
T2-M2 | M | dark component diagram not seen as image | deferred | follow-up (lead to look at the two new arrows)
T2-M3 | M | afterEach kills only the grandchild pid | deferred | follow-up (lead to file an issue)
T3-I1 | I | join condition range/side untested | fixed | it.each test; fails without range or side
T3-I2 | I | session close during addPackage install untested | fixed | test; fails without the closed branch
T3-I3 | I | single-line doc comments | fixed | 63 comments made multi-line
T3-I4 | I | prettier fails on architecture README table | fixed | prettier --write, format only
T3-M1 | M | removePackage waits 360 s with no pending result | deferred | follow-up (lead: spec says it waits as addPackage does)
T3-M2 | M | isStillOpen branch is dead logic | deferred | follow-up (lead to file an issue)
T3-M3 | M | comment points to design step numbers | fixed | comment reworded
T3-M4 | M | two parallel joins may both send packages/add | deferred | follow-up (lead to file an issue)
T3-M5 | M | types file read in full before the cut | deferred | follow-up (lead to file an issue)
T4-I1 | I | stop and rewind timer-clear tests could not fail | fixed | tests record attempted approves; fail without the clear
T4-I2 | I | wish timer test could not tell time left from full limit | fixed | 1200 of 1800 ms run before the ask
T4-I3 | I | end of wish did not clear the request timer in any test | fixed | new test; fails without the clear
T4-I4 | I | one single-line doc comment left | fixed | made multi-line
T4-M1 | M | no test of the request delay or the default | fixed | setTimeout spy and constant test
T4-M2 | M | ask or approve while the wish ends can leave a timer | deferred | follow-up (lead to file an issue)
T4-M3 | M | single-line doc comments | fixed | 14 made multi-line
T4-M4 | M | rewind-into-wait test passed before the code | rejected | guards the behavior of Task 1; no code of Task 4 to write
T5-I1 | I | no test of the undo of a wish with an allowed package | fixed | test added; fails without the rewind (diff read by sublead, test only)
T5-M1 | M | keyboard scenario has no real key press test | deferred | follow-up (lead to file an issue)
T5-M2 | M | focus moves to the prompt box after a refused answer too | deferred | follow-up (lead to file an issue; spec names answers from a button)
T5-M3 | M | Callout uses break-words, design says break-all | rejected | break-words also wraps an unbroken long name; Callout is outside Task 5 files
T6-M1 | M | designer guide lacks the call limit of 4 minutes | fixed | sentence added (text only)
T6-M2 | M | no #967 blueprint item exists in the docs to set | deferred | follow-up (lead: #967 text is in the issue only)
T6-M3 | M | glossary status Proposed and agent/ask names | deferred | follow-up (lead: confirm status; spec gives none)
T7-I1 | I | fake-claude cut at 2000 and parallel flag untested | fixed | tests pin the cut, the overlap and each field; fail when broken
T7-M1 | M | step 9 restored version equals the current version | fixed | setup has a request of version 2.0.0; test fails when equal
T7-M2 | M | step 12 call limit 1000 ms equals the expected time of the view | escalated | plan fault (the limit comes from design.md); lead decides

T1-M1 | M | made.ts reads a running stage as idle (tasks is empty) | deferred | follow-up: submit waits for a quiet copy first (Task 3)
T2-I1 | I | finalCheck made check reads the live file, not the frozen set | fixed | ruling R1; made check hashes the frozen bytes; re-review clean
T2-I2 | I | a gate missing in run.gates drops silently, size and alpha not always run | fixed | ruling R2; size and alpha always run, gate set refused; re-review clean
T2-M1 | M | tests mock madeInWishem, so its join with finalCheck is untested | fixed | ruling R3; unmocked join test added
T2-M2 | M | scanScripts reads only the top level and three extensions | deferred | follow-up: logged by the reviewer
T3-I1 | I | judge problem path of submit has no test and prints the text unfiltered | fixed | ruling R1; designerProblem and designerRefusal filter the output; tests (a)-(c)
T3-M1 | M | no test for a ModelRefusedError that is not the safety stop | fixed | ruling R7; covered by R1 test (b)
T3-M2 | M | status and endOf write state.json with no lock | deferred | ruling R8; follow-up: logged by the reviewer
T3-M3 | M | T3-fail.txt shows only a missing-module error | deferred | ruling R9; follow-up: logged by the reviewer
T5-I1 | I | container diagram and table omit the five reads of the copy by the image trial command | fixed | ruling R1; diagram, table, and alt text show the reads
T5-M1 | M | made-fixture.ts in src/ ships in dist/ | deferred | ruling R2; follow-up: logged by the reviewer
T5-M2 | M | README states the run folder and the package API wrongly | fixed | ruling R3; text corrected
T5-M3 | M | changesets do not follow one change for each changeset | fixed | ruling R4; three changesets
T5-M4 | M | design Package Impact table disagrees with the changesets | fixed | ruling R5; table corrected
T5-M5 | M | child processes remain after a failed submit test | deferred | ruling R6; follow-up: logged by the reviewer
T5-M6 | M | change 2506 not archived, so the spec sync of 2508 fails | fixed | ruling R7; archive of 2506-trial-gateway before this change
T5-M7 | M | a submit with a corrupt asset file leaves a counted submit with no result | fixed | ruling R8; no-result record written, test added
T5-M8 | M | triage lines for the final findings missing | fixed | these lines

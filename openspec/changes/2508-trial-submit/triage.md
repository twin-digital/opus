T1-M1 | M | made.ts reads a running stage as idle (tasks is empty) | deferred | follow-up: submit waits for a quiet copy first (Task 3)
T2-I1 | I | finalCheck made check reads the live file, not the frozen set | fixed | ruling R1; made check hashes the frozen bytes; re-review clean
T2-I2 | I | a gate missing in run.gates drops silently, size and alpha not always run | fixed | ruling R2; size and alpha always run, gate set refused; re-review clean
T2-M1 | M | tests mock madeInWishem, so its join with finalCheck is untested | fixed | ruling R3; unmocked join test added
T2-M2 | M | scanScripts reads only the top level and three extensions | deferred | follow-up: logged by the reviewer
T3-I1 | I | judge problem path of submit has no test and prints the text unfiltered | fixed | ruling R1; designerProblem and designerRefusal filter the output; tests (a)-(c)
T3-M1 | M | no test for a ModelRefusedError that is not the safety stop | fixed | ruling R7; covered by R1 test (b)
T3-M2 | M | status and endOf write state.json with no lock | deferred | ruling R8; follow-up: logged by the reviewer
T3-M3 | M | T3-fail.txt shows only a missing-module error | deferred | ruling R9; follow-up: logged by the reviewer

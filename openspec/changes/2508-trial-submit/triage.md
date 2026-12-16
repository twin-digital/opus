T1-M1 | M | made.ts reads a running stage as idle (tasks is empty) | deferred | follow-up: submit waits for a quiet copy first (Task 3)
T2-I1 | I | finalCheck made check reads the live file, not the frozen set | escalated | fix needs a ruling report (hook gate G2); open
T2-I2 | I | a gate missing in run.gates drops silently, size and alpha not always run | escalated | fix needs a ruling report (hook gate G2); open
T2-M1 | M | tests mock madeInWishem, so its join with finalCheck is untested | deferred | follow-up in the fix of T2-I1
T2-M2 | M | scanScripts reads only the top level and three extensions | deferred | follow-up: logged by the reviewer

T1-M1 | M | a failed CodeCheckError gives a row and no log line | deferred | follow-up, logged with minor-log
T2-I1 | I | step 1 of the guide test has no hold point for the first check | fixed | in-process held-check test in start.code-check-agent.test.ts; guide step 1 waits on the line and the key going away
T2-M1 | M | step 6 row is on Color.script.json, spec says Color.ts | fixed | spec.md:104 and design.md:347 name Color.ts or Color.script.json
T2-M2 | M | seenKeys is filled and never read | fixed | seenKeys removed in the same fix
T2-M3 | M | the new diagram arrow label is not seen in a theme | deferred | follow-up: look at the diagram in both themes
T2-I2 | I | fixer left no failing run or 5 runs for the held-check test | escalated | stop: needs a ruling (evidence only; code is correct)

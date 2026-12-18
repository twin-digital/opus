T1-M1 | M | a failed CodeCheckError gives a row and no log line | deferred | follow-up, logged with minor-log
T2-I1 | I | step 1 of the guide test has no hold point for the first check | fixed | in-process held-check test in start.code-check-agent.test.ts; guide step 1 waits on the line and the key going away
T2-M1 | M | step 6 row is on Color.script.json, spec says Color.ts | fixed | spec.md:104 and design.md:347 name Color.ts or Color.script.json
T2-M2 | M | seenKeys is filled and never read | fixed | seenKeys removed in the same fix
T2-M3 | M | the new diagram arrow label is not seen in a theme | deferred | follow-up: look at the diagram in both themes
T2-I2 | I | fixer left no failing run or 5 runs for the held-check test | fixed | evidence on file: .superpowers/T2-fixer-report.txt
T3-I1 | I | script-problems and view-problems guide specs fail after the change | fixed | rulings r2-r6, commits 68c23408a and 3626030f3
T3-M1 | M | bothSourcesReport waits through a separate link client, not the page | deferred | follow-up, logged by the reviewer
T3-M2 | M | the whole-package test ended at exit 124; start.* tests not all run | deferred | follow-up, logged by the reviewer
T3-M3 | M | guide step 6 does not explain the missing script Color row | deferred | follow-up, logged by the reviewer
T3-I2 | I | no failing run on file for the withRunFailure tests and the e2e-ports regexp | fixed | evidence on file: .superpowers/T3-fixer-report.txt
T3-M4 | M | withRunFailure repeats the D10 syntax rule apart from withoutSyntaxTwins | deferred | follow-up, logged by the reviewer
T4-I1 | I | design Step 5 still states a first pass of 2 s for each file | fixed | text-only fix in design.md:371 (names Measurements); no re-review needed
T4-M1 | M | bench skips checker close and folder removal when source.close rejects | deferred | follow-up, logged by the reviewer
T4-M2 | M | bench hub is not stopped on the failure path; README names no build need | deferred | follow-up, logged by the reviewer
F-I1 | I | no test:ui of workbench-archive in the receipt | fixed | two UI files run by the fixer: agent-packages.guide.test.ts and project.guide.test.ts
F-I2 | I | main requirement "One row for one fault while the product runs" is false after the change | fixed | MODIFIED delta in specs/wishem/workbench/script-problems/spec.md
F-M1 | M | changesets 1642-04 and 1642-02 hold more than one change | deferred | logged with minor-log
F-M2 | M | proposal and design say the package agent does not change | fixed | proposal.md and design.md corrected
F-M3 | M | no test for the start scenario "No product" | deferred | logged with minor-log
F-M4 | M | SIGINT of the process group does not prove the stop ends the check process | deferred | logged with minor-log
F-M5 | M | PR does not name bug #2677 | deferred | logged with minor-log

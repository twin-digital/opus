T1-I1 | I | the abort of a looping child ran on a fixed 200 ms timer | fixed | abort on the pid line of the child
T1-M1 | M | the fork import sat out of group | fixed | moved into the node: group
T1-I2 | I | the pid was recorded after assertions that can fail | fixed | pid recorded in onLine before the abort
T2-I1 | I | no failing run before code for the watch test | escalated | history cannot be redone; three break checks in the implementer report show the tests fail
T2-I2 | I | relativeText kept the folder before a colon | fixed | ABSOLUTE_PATH stops before a colon; re-review 0 findings
T2-M1 | M | unreadable-folder test used toContain | fixed | asserts the whole text
T2-M2 | M | real-check test left the watch open on early failure | fixed | open set right after the start
T2-M3 | M | a rejecting check left first unresolved | fixed | run() catches and gives a load failure
T2-M4 | M | onWatchError is not in the design interfaces | deferred | follow-up: list it in D1 Interfaces
T3-I1 | I | a stop during the first check did not abort it | fixed | stopSignal option closes the source at once; re-review 0 I
T3-I2 | I | step 9 could not fail without the abort | fixed | limit 3 s below the 5 s check limit; failed on old start.ts
T3-M1 | M | step 4 of packages guide asserted a true condition | fixed | deepEqual of the files; not run: UI run
T3-M2 | M | report had no failing run for a missing abort | fixed | covered by the fix of T3-I2
T3-M3 | M | no test for stopSignal aborted before the source exists | deferred | follow-up: add the test
T4-I1 | I | spec does not click app bar and product panel | fixed | fixer added both clicks; re-review ok
T4-M1 | M | RESET_LIMIT 11 s leaves stale sum comments in other specs | deferred | follow-up: out of scope
T4-M2 | M | guide command differs from design without reason | fixed | README line added
T4-M3 | M | no failing run for title assertions of the click | deferred | follow-up: aria-current break-test shown
T4-M4 | M | design.md says timeout 60 s, spec has 90 s | deferred | follow-up: design text only

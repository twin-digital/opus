T1-I1 | I | the failing run before the code was not shown in the report file | fixed | red run with ERR_MODULE_NOT_FOUND saved, green run saved
T1-M1 | M | spawnSync in the test has no timeout | fixed | timeout 30000 added
T1-M2 | M | test fixture folder is never removed | fixed | after hook removes it
T1-M3 | M | D1 says the node --test spec is the file name, code uses node | fixed | D1 text now says node, one row for each package
T1-M4 | M | overhead of the archive package is negative because its files run in parallel | deferred | follow-up: documented in scripts.md, out of scope
T1-M5 | M | same test title in two projects merges into one tests row | fixed | the merge is stated in scripts.md
T2-M1 | M | no test covers the trim of the key read from the file | deferred | follow-up: a test of a trailing newline in the key file
T3-M1 | M | step 3.1 box unchecked | fixed | box checked, PR 1965 (c66e2a689) is on main
T4-I1 | I | expect.poll default intervals make link-retry slow under the limit | fixed | intervals [0]
T4-M1 | M | header comment badly wrapped | fixed | rewrapped
T4-M2 | M | duplicate heading check; 3 s not measured | fixed | duplicate removed; time follow-up: measured in the UI run of Task 6
T5-I1 | I | no test shows installWorkbench uses WISHEM_TEST_ARCHIVE | fixed | test added, red with the variable ignored
T5-M1 | M | failing run is module-not-found, not the writer-run count | deferred | follow-up: count of writer runs is taken in the UI run of 5.3
T5-M2 | M | env name hard-coded in support.ts | fixed | ARCHIVE_ENV shared
T5-M3 | M | unused out folder when the archive comes from the setup | fixed | folder made only when needed
T5-M4 | M | recorded runs show times only | fixed | re-review ran the test itself, passed

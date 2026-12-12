T1-M1 | M | stale failing lint log of renderer-react in report | deferred | follow-up: log only, no code effect
T1-M2 | M | ledger committed with Task 1 at state started | deferred | follow-up: the ledger is updated at each task
T2-M1 | M | architecture README still says new writes only Image | deferred | follow-up: file outside task files
T3-I1 | I | page UI test passes without the D4 change | fixed | offsetParent and computed position asserted; re-review clean
T3-M1 | M | no failing run or five runs for the UI test | deferred | follow-up: the gate runner runs the UI test
T3-M2 | M | on-top check equals plain element order | deferred | follow-up: weak check
T4-I1 | I | spec reads definitions folder that may not exist | fixed | server and spec make the folder; re-review clean
T4-I2 | I | wait limits sum over the test timeout | fixed | limits and timeout set with margin; re-review clean
T4-M1 | M | no-position text check on a file the spec writes | deferred | follow-up: check cannot fail
T4-M2 | M | two scenarios share one test | deferred | follow-up: failure hides the other
T4-M3 | M | doc step for the page UI test is not a narrow run | deferred | follow-up: test:ui script runs node tests first
T4-M4 | M | no unit test that the definitions folder exists | deferred | follow-up: gate runner covers it
FR-I1 | I | architecture README row of the command process names only `Image` | fixed | text names `Image` and `Position`
FR-I2 | I | copy path of step 1 of the milestone guide names no file that exists | fixed | text names the definition file and the view files
FR-M1 | M | task 3.1 has no failing run of the page test before D4 | accepted | the test asserts the D4 style directly; the file was not in the testMatch before c433549a0
FR-M2 | M | withCoins overwrites an existing definition file and does not restore it | deferred | follow-up: test code
FR-M3 | M | architecture data-flow step 6 lacks the Position box | fixed | sentence added
FR-M4 | M | Purpose of the main spec of project names only `Image` | fixed | text changed at archive
FR-M5 | M | step 8 result is "not run" | fixed | result gives the passed runs

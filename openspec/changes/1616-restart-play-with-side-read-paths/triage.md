T1-M1 | M | D2 and Task 1 name `sidePackageFolders`, code differs | fixed | text of D2 and Task 1 corrected
T2-M1 | M | README names only one task process with `slots` | fixed | README text corrected
T3-M1 | M | A revert before the freeze can keep a stale reloadError | deferred | follow-up #1719
T3-M2 | M | No test restarts from a held reloadError | fixed | case added, re-reviewed
T3-M3 | M | No test covers a scan that runs at the freeze | fixed | two cases added, re-reviewed
T3-M4 | M | Three strengthened assertions have no failing run | fixed | failing runs shown with broken code
T3-M5 | M | A WebSocket open has no limit of its own | fixed | limits added, re-reviewed
T4-I1 | I | A save during a failed restart gets no retry | escalated | needs a ruling on R2 and D3
T4-I2 | I | No test fails without the check of D4 step 2 | fixed | test fails with the check removed, re-reviewed
T4-M1 | M | ended of O can resolve after close during a restart | fixed | test added, re-reviewed
T4-M2 | M | An empty scan result keeps the earlier pending names | escalated | same ruling on D3 as T4-I1
T4-M3 | M | Two fetch calls in the test have no limit | fixed | limits added, re-reviewed
T4-M4 | M | No test fails without the relay count of D3 | deferred | follow-up #1739
T4-M5 | M | No test fails without the check at task-done | deferred | follow-up #1739
T5-I1 | I | Events of the new process before the swap are lost | fixed | restart result has subscribe, re-reviewed
T5-M1 | M | No test fails without two resets of the swap | fixed | tests added, re-reviewed
T5-M2 | M | Some test waits have no limit of their own | deferred | follow-up #1752 for the older tests, other waits fixed
T5-M3 | M | A load before the launch resolves calls no onLoaded | fixed | early result reported at activate, re-reviewed
T6-I1 | I | The test reads the picture and the note at one instant | fixed | whole down time counted, re-reviewed
T6-M1 | M | The test server has no product node_modules folder | fixed | ensurePackageFolders added, D2 line asserted
T6-M2 | M | Some waits of the new test have no own limit | fixed | limits added, re-reviewed
T6-M3 | M | The architecture row says an added package always restarts | fixed | text corrected, re-reviewed
T7-M1 | M | The designer guide lists too few processes for the read path fallback | fixed | text corrected, re-reviewed
T7-M2 | M | Step 3b restore is skipped by a failed assertion | fixed | finally added, re-reviewed
T7-M3 | M | The step 3 budget does not match its waits | fixed | budget corrected, re-reviewed
T7-M4 | M | Step 3 checks no tick and no late restart | rejected | Tasks 3 to 6 test the paused time, the tick, and the late restart
T7-M5 | M | Step 10 restore is skipped by a failed assertion | fixed | finally added, re-reviewed
T7-M6 | M | Step 8 resume is skipped by a failed assertion | fixed | finally added, re-reviewed
T7-M7 | M | Step 8 pause is before the try | deferred | follow-up #1762
T7-M8 | M | The budget of step 10 lacks one install limit | deferred | follow-up #1762
T8-I1 | I | README table of RestartResult lacks ended | fixed | row added, re-reviewed
T8-M1 | M | design D4 step 5 omits ended | fixed | text corrected, re-reviewed
T8-M2 | M | spec requirement states one line for both cases | fixed | both cases stated, re-reviewed
T8-M3 | M | restart called after O finished gives no ended | fixed | ended set at the call, re-reviewed
T8-M4 | M | no test asserts ended or its absence | fixed | assertions added, re-reviewed
T8-M5 | M | five places say ended only during the restart | fixed | text-only: before or during the restart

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

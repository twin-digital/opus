T1-M1 | M | no failing run shown for refs-write and refs-fault | rejected | the three specs share one label text and one fixture rule; refs failed first and the same change fixes all; no code risk
T1-M2 | M | implementer removed /tmp folders with a glob | rejected | no product effect; the lead gave the rule in the ledger and the briefs of later children forbid it
T2-M1 | M | remote-port wishem identity not stated by a test | rejected | task 2.3 says "port in the process"; remote behavior differs by design and the remote variant checks the picture
T2-M2 | M | new doc comments are single-line | fixed | multi-line in 7576220d
T2-M3 | M | assetComponent copies the list on each call | fixed | no copy in 7576220d
T3-I1 | I | test timeouts below the sum of waits in two UI test files | fixed | tests split, limits above wait sums in 300d1b24
T3-M1 | M | no failing run shown for the cache test | fixed | failing run added to the report in 300d1b24
T3-M2 | M | retrying assertions used for states other than the picture | rejected | the page gives no event for the status text; wait limits are own and below the test timeout
T3-M3 | M | step 8 comment hides the real reason for no cache effect | fixed | comment states the route reason in 300d1b24
T3-M4 | M | page test has a third start that step 14 does not list | rejected | extra coverage of the same step, own test, no cost or risk
T3-I2 | I | step 11 shows 2 by 2 before the stop and after the start | fixed | 3 by 1 before and after the stop, 2 by 2 after the start in 7534aebf; break shows a failing run
T4-I1 | I | loader tests check credentials and signal only in some tests | fixed | expectRequest in every request test in 1592cddb; break shows 26 failures
T4-M1 | M | a throw of new Texture leaves the ImageSource not unloaded | fixed | unload once and entry failed in 1592cddb
T4-M2 | M | a refused entry that waits keeps its old pixels | fixed | pixels reset at the end of the pass in 1592cddb
T4-M3 | M | cache tests wait with 8 fixed microtask ticks | fixed | waits for onChange or close in 1592cddb
T4-I3 | I | no test requires failed with no request for a hash that fails isBytesHash | escalated | audit: spec scenario "A value that is not a hash" exists and Task 5.1 tests each scenario; the lead can close it with no plan change

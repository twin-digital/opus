T1-M1 | M | no failing run shown for refs-write and refs-fault | rejected | the three specs share one label text and one fixture rule; refs failed first and the same change fixes all; no code risk
T1-M2 | M | implementer removed /tmp folders with a glob | rejected | no product effect; the lead gave the rule in the ledger and the briefs of later children forbid it
T2-M1 | M | remote-port wishem identity not stated by a test | rejected | task 2.3 says "port in the process"; remote behavior differs by design and the remote variant checks the picture
T2-M2 | M | new doc comments are single-line | fixed | multi-line in 7576220d
T2-M3 | M | assetComponent copies the list on each call | fixed | core takes the asset list, view-tools calls it with no copy in a03fc657
T3-I1 | I | test timeouts below the sum of waits in two UI test files | fixed | tests split, limits above wait sums in 300d1b24
T3-M1 | M | no failing run shown for the cache test | fixed | failing run added to the report in 300d1b24
T3-M2 | M | retrying assertions used for states other than the picture | fixed | each wait has its own limit in a03fc657, 7f3400a3, 636e5026
T3-M3 | M | step 8 comment hides the real reason for no cache effect | fixed | comment states the route reason in 300d1b24
T3-M4 | M | page test has a third start that step 14 does not list | rejected | extra coverage of the same step, own test, no cost or risk
T3-I2 | I | step 11 shows 2 by 2 before the stop and after the start | fixed | 3 by 1 before and after the stop, 2 by 2 after the start in 7534aebf; break shows a failing run
T4-I1 | I | loader tests check credentials and signal only in some tests | fixed | expectRequest in every request test in 1592cddb; break shows 26 failures
T4-M1 | M | a throw of new Texture leaves the ImageSource not unloaded | fixed | unload once and entry failed in 1592cddb
T4-M2 | M | a refused entry that waits keeps its old pixels | fixed | pixels reset at the end of the pass in 1592cddb
T4-M3 | M | cache tests wait with 8 fixed microtask ticks | fixed | waits for onChange or close in 1592cddb
T4-I3 | I | no test requires failed with no request for a hash that fails isBytesHash | escalated | audit: spec scenario "A value that is not a hash" exists and Task 5.1 tests each scenario; the lead can close it with no plan change
T8-M1 | M | within does not cancel a late start in three-renderers test | fixed | late start closed and awaited in 7f3400a3
T8-M2 | M | some waits have no own limit in two image browser tests | fixed | own limits in 7f3400a3 and 636e5026
T8-M3 | M | two tab.evaluate calls of step 12 have no own limit | fixed | ranOf bounded in 636e5026
T8-M4 | M | workbench-app spec waits (endState, picture, count, context) have no own limit | fixed | bounded in 636e5026
T8-I3 | I | late link cleanup of workbench-app spec is not awaited | fixed | settleLate awaited, socket closed in 636e5026; review 3 has 0 findings
T5-I1 | I | many single-line doc comments in added lines of renderer-pixi | fixed | multi-line in 107d86fc
T5-I2 | I | README Images example not run by any test | fixed | images-example.test.ts runs it and checks the guide snippet in 107d86fc
T5-M1 | M | cache error text differs from the design example | rejected | the spec needs only the hash and the reason
T5-M2 | M | late-load test swallows its wait and cannot fail | fixed | waits for the close; fails without close in 107d86fc
T5-M3 | M | limits public in RendererInternals with one user | fixed | removed in 107d86fc; renderer limit cases use real limits
T6-I1 | I | changeset set lacks the package wishem-workbench-archive | escalated | false finding: the package is @thrashplay/wishem and 898-10 lists it; reviewer 2 confirmed; the lead can close it
T6-M1 | M | chip of the components diagram touches the Table of views box | fixed | chip and lane moved in 836d5d00; render --check passes
T6-M2 | M | single-line doc comments in sample-construct.ts | fixed | multi-line in 836d5d00
T6-M3 | M | header comment of the images spec gives a wrong sum of limits | fixed | 96 s stated and timeout 120 s in 836d5d00
T6-M4 | M | design.md step 13 gives a limit text that differs from the code | fixed | text of the code in 836d5d00

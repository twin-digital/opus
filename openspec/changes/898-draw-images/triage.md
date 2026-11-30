T1-M1 | M | no failing run shown for refs-write and refs-fault | rejected | the three specs share one label text and one fixture rule; refs failed first and the same change fixes all; no code risk
T1-M2 | M | implementer removed /tmp folders with a glob | rejected | no product effect; the lead gave the rule in the ledger and the briefs of later children forbid it
T2-M1 | M | remote-port wishem identity not stated by a test | rejected | task 2.3 says "port in the process"; remote behavior differs by design and the remote variant checks the picture
T2-M2 | M | new doc comments are single-line | fixed | multi-line in 7576220d
T2-M3 | M | assetComponent copies the list on each call | fixed | core takes the asset list, view-tools calls it with no copy in a03fc657
T3-I1 | I | test timeouts below the sum of waits in two UI test files | fixed | tests split, limits above wait sums in 300d1b24
T3-M1 | M | no failing run shown for the cache test | fixed | failing run added to the report in 300d1b24
T3-M2 | M | retrying assertions used for states other than the picture | fixed | not changed to a fixed wait: the retrying assertions stay, and each wait now has its own limit (a03fc657, 7f3400a3, 636e5026); the files that audit 2 found without limits (product-build, pixi-page, settleLate, test timeouts) are fixed in the final fix wave
T3-M3 | M | step 8 comment hides the real reason for no cache effect | fixed | comment states the route reason in 300d1b24
T3-M4 | M | page test has a third start that step 14 does not list | rejected | extra coverage of the same step, own test, no cost or risk
T3-I2 | I | step 11 shows 2 by 2 before the stop and after the start | fixed | 7534aebf put 3 by 1 before and after the stop in one test; e3580824 split the test and lost that; it restarted with the same product, so the value was 2 by 2 again (S-I1); the start test now restarts with a second product whose value is H2: 2 by 2 before the stop, 3 by 1 after the start; a break of ReactPage (the first port stays) fails it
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
F-I1 | I | test guide steps 4 to 8 fail with the two assets of the Setup | fixed | deviation from the ruling of the lead (accepted by the lead): one asset for steps 2 to 8 and 14, and a second product with two values for steps 9 to 11; the browser spec fixture holds one asset and runs steps 2 to 8 (6405536d)
F-I2 | I | step 7 and the stage scenario claim no reload, but the Vite client reloads the page | fixed | text says "with no reload by hand"; no product change; the jsdom test proves the renderer keeps its root element and img (6405536d)
F-I3 | I | two work files committed | fixed | both files removed from the index (a24227c2)
F-M1 | M | .changeset/897-plan.md on the branch | fixed | removed (a24227c2)
F-M2 | M | changesets with more than one change | fixed | one changeset for each change: react tools, bytes url, stub tools, agent guide, sprite, react page, pixi tools, texture cache (6405536d)
F-M3 | M | README says failed is final, and the guide omits the retry after a limit | fixed | README and agent guide say a refused hash loads when a release gives room (6405536d)
F-M4 | M | pixi-page spec waits without own limit, late start not closed | fixed | goto, evaluate, route, close have limits; a late start is closed and awaited with a limit; rmSync in finally (e3580824)
F-M5 | M | product-build page evaluate without own limit | fixed | sizeOf and the marker use within; test limits 80 s and 70 s above their sums (e3580824)
F-M6 | M | settleLate waits without limit and hides the first error | fixed | settleLate ends after LATE_MS and never rejects; the first error is thrown after the cleanup (e3580824)
F-M7 | M | design examples of onError differ from the code | fixed | examples use the form hash: reason with the texts of the code (6405536d)
F-M8 | M | no test for the check that makes no object at a forced update | fixed | test with a create that throws fails with the check off (a68bbf64)
F-M9 | M | architecture row React page lacks sample-product, README sentence unclear | fixed | row names sample-product, README names the React view and has shorter sentences (6405536d)
A2-1 | M | product-build page test waits without own limit | fixed | same as F-M5 (e3580824)
A2-2 | M | triage line of T3-M2 says the waits are fixed | fixed | line corrected (this file)
A2-3 | M | pixi-page waits without own limit | fixed | same as F-M4 (e3580824)
A2-4 | M | settleLate without limit | fixed | same as F-M6 (e3580824)
A2-5 | M | a late start leaves a construct on the port | fixed | late start closed and awaited with a limit in pixi-page and three-renderers (e3580824)
A2-6 | M | test timeouts of 600 s and 400 s | fixed | each wait has a limit of 3 to 4 times its expected time; long tests split; the sum of the limits is below the timeout in each test (e3580824; S-M2 and W2-M1 correct the sums and the timeouts of images.guide.spec.ts and bytes.guide.spec.ts and the timeout of images.guide.ui.test.ts)
A2-7 | M | work files tracked | fixed | same as F-I3 (a24227c2)
A2-9 | M | design strings differ from the code | fixed | same as F-M7 (6405536d)
A2-10 | M | design D2 shows the old argument of assetComponent | fixed | D2 says assetComponent gets { assets } (6405536d)
A2-11 | M | comment of the 256-hash test is wrong | fixed | a loop of loads is one wait with its own limit; comment states it (a68bbf64)
A2-8 | M | the fix of T6-M1 was checked by coordinates only | fixed | the final reviewer looked at the 4 SVGs (ruling of the lead, point 8)
S-I1 | I | the split of step 11 restarts with the same product, so the new state is not shown | fixed | the start test restarts with a product whose value is H2; the failing run with the break "ReactPage keeps the first port" is in .superpowers/898-fix-wave2.txt; the unit test "draws the state of a new link" fails in the same break
S-I2 | I | start.images.guide.test.ts writes a folder to the default Vite cache, and CI is red | open | main with #1040 is merged (no conflict). The check fails: start.images.guide.test.ts alone adds 2 entries to workbench-app/node_modules/.vite (deps_temp_*), because start-bytes-guide.ts calls startWorkbench with no cacheDir. start.test.ts alone adds 19 more. The cache was warm (260 entries), not cold. Needs the lead: pass a cacheDir in start-bytes-guide.ts, and one for the other tests of start.test.ts
S-M1 | M | the comment of G2 says a file for H1 only | fixed | the comment says two hidden blobs and no asset file; no scenario of the specs needs two asset files for steps 9 to 11
S-M2 | M | the limit of images.guide.spec.ts is below the sum of its limits | fixed | sums counted again (expectImage has 3 limits, the hook has 24 seconds); the timeouts are 130, 170, and 170 seconds (workbench-app), 180 seconds (three-renderers), and 80 seconds (bytes.guide.spec.ts)
S-M3 | M | the header of bytes.guide.spec.ts counts 3 limits | fixed | header gives 3 limits of startPlay, 7 for step 9a, and the test limit of 80 seconds (W2-M1 corrects it)
S-M4 | M | triage lines of T3-I2, A2-8, and F-I1 | fixed | lines corrected in this file
S-L1 | M | no test shows that a late start of pixi-page is closed | fixed | the test polled the port and did not hold the start (W2-I1); it is replaced by a test that holds the start
W2-I1 | I | the late start test polls the port and passes with no cleanup and a start of 4 s, or with a start that fails | fixed | the test gives start a held start promise; the callback at the limit releases it; the test awaits the rejection, requires that the late start fulfilled, checks the port once, and closes the construct in finally; no poll, no delay; only the test sets the hold, no product code changed. It fails with (1) no cleanup: port open; (2) no cleanup and a start of 4 s: port open; (3) a start that rejects: "start fails". Runs in .superpowers/898-fix-wave3.txt
W2-M1 | M | the header of bytes.guide.spec.ts is wrong, and 85 s is above the timeout of 80 s | fixed | the timeout is 100 s; the header gives 85 s for the test "a second page of the context", gives the limits WAIT_MS and FETCH_MS, and names page.goto, context.newPage, and direct page.evaluate as calls with no limit of their own
W2-M2 | M | the header of images.guide.spec.ts names step 11 as the longest test | fixed | the header names step 10 (111 s, 120 s with the close), step 11 (96 s, 105 s), and the failed run of step 11 (at most 141 s); the timeout of 145 s stays
W2-M3 | M | the lines of T3-I2 and A2-6 are untrue | fixed | T3-I2 gives the true history of 7534aebf and e3580824; A2-6 names W2-M1

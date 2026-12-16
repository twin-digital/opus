T1-I1 | I | two new tool-server tests written after code, no failing run | fixed | broke the port and showed a failing run, then 2 under-load runs pass; the closed-refusal test stays weak (save-code.test.ts covers it)
T1-M1 | M | design.md D3 order of refusals is stale | fixed | D3 of design.md names the real order of save-code.ts; code kept (ruling)
T2-I1 | I | start test runs and failing route run not evidenced | fixed | 5 runs listed and failing run of the route test shown in T2-fix.txt
T2-M1 | M | non-digit Content-Length answers 413 and has no test | deferred | follow-up: logged by the reviewer, final review
T2-M2 | M | 200 body cast to SaveCodeOutcome with no shape check | deferred | follow-up: logged by the reviewer
T2-M3 | M | order of 405 and 403 untested | deferred | follow-up: logged by the reviewer
T3-C1 | C | applyMarks dispatches without fromProps so onChange loops | escalated | ruling 1662-t3-rulings.txt: real and in scope; fixed by bff5c420d, owner test failed then passed (T3-fix-red.txt), re-review T3-rereview.txt
T3-I1 | I | no test with an owner that keeps state from onChange | fixed | test with an owner that keeps the state from onChange
T3-I2 | I | lintGutter and lint base theme show raw colors | fixed | theme overrides the lint gutter, range, point, and diagnostic colors with tokens; test of the marker color
T3-M1 | M | theme uses the surface token not in the catalog requirement | deferred | follow-up: logged by the reviewer
T3-M2 | M | cursorBlinkRate 0 applies to every editor | fixed | design.md D5 and Risks say no editor cursor blinks; code kept (ruling)
T3-M3 | M | problems are error severity only | deferred | follow-up: logged by the reviewer
T3-I3 | I | no on-disk failing run of the owner test and marker-color test | fixed | T3-fix-red.txt shows both tests failing with the fix reverted (2 failed, 11 passed)

T4-I1 | I | D9 editor does not take the free height (Tabs fill, Page flex) | fixed | ruling 1662-t4-rulings.txt R1/R2; fixed by 133f130ec, red run T4-fix-red.txt, re-review T4-rereview.txt, both test:ui runs pass
T4-M1 | M | tasks.md marks 4.2 done with no test:ui run or baseline | deferred | follow-up: logged by the reviewer; baselines come from CI
T4-M2 | M | one outside path, a second outside change replaces the first message | deferred | follow-up: logged by the reviewer
T4-M3 | M | draft of a file that leaves the code part is never dropped | deferred | follow-up: logged by the reviewer
T4-M4 | M | triage line of T4-I1 still escalated | fixed | set to fixed with the commit
T4-M5 | M | no browser measure of the editor height in Page | deferred | follow-up: logged by the reviewer; Task 6 measures it
T5-M1 | M | one UI run of the style-guide axe tests, no five runs | deferred | follow-up: logged by the reviewer; the specimen joins the existing group test
T5-M2 | M | goTo held by the check returns found and revealCount advances after Cancel | deferred | follow-up: logged by the reviewer
T6-I1 | I | editor min height of 310 px overflows the h-56 specimen boxes, style-guide not rerun | fixed | ruling 1662-t6-rulings.txt R1; fixed by 747fd096c, red run T6-fix-red.txt, re-review T6-rereview.txt, UI runs pass (T6-fix-ui.txt)
T6-M1 | M | README of workbench-app has no entry for the project code-edit | deferred | follow-up: logged by the reviewer
T6-M2 | M | tabindex fix of cm-scroller has no failing run or unit test | deferred | follow-up: logged by the reviewer

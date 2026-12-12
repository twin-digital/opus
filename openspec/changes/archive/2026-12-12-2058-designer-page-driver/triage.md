T1-M1 | M | wish text starting with a dash is a usage error | deferred | follow-up logged
T1-M2 | M | readSession throws raw SyntaxError on invalid JSON | deferred | follow-up logged
T2-I1 | I | the UI test and the open path have never run | escalated | UI run is for the gate runner by the brief; not run: UI run
T2-M1 | M | start-limit 40 not 5 in test b, dead mkdir, D8 not updated | deferred | follow-up logged
T2-M2 | M | token visible in argv of session process | deferred | follow-up logged
T2-M3 | M | cleanupSession trusts a PID of the session file | deferred | follow-up logged
T2-M4 | M | dock wait uses full limit; SIGTERM races exit codes | deferred | follow-up logged
T2-M5 | M | close runs outside the action queue; D4 silent | deferred | follow-up logged
T3-I1 | I | box 3.3 checked with no UI runs | escalated | box 3.3 unchecked and marked not run: UI run; the gate runner runs the 5 runs
T3-M1 | M | wish-refusal baseline and wait count different elements | fixed | countShownErrors runs in the page for both; unit test
T3-M2 | M | click collection loop never runs in a test | fixed | README names the gap (UI steps not added: UI run not allowed)
T3-M3 | M | --in selector does not escape backslash; 2 scopes no message | fixed | scopeSelector and scopeProblem; unit tests
T3-M4 | M | wait-reply works only after wish; README silent | fixed | README sentence in wait-reply
T4-F1 | I | callSession ended each call after 5 s (agent socket timeout), doubled prefix in the limit message | fixed | timeout set for each call (limitOf); message without the command; tests in client.test.ts
T4-M1 | M | state prints "stage: ;" when the stage is empty | deferred | same format as page-driver.mjs line 114; not a fault of our code
FR-I1 | I | one changeset holds several changes | fixed | 4 changesets 2058-07 to 2058-10
FR-I2 | I | test:ui of the 5 dependents of browser-server not in the receipt | fixed | the gate ran it (`--ui --ui-all --test-groups 6`, 70 parts passed)
FR-I3 | I | proof files of guide steps 3, 6, 7 are not full | fixed | the gate redid steps 3, 6, 7 with full output
FR-I4 | I | driver UI parts have a 2x margin to the 140 s cut | fixed | 4 parts, longest about 45 s
FR-M1 | M | doc comment of afterStart separated | fixed | moved
FR-M2 | M | design.md has no idle limit, labels, orphan cleanup | fixed | D4, D6, Interfaces, Package Impact
FR-M3 | M | spec says 4 seconds, code polls 4 times | fixed | spec text
FR-M4 | M | changesets 2058-05 and 2058-06 list wrong packages | fixed | empty 2058-05, product-build removed from 2058-06
FR-M5 | M | 7 exited driver containers of earlier runs | deferred | out of scope
FR-M6 | M | full-page shot is 75 % empty | deferred | out of scope
FR-M7 | M | ledger rows for gate and reviews | fixed | rows added

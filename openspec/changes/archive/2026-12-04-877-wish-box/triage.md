T1-I1 | I | limits of ANSWER_LIMITS untested at limit and limit+1 | fixed | literal-limit table tests on schema, isWishAnswer, tool; re-review confirmed
T1-M1 | M | new one-line doc comments | fixed | made multi-line
T1-M2 | M | closed-session case only with fake isOpen | fixed | two real-session tests added
T1-M3 | M | blank lines in withAnswers doc comment; test name wrong | fixed | edited by sublead, tests pass
T2-M1 | M | lastTurns inline type instead of WishTurn[] | fixed | type changed by sublead, typecheck and turns tests pass
T3-I1 | I | no HTML-as-plain-text test for UndoCheck, WishDock texts | fixed | tests for each text prop; wider source scan; re-review ok
T3-I2 | I | no browser check of the A7 dock layout | fixed | Playwright dock checks at 1280x720 and 320 px, 30-item cases
T3-M1 | M | nothing sets minLines 1 at narrow width | deferred | follow-up in Task 4 (WishTool/Page; design choice)
T3-M2 | M | Callout fill has no test | fixed | unit test added
T3-M3 | M | no test of Size token group and dock-max-height value | fixed | tokens test added
T3-M4 | M | over-long doc comment line in UndoCheck | fixed | wrapped
T3-I3 | I | no test fails when shrink-0 is removed | fixed | unit test on class, jsdom has no layout; re-review ok
T3-M5 | M | send button only checked inside the dock frame | fixed | checked in the viewport too
T4-M1 | M | no undo loading state between accept and result | fixed | undoBusy covers own pending undo; test added
T5-I1 | I | sending never cleared; box stuck working after rewind | fixed | cleared once part holds entry; ownUndo cleared; reload removed; re-review ok
T5-M2 | M | test guide step 4 omits dropped wait turn | fixed | design.md step 4 text added by sublead
T5-M3 | M | style-guide spec run in parts not shown complete | fixed | 183 plus 11 equals 194 tests, all pass
T6-M1 | M | last-turns line checked by prefix only | fixed | exact line asserted; test passes
T6-M2 | M | reply line of the HTML turn not asserted in wish 2 | deferred | follow-up: optional, lead decides (no issue made)

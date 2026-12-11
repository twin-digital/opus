T1-I1 | I | no test for the narrow check specimen at 390 pixels | fixed | test added in style-guide.spec.ts, re-review closed it
T1-M1 | M | edge cases of removal tests: list naming entity twice | deferred | follow-up in the minor log
T1-M2 | M | baselines components-structure missing until the UI run | deferred | follow-up: the UI run takes the baselines
T2-I1 | I | Playwright specs count all nav buttons, now one more | fixed | selectors use li button, re-review closed it
T2-M1 | M | makeId, initialCreate, initialAdd not in the design Interfaces | deferred | follow-up: list them in design.md
T2-M2 | M | Narrow.tsx change and ledger hash only | rejected | no fault, a note of the review
T3-M1 | M | design text names removing as entity or Id, code types Id | deferred | follow-up: edit design.md
T3-M2 | M | group Remove button overlap risk with long legend | deferred | follow-up: the UI run looks at it in both themes and at 390 px
T3-M3 | M | spec scenario A refused removal does not match the code | deferred | follow-up: change the scenario text, the code is better
T3-M4 | M | pending refocus can move focus on a later removal by another client | deferred | follow-up: clear the refocus
T4-M1 | M | rewind seq read from first add-entity, not before step 1 | deferred | follow-up: read it with the link client
T4-M2 | M | fields key expression always undefined, use sample product constants | deferred | follow-up after the UI run
T4-M3 | M | helper check is unused | deferred | follow-up: remove it
T4-M4 | M | steps 3 and 4 depend on state.json not holding the live count | deferred | follow-up: the UI run proves it
T4-M5 | M | step 8 byte-equal state.json is unproven | deferred | follow-up: the UI run proves it
T4-M6 | M | timeout comment counts 100 waits, file has about 55 | deferred | follow-up: fix the comment
T4-M7 | M | README names the test guide of the change | deferred | follow-up: describe the steps directly

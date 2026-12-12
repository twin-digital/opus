T1-I1 | I | no test for the scenario of a label that another type has | fixed | test added in the fix commit, re-review closed it
T1-M1 | M | empty-label tests assert only a non-empty problem list | deferred | follow-up in the minor log
T1-M2 | M | two sibling describe blocks storeInputs in store.test.ts | deferred | follow-up in the minor log
T1-M3 | M | red run in the report gives only totals | deferred | follow-up in the minor log
T1-M4 | M | spec scenario wording differs from the real warning text | deferred | follow-up in the minor log
T2-M1 | M | countText of zero entities and zero assets has no test | deferred | follow-up in the minor log
T2-M2 | M | label checks are case-sensitive and no test states it | deferred | follow-up in the minor log
T3-M1 | M | opening the remove check sets no focus target | deferred | follow-up in the minor log
T3-M2 | M | Drive ignores step errors and missing controls | deferred | follow-up in the minor log
T3-M3 | M | run lock is not reset if send rejects | deferred | follow-up in the minor log
T4-I1 | I | screenshots of type-panel not updated and UI check not run | escalated | brief forbids the UI run; the gate runner runs step 4.3 (test:ui:update, then test:ui)
T4-M1 | M | needless braces JSX container in TypeHeader | deferred | follow-up in the minor log
T4-M2 | M | Remove while the rename form is open drops the form with no focus move | deferred | follow-up in the minor log
T4-M3 | M | no test for focus after Cancel on the rename form | deferred | follow-up in the minor log
T5-M1 | M | no test for entity-list focus fallback after origin new | deferred | follow-up in the minor log
T5-M2 | M | no test that the definition file is written for a new type | deferred | follow-up in the minor log
T5-M3 | M | double send guarded by state not a ref | deferred | follow-up in the minor log
T6-I1 | I | action 4 expects 2 target options, model has 3 | fixed | count set to 3, re-review closed it
T6-M1 | M | afterAll has no guard after beforeAll failure | deferred | follow-up in the minor log
T6-M2 | M | no-input-before-Remove check cannot fail | deferred | follow-up in the minor log
T6-M3 | M | clicks and fills use default timeout not WAIT_MS | deferred | follow-up in the minor log
T6-M4 | M | no check of the running product in the scenario | deferred | follow-up in the minor log
T6-M5 | M | design Step 2 button names differ from real ones | deferred | follow-up in the minor log

## Final review

| ID    | Grade | Finding                                                           | State    | Notes                                                             |
| ----- | ----- | ----------------------------------------------------------------- | -------- | ----------------------------------------------------------------- |
| I1    | I     | one changeset held four changes; two changesets named tests only  | fixed    | three changesets of workbench-app                                 |
| I2    | I     | the guide spec set no action or navigation limit                  | fixed    | `test.use({ actionTimeout, navigationTimeout })`; T6-M3 closed    |
| FR-M1 | M     | the field remove check says "1 entity have"                       | fixed    | has/have by the count; test and spec text changed together        |
| FR-M2 | M     | D2 said that the store refuses a type label that another type has | fixed    | text of design.md                                                 |
| FR-M3 | M     | designer guide said the panel shows the entities                  | fixed    | the panel gives the count                                         |
| FR-M4 | M     | `ui-select.mjs` selects no `test:ui` package for a `core` change  | deferred | flow tool; a follow-up Feature issue, to create when GitHub works |

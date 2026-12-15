T1-I1 | I | report lacks result line per each of five runs | fixed | runs recorded in T1-fixer.txt, text-only fix
T1-M1 | M | ensure throws when the hub refuses the add | deferred | follow-up in the minor log
T1-M2 | M | unreachable guard for hidden undefined in ensureBytes | deferred | follow-up in the minor log
T2-I1 | I | width and height changes of a stage give no change text | fixed | commit 85307f56e, re-reviewed
T2-I2 | I | pick and blank changes of the pipeline give no change text | fixed | commit 85307f56e, re-reviewed
T2-M1 | M | tmp file stays when the rename fails | deferred | follow-up in the minor log
T2-M2 | M | fixer report lacks the failing assertion lines | deferred | follow-up in the minor log
T3-I1 | I | history records a state while a restore hold is open | fixed | commit 9db691102, re-reviewed
T3-M1 | M | run set on a restored stage is in no spec text | deferred | follow-up in the minor log
T3-M2 | M | ensure and copyToProduct optional on Plan and host | deferred | follow-up, Tasks 4 and 5 make them required
T3-M3 | M | hashesOf copied in restore.ts | deferred | follow-up in the minor log
T3-M4 | M | collectGarbage settled check covers only pipelines with plan pictures | deferred | follow-up in the minor log
T4-I1 | I | agent pipeline tests fail after the R4 write of Task 3 | fixed | commit b0beb93d0 rule order, re-reviewed
T4-M1 | M | ambiguous pronoun in guide image-pipeline.md | deferred | follow-up in the minor log
T4-I2 | I | stage added during the follow write runs with empty input | fixed | commit 4842d82dc, re-reviewed
T4-M2 | M | test holds the R4 write with a microtask loop | deferred | follow-up in the minor log
T5-I1 | I | hostOf.ensure edit outside file list, no agent test | fixed | agent-level test added with two break checks
T5-I2 | I | test guide step 10 removes one file, needs four | fixed | text of design.md corrected
T5-M1 | M | ensure=1 with to=product: ensure wins silently | deferred | follow-up (logged in minor log)
T5-M2 | M | start ensure returns first entry only | deferred | follow-up (logged in minor log)
T6-I1 | I | guide step 9 not covered in the browser (count or none) | fixed | design.md step 9 and spec assert Nothing to remove.
T6-I2 | I | writer records intermediate state on hand edit; step 4 gets two rows | fixed | Ruling 1: history.ts check() skips a pipeline whose active is not pushed; test, spec delta, step 4 asserts 1 row
T6-I3 | I | step 5 and step 8 asserts weaker than the guide | fixed | design.md step 8; spec asserts 3 rows
T6-I4 | I | UI spec ran 8 times, five-run check missing | fixed | five-run check: 3 plain, 2 under load, all passed
T6-I5 | I | axe test of group history not run | fixed | axe of history passed (2 of 2 tests)
T6-I6 | I | no failing run before page and specimen tests | fixed | break checks in .superpowers/T6-fix-break.txt
T6-M1 | M | picture menu trigger shows text, no icon | deferred | follow-up (logged in minor log)
T6-M2 | M | all-images dialog text and singular count wording | deferred | follow-up (logged in minor log)
T6-M3 | M | states read does not wait for the writer | deferred | follow-up (logged in minor log)
FR-I1 | I | the garbage collect used the state of the open of the dialog | fixed | 3 tests in ProductTool.pipeline.test.tsx; all fail with the old code
FR-M1 | M | history lists are empty until the first read | deferred | follow-up (logged in minor log)

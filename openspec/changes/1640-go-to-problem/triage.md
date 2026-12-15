T1-I1 | I | tables screenshot never focuses a row, so no focus ring baseline | fixed | ForcedRow in the specimen, commit 606aa920; baselines come from CI
T1-M1 | M | behavior test uses focus() and no Tab press | fixed | ruling 2 of 1640-t1-rulings.txt, in the same fix commit
T1-M2 | M | onClick skips activation for any non-collapsed selection | deferred | follow-up, logged by the reviewer
T1-M3 | M | ForcedRow doc comment says wrapper attribute | deferred | follow-up, logged by the re-reviewer
T2-M1 | M | script and sidecar both gone says no place, not gone | deferred | follow-up, logged by the reviewer
T2-M2 | M | no test for rule 1 gone falling through to rule 2 | deferred | follow-up, logged by the reviewer
T3-I1 | I | new browser test has no failing run and no five-run lines | fixed | evidence in .superpowers/T3-browser-runs.txt, no code change; re-review found 0
T3-M1 | M | go-to does not select the Game tab | deferred | follow-up, logged by the reviewer
T3-M2 | M | initialSelected calls onGoTo in a state initializer | deferred | follow-up, logged by the reviewer
T4-I1 | I | product baselines components-product-{light,dark}.png not committed | fixed | ruling 2, baselines of the four groups from CI run 49600524776, images looked at
T4-I2 | I | new browser test has no failing run and no five-run lines | fixed | ruling 2, evidence in .superpowers/T4-browser-runs.txt; re-review found 0
T4-I3 | I | mark does not end at close of type panel, README and spec say it does | fixed | ruling 3, commit c083649bb; re-review found 0
T4-M1 | M | go-to block of ProductTool sets state five times during render | deferred | follow-up, logged by the reviewer
T4-M2 | M | EntityInspector wraps each FieldRow in a new div, no layout test | deferred | follow-up, logged by the reviewer
T5-I1 | I | changed step 7 of type-panel guide has one run, no five-run lines | fixed | ruling 1, evidence in .superpowers/T5-type-panel-runs.txt; re-review found 0
T5-M1 | M | markedLine memo keys on n and file, same n new line not moved | deferred | follow-up, logged by the reviewer
T6-I1 | I | three changed guide specs have one run each, no five-run lines | fixed | five runs of each spec in T6-grid-runs.txt (Ruling 1)
T6-I2 | I | guide results of step 3 not seen by hand, some checked by no test | fixed | assertions added to problem-selection, step 7 reworded, T6-guide-results.txt (Ruling 2)
T6-I3 | I | eight statements of the designer guide section had no recorded proof | fixed | each statement names its test in T6-guide-results.txt; panel-close and mark-colour assertions added to problem-selection
T6-M1 | M | e2e-server mode test matches strings of source text | deferred | follow-up, logged by the reviewer

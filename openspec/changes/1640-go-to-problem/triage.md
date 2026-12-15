T1-I1 | I | tables screenshot never focuses a row, so no focus ring baseline | fixed | ForcedRow in the specimen, commit 606aa920; baselines come from CI
T1-M1 | M | behavior test uses focus() and no Tab press | fixed | ruling 2 of 1640-t1-rulings.txt, in the same fix commit
T1-M2 | M | onClick skips activation for any non-collapsed selection | deferred | follow-up, logged by the reviewer
T1-M3 | M | ForcedRow doc comment says wrapper attribute | deferred | follow-up, logged by the re-reviewer
T2-M1 | M | script and sidecar both gone says no place, not gone | deferred | follow-up, logged by the reviewer
T2-M2 | M | no test for rule 1 gone falling through to rule 2 | deferred | follow-up, logged by the reviewer
T3-I1 | I | new browser test has no failing run and no five-run lines | fixed | evidence in .superpowers/T3-browser-runs.txt, no code change; re-review found 0
T3-M1 | M | go-to does not select the Game tab | deferred | follow-up, logged by the reviewer
T3-M2 | M | initialSelected calls onGoTo in a state initializer | deferred | follow-up, logged by the reviewer

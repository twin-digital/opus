T1-I1 | I | task process kills a partial task after 5 s | fixed | commit 56583031e, re-reviewed
T1-I2 | I | stop at the time limit drops pending marks | fixed | commit 56583031e, re-reviewed
T1-M1 | M | no test that later inputs keep the 10 s wait | deferred | follow-up logged
T1-M2 | M | TaskView has no stopping for a view | deferred | follow-up logged
T1-I3 | I | kill at 12 s fails a task started after 10 s | fixed | fix round 2, ruling T1-I3, re-reviewed
T1-I4 | I | delta spec lacks the change of the pending rule | fixed | fix round 2, ruling T1-I4, no re-review
T1-M3 | M | no test that a plain stopped task keeps the process | deferred | follow-up logged
T1-M4 | M | README and TSDoc of close are stale | deferred | follow-up logged
T2-I1 | I | fake service gives usd 0, not 0.08 | fixed | commit b399af7b6, re-reviewed
T2-I2 | I | the --hold test has no waiting request at SIGTERM | fixed | commit b399af7b6, re-reviewed
T2-I3 | I | delta spec adds only, main spec becomes false | escalated | the fix changes a specification, the lead decides
T2-M1 | M | no test of the order of fail-at and failNext | deferred | follow-up logged

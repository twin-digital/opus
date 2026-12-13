T1-I1 | I | a partial run of an each stage never retries failures | fixed | ruling R14, commit 10c1b21e7, re-reviewed
T1-M1 | M | add true after a changed setting keeps old outputs | fixed | ruling R15, commit 10c1b21e7, re-reviewed
T1-M2 | M | png.decode rejects some 1 or 2 pixel pictures | deferred | follow-up in the minor log, limit of fast-png
T1-M3 | M | no test decodes packed rows under 8 bits | deferred | follow-up in the minor log
T1-M4 | M | some tests never failed on their own assertion | deferred | follow-up in the minor log, break checks show they fail
T1-M5 | M | a failed hash also in pictures stays in output | deferred | follow-up in the minor log, no planned stage does this
T2-I1 | I | R6 resends run after each failed Result run | fixed | ruling R16, commit 1323d82c8, re-reviewed
T2-I2 | I | docs-check is red until Task 7 adds the dependency | fixed | ruling R17, commit 1323d82c8, re-reviewed
T2-M1 | M | no problem for a stage after the result stage | deferred | follow-up in the minor log, design Risks line has no spec
T2-M2 | M | disabled stage input labels can name the wrong stage | deferred | follow-up in the minor log
T2-M3 | M | no test pins the failed mark rule for interrupted | fixed | ruling R16 puts its tests in the fix round, commit 1323d82c8
T2-M4 | M | no test for disabled working stage and sized rule | deferred | follow-up in the minor log
T2-I3 | I | failed R2 run of Result leaves pipeline unsettled for good | escalated | plan gap of R2 and R16, the lead rules before task 4
T2-M5 | M | settled requirement names only the mark, not the size | deferred | follow-up in the minor log
T2-M6 | M | new R7 sentence reads as if for longer pipelines too | deferred | follow-up in the minor log
T3-I1 | I | newImageAsset with a name is refused with no Name field | fixed | ruling R20, commit fd9a2122b, re-reviewed
T3-I2 | I | setStage does not copy hashes of image-list settings | fixed | commit a200491d1, re-reviewed
T3-M1 | M | a refused Plan names no argument | deferred | follow-up in the minor log, does not block task 6
T3-M2 | M | setStage with only the flag records an empty write | deferred | follow-up in the minor log
T3-M3 | M | moveStage can lose a write between remove and add | deferred | follow-up in the minor log
T3-M4 | M | setStage accepts an empty stage name | deferred | follow-up in the minor log
T3-M5 | M | four tests have no failing run before the code | deferred | follow-up in the minor log, break checks show they fail
T3-M6 | M | no test has two settings with hashes in one setStage | deferred | follow-up in the minor log
T3-M7 | M | name refused for own name field, type Name bare | deferred | follow-up in the minor log, literal text of R20
T3-M8 | M | no test pins the empty name case of the refusal | deferred | follow-up in the minor log

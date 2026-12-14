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
T2-I3 | I | failed R2 run of Result leaves pipeline unsettled for good | fixed | ruling R19, commit 284bb483c, reviewed in the task 4 review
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
T4-I1 | I | a rewind keeps the failed mark, so no run | fixed | commit b8d8ea291, re-reviewed
T4-I2 | I | the inputs of the reconciler make undo of a wish fail | fixed | ruling R21, step 6.0, commit d4183a56c, reviewed in the task 6 review
T4-M1 | M | R7 with a disabled File stage keeps the edit | deferred | follow-up in the minor log
T4-M2 | M | a plain task stage type repeats the run with no end | deferred | follow-up in the minor log
T4-M3 | M | close during a copy does not stop the input | deferred | follow-up in the minor log
T4-M4 | M | a disabled pipeline entity gets a refused run each input | deferred | follow-up in the minor log
T4-M5 | M | a stage type that is not loaded is skipped | deferred | follow-up in the minor log
T4-M6 | M | a first picture after R5 is overwritten with magenta | deferred | follow-up in the minor log
T4-M7 | M | two conditions of R2 and R7 have no test | deferred | follow-up in the minor log
T4-M8 | M | one new test has no failing run | deferred | follow-up in the minor log
T5-I1 | I | a clashing project script breaks tasks while running | fixed | commit 80a1b4a65, re-reviewed
T5-I2 | I | installed workbench cannot load .ts stages in node_modules | fixed | ruling R22, commit 836fffb8e, re-reviewed
T5-I3 | I | set digest and codeDigests differ with built-in scripts | fixed | ruling R23, commit 836fffb8e, re-reviewed
T5-M1 | M | add true on a result stage gives two pictures | deferred | follow-up in the minor log
T5-M2 | M | turbo test cache does not see the stages folder | deferred | follow-up in the minor log
T5-M3 | M | built-in digests differ between load and digest read | deferred | follow-up in the minor log, no code compares them
T5-M4 | M | spec scenario names a code part with Widget alone | deferred | follow-up in the minor log, code is right
T6-C1 | C | undo of a pipeline wish refused by bytes/add | escalated | ruling R24, fixed in commit 6056ab9d7, re-reviewed
T6-I1 | I | setStage of target moves a pipeline to another asset | fixed | ruling R25, commit 6056ab9d7, re-reviewed
T6-I2 | I | two check-program tests fail from a wide png filter | fixed | ruling R26, commit 6056ab9d7, re-reviewed
T6-M1 | M | some new tool branches have no test | deferred | follow-up in the minor log
T6-M2 | M | design example shows the label in type | deferred | follow-up in the minor log
T6-I3 | I | delta specs still call target a setting of Result | fixed | text only fix, commit 0247c5b10
T6-I4 | I | change bar undo picks the write of the reconciler | escalated | design choice, the lead rules before task 7
T6-M3 | M | refusal requirement still names the asset bytes | deferred | follow-up in the minor log
T8-M1 | M | three documents still give ten field types | deferred | follow-up in the minor log
T8-M2 | M | core README warning path text reads as contradiction | deferred | follow-up in the minor log
T9-M1 | M | no panel test covers files or other models of scope | deferred | follow-up logged by the reviewer
T9-M2 | M | README says each changed row shows Keep live value | deferred | follow-up logged by the reviewer
T9-M3 | M | focus goes to the body when Show all goes away | deferred | follow-up logged, the specs give no rule
T9-M4 | M | step 9.2 is ticked but axe did not run | deferred | follow-up logged, CI of PR 2347 runs axe
T10-M1 | M | design example shows reason refused, code gives invalid | deferred | follow-up logged by the reviewer
T10-M2 | M | replay helper makes the update subsystem with no isPerson | deferred | follow-up logged by the reviewer
T10-M3 | M | one proxy test passed before the code, not reported | deferred | follow-up logged by the reviewer
T11-I3 | I | no test covers the part code in pipelines.ts | fixed | e25a14805, re-review 0 Important
T11-M1 | M | stage error text names a missing key stage wrongly | deferred | follow-up logged by the reviewer
T11-M2 | M | scripts README does not name sidecar member code | deferred | follow-up logged by the reviewer
T11-M3 | M | no failing run for two loader and reader tests | deferred | follow-up logged by the reviewer
T11-M4 | M | fix report quotes no failing line for first test | deferred | follow-up logged by the re-reviewer
T11-I1 | I | free stage runs without end with old task code | fixed | 5e2a4dc08, closed by the Task 12 review
T11-I2 | I | failed free stage does not run after code change | fixed | R1, 9efe961cc, re-review 0 Important
T12-C1 | C | run goes before the reload, new code never runs | escalated | lead ruled R1, fixed in 9efe961cc, re-review closed it
T12-M1 | M | refused run of disabled entity counts as last try | deferred | follow-up logged by the reviewer
T12-M2 | M | no test of bad blank color with an input | deferred | follow-up logged by the reviewer
T12-M3 | M | no test that idle entry gives no last try | deferred | follow-up logged by the reviewer
T12-M4 | M | run-rules scenarios and D6 diagram omit retry after a load | deferred | follow-up logged by the re-reviewer
T12-M5 | M | step 12.5 text of (b) and failing claim are not true | deferred | follow-up logged by the re-reviewer
T13-M1 | M | A pipeline that is never listed can claim a stage | deferred | follow-up logged
T13-M2 | M | A stage on a disabled entity leaves the pipeline not settled | deferred | follow-up logged
T13-M3 | M | No test of claim order and of append at the end | deferred | follow-up logged
T13-M4 | M | Two new tests have no failing run | deferred | follow-up logged
T13-M5 | M | The report does not name two removed tests | deferred | follow-up logged
T14-I1 | I | a run approval is not bound to what was asked | fixed | lead ruled R1, 8d38d22e0, re-review 0 Important
T14-M1 | M | no test of the stage and asset of a joined call | deferred | follow-up logged by the reviewer
T14-M2 | M | the runStage description does not tell about the question | deferred | follow-up logged by the reviewer
T14-M3 | M | setStage in the same tick passes the run check | deferred | follow-up logged by the re-reviewer
T14-M4 | M | no test of component in the approval comparison | deferred | follow-up logged by the re-reviewer
T15-C1 | C | new definition files break 8 tests of workbench and command | escalated | Critical, stop, the lead rules
T15-I1 | I | guide says a hand change of the size does not stay | escalated | open at the stop of T15-C1
T15-I2 | I | step 12 test fails on any uncommitted workbench change | escalated | open at the stop of T15-C1
T15-M1 | M | time comment of start test has wrong count and sum | deferred | follow-up logged by the reviewer
T15-M2 | M | turbo can cache a pass of repository-model test | deferred | follow-up logged by the reviewer

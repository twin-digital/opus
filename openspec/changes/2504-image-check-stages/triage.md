T1-M1 | M | pair loops over bytes, not pixels | deferred | follow-up: logged by the reviewer
T1-M2 | M | alpha reports corners 0 when not measured | deferred | follow-up: logged by the reviewer
T1-M3 | M | the check types exist in two files with no link | deferred | follow-up: logged by the reviewer
T2-I1 | I | use-pipeline.test.ts holds old stage type list | fixed | derived list, commit 02799518e; re-review confirmed
T2-M1 | M | tasks.md names SizeCheck.ts, file is Size check.ts | fixed | tasks.md corrected in 02799518e
T2-M2 | M | no test for the scenario An automatic run | deferred | follow-up: logged by the reviewer
T2-I2 | I | read-sources.test.ts holds old stage name list | fixed | derived from the stages folder, commit b83c6dba; re-review confirmed
T2-I3 | I | recorded-library.child.test.ts holds old stage name list | fixed | derived from the stages folder, commit b83c6dba; re-review confirmed
T3-I1 | I | e2e-server.modes.test.ts hard-codes 6 definition files | fixed | derived from builtInDefinitions, ruling 2504-t3-rulings; re-review confirmed
T4-I1 | I | guide section gives no meaning or unit of the settings | fixed | settings lists added, ruling 2504-t4-rulings, commit 685587c98; re-review confirmed
T4-M1 | M | guide test asserts only some defaults | deferred | follow-up: logged by the reviewer
G-1 | I | readPipeline gave no state (result) of a check stage; guide steps 2 to 4 used wishem new | fixed | stateOf in read.ts, guide steps replaced, ruling 2504-gate-rulings
F-I1 | I | a picture that passes after a drop lost the notes of make (no check pass) | fixed | stage.ts gives the notes of make, spec delta stage-contract, ruling 2504-final R1
F-I2 | I | empty ui selection of the receipt | no change | correct selection by ruling 2504-final R2
F-M1 | M | README row of builtInDefinitions lacked the set check stage types | fixed | ruling 2504-final R3
F-M2 | M | no changeset for the state field of readPipeline | fixed | .changeset/2504-06-read-pipeline-state.md
F-M3 | M | design bump types differ from the changesets | fixed | design Package Impact aligned
F-M4 | M | see the log of the reviewer | deferred | follow-up: logged by the reviewer

# SDD ledger — plan: openspec/changes/2334-stage-types/tasks.md

## Pre-flight (plan against main at aacfb41a6)

The plan fits the code. The interfaces that it consumes exist (`STAGE_FIELDS`, `StageSidecar`, `stageTypesOf`). Differences:

- `readPipeline` gives `The stage type <label> has no script.` for a stage with no script (`openspec/specs/wishem/image-pipeline/pipeline-model`). The new requirement "A stage whose stage type is gone" gives a different text for the same state.
  - Ruling: the new text replaces the old text for an item of `stages` whose type has the standard fields and no script. The item stays out of `stages` of the view. Task 2 adds the MODIFIED delta of `pipeline-model` — the new requirement is the plan of this change — a wrong ruling costs one message and one delta.
- `design.md` test guide step 6 says that the row `Flip` shows the problem. A skipped item has no row. Report to the lead agent.
- The agent code checker does not call `checkScripts`. Task 2 must give the stage problems in the check (design D2).

## Tasks

- Task 1: complete (commits 0ead62b..382f5ae, review clean, T1-M1 deferred)
- Task 2: complete (commits 06fb83c..cc22224, review clean, T2-M1 to T2-M6 deferred)
  - Ruling: the code check permits the value import `stage` of `@thrashplay/wishem-scripts`, with a `code-check` delta — the script of design "Examples" cannot pass `writeScript` without it — a wrong ruling costs one check rule and one delta.
- Task 3: complete (commits fd49907..8a86ded, review clean, T3-M1 to T3-M4 deferred)
  - Ruling: `deriveStageType` also refuses a name with no first letter, the name `File` or `Pipeline`, and an existing script or view of the name — the plan is silent and each prevents an overwrite or a broken file — a wrong ruling costs three refusals.
- Task 4: complete (commits 939a1e5..d66e4ca, review clean after fix round 1, T4-M1 and T4-M6 deferred)
  - The whole `test` of `workbench-app` exits 124 at the 140 s limit: not complete. Its new and changed test files pass.
- Ruling: design step 6 and the undo scenario corrected (gate ruling R1)
- Ruling: test guide steps 4 to 6 replaced with program checks (gate ruling 2 R1)

## For the lead agent

- Design test step 6 and the scenario "The undo of the wish that made the type" expect the gone-stage problem. An undo is a rewind that also removes each later stage.
- The main spec `wishem/agent/guide` ("What a script can import") names only `task`. The change has no delta for it.
- Test guide steps 4 to 6: not run: no real agent run in the brief. Node.js 24: not run: not installed.

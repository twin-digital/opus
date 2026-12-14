# SDD ledger — plan: openspec/changes/2334-stage-types/tasks.md

## Pre-flight (plan against main at aacfb41a6)

The plan fits the code. The interfaces that it consumes exist (`STAGE_FIELDS`, `StageSidecar`, `stageTypesOf`). Differences:

- `readPipeline` gives `The stage type <label> has no script.` for a stage with no script (`openspec/specs/wishem/image-pipeline/pipeline-model`). The new requirement "A stage whose stage type is gone" gives a different text for the same state.
  - Ruling: the new text replaces the old text for an item of `stages` whose type has the standard fields and no script. The item stays out of `stages` of the view. Task 2 adds the MODIFIED delta of `pipeline-model` — the new requirement is the plan of this change — a wrong ruling costs one message and one delta.
- `design.md` test guide step 6 says that the row `Flip` shows the problem. A skipped item has no row. Report to the lead agent.
- The agent code checker does not call `checkScripts`. Task 2 must give the stage problems in the check (design D2).

## Tasks
- Task 1: complete (commits 0ead62b..382f5ae, review clean, T1-M1 deferred)

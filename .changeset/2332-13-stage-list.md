---
'@thrashplay/wishem-image-pipeline': minor
---

The field `stages` of the pipeline component gives the stages and their order. `readPipeline` skips an item of the list
that is not a stage, with a problem. `PipelineState` has the member `files`, and `StageType` has the member `offered`:
`stageTypesOf` also gives a script with no key `stage`, and `addStage` refuses it. `setStage` refuses an empty name.

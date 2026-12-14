---
'@thrashplay/wishem-agent': minor
'@thrashplay/wishem-workbench-app': patch
---

The pipeline tools of the agent agree with the pipeline component.

- `setResult` replaces `setAssetSize`, and `keepOutput` keeps the output of a stage with no run.
- `readPipeline` takes `wait` and `timeout`, and gives the result of the pipeline.
- `runStage` and `stopStage` take no `stage` for the pipeline component.
- `addStage` offers only the types with the key `stage`.
- No tool changes the type `Pipeline`.
- The guide and the system prompt give the terms of the pipeline component.
- `runStage` asks the designer before each run of a stage that costs money. `agent/ask` takes the kind `run`.
- The wish box shows the run question, and `call-tools.ts` takes `--answer`.

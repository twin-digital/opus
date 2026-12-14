---
'@thrashplay/wishem-agent': minor
'@thrashplay/wishem-image-pipeline': minor
---

The agent gets the tool `addStageType`, and `writeScript` accepts the key `stage` of the sidecar. A stage script imports `stage`, and the check gives its problems. `removeComponentType` refuses a stage type that a pipeline uses. A stage whose script is gone has its own problem text.

The check texts name the values `task` and `stage` as the value imports of `@thrashplay/wishem-scripts`.

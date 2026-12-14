---
'@thrashplay/wishem-image-pipeline': minor
---

The type `Pipeline` takes the place of the stage type `Result`. It holds the size, the blank color, and the pick. Add the
actions `setResult` and `keepOutput`. The reconciler sends one run for each source hash and script set. Remove `RESULT_TYPE` and
`setAssetSize`.

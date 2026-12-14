---
'@thrashplay/wishem-image-pipeline': patch
---

The reconciler keys its last try on the source hash and the digest of the script set, so a stage runs again after
`update/reload`. `PipelineState` has the member `digest`, and a failed or interrupted run of a different script set does
not count as settled.

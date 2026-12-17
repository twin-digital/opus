---
'@thrashplay/wishem-scripts': minor
'@thrashplay/wishem-agent': patch
---

`stage()` sets the mark `STAGE_MARK` on its `run` task. The check of a stage script requires this mark, so a `run` made with `task()` fails. The check of a stage sidecar names each standard field that the prop map does not map.

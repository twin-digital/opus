---
'@thrashplay/wishem-image-pipeline': patch
'@thrashplay/wishem-agent': patch
'@thrashplay/wishem-workbench-app': patch
---

The pipeline history gets `ready()`. `listStates`, `removePictures`, and `collectGarbage` wait for the history file before they read the states.

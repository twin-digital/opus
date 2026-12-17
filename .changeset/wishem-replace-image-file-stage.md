---
'@thrashplay/wishem-workbench-app': patch
'@thrashplay/wishem-image-pipeline': patch
'@thrashplay/wishem-agent': patch
'@thrashplay/wishem-docs-check': patch
'@thrashplay/wishem-image-trial': patch
'@thrashplay/wishem': patch
'@thrashplay/wishem-three-renderers': patch
---

`Replace image` of an image asset sets `file` of the first stage of its pipeline when that stage is a `File` stage. The new picture is no longer lost when the pipeline has more stages.

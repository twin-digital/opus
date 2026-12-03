---
'@thrashplay/wishem-agent': minor
'@thrashplay/wishem-workbench-app': minor
'@thrashplay/wishem': patch
---

Add the tools `writeScript` and `writeView`: each checks the code with the state, then writes the code and the sidecar as one `set-files` input of the wish. The `start` script marks the views of an installed workbench as only read.

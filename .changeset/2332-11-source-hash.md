---
'@thrashplay/wishem-scripts': minor
'@thrashplay/wishem-image-pipeline': minor
'@thrashplay/wishem-update': patch
'@thrashplay/wishem-agent': patch
'@thrashplay/wishem-workbench-app': patch
'@thrashplay/wishem-construct-manager': patch
---

The source hash of a stage holds the code hash of the script of its type. A stage costs money when its script has a
secret, and the key `stage` of a sidecar has no entry `run`.

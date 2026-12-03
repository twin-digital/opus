---
'@thrashplay/wishem-host-nodejs': patch
'@thrashplay/wishem-workbench-app': patch
---

Fix `describeBytes`. It now checks the full signature of a PNG and a JPEG. Bytes with a wrong signature are no image.

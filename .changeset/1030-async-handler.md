---
'@thrashplay/wishem-update': patch
'@thrashplay/wishem-construct-manager': patch
'@thrashplay/wishem-agent': patch
'@thrashplay/wishem-scripts': patch
---

A handler that returns a promise is a fault of the script. The construct pauses, and a later rejection of the promise no longer ends the process.

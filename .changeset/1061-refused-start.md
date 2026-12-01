---
'@thrashplay/wishem-update': patch
---

The scripts port sends `update/start` again when a rewind or a resume comes in the turn of a refused or rejected start and leaves `begun` `false` with no fault. It sends no second start when the port is closed or the hub does not run.

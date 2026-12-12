---
'@thrashplay/wishem-change-check': minor
'@thrashplay/wishem-docs-check': patch
'@thrashplay/wishem-designer-driver': patch
---

Add the command `wishem-change-trial`. It gives the change requests of a trial one at a time, waits for a quiet workbench, runs the play tests and the checks, keeps the count of tries, and puts the reference pieces in place after the third failed try. The command `wishem-driver state` also prints the line `agent: busy` or `agent: idle`.

---
'@thrashplay/wishem-scripts': patch
---

Add `recordLinkedVersions` to the entry `node`: it records the base version of each package that a start record lacks, and `packagesForNewProcess` uses that base.

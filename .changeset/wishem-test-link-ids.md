---
'@thrashplay/wishem-workbench-app': patch
---

Each link of a browser test has its own subsystem IDs. A test no longer fails with `A subsystem ID is in use` when it opens a link before the hub sees the close of the last link.

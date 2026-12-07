---
'@thrashplay/wishem-workbench-app': patch
'@thrashplay/wishem': patch
---

When the workbench has the option `cacheDir`, the close waits for the dependency optimizer. The optimizer writes no file in that folder after the close.

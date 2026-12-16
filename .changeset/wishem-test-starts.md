---
'@thrashplay/wishem-workbench-app': patch
---

The unit tests of the workbench start faster: the view tests share one Vite cache in each file, and the started processes share one Node.js compile cache.

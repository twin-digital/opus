---
'@thrashplay/wishem-workbench-app': patch
---

The tests of the start script and of the static server do not fail when a different process takes a port. The static server prints its port when it listens.

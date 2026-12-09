---
'@thrashplay/wishem-workbench-app': patch
---

The tests of the start script wait for the start of a product construct with no limit of their own. The tests of a refused start do not examine a port that the start does not bind.

---
'@thrashplay/wishem-construct-manager': patch
'@thrashplay/wishem-workbench-app': patch
'@thrashplay/wishem-command': patch
'@thrashplay/wishem-product-build': patch
---

The check of the product scripts no longer counts the start of its child process in the limit of 5 seconds. The child process has 20 seconds to start the check.

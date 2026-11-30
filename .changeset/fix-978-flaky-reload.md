---
'@thrashplay/wishem-scripts': patch
'@thrashplay/wishem-construct-manager': patch
---

A helper file that is gone before the scan reads it no longer fails the scan of the scripts folder. The reload tests of the script host wait for their own events.

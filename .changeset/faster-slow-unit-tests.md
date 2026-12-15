---
'@thrashplay/wishem-art-judge': patch
'@thrashplay/wishem-agent': patch
'@thrashplay/wishem-workbench-app': patch
---

Make slow unit tests faster: the fake model converts each colour one time, and two tests wait for shorter time limits.

---
'@thrashplay/wishem-image-trial': patch
'@thrashplay/wishem-image-pipeline': patch
---

The frame-difference gate of the image trial takes 15 to 55 percent of the pixels for `enemy-a`, `enemy-b`, and `enemy-c`. The explosion takes 15 to 60 percent for the first two steps and 15 to 100 percent for the last step (`explosionDifferMaxLast`). The new gate `sizeSteady` runs on each animation but the explosion: the opaque pixel count varies by at most 1.30 times, and the height of the opaque box varies by at most 10 percent. The gate set of a run must have the check `sizeSteady`.

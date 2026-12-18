---
'@thrashplay/wishem-image-pipeline': patch
'@thrashplay/wishem-image-trial': patch
---

The `growth` check needs growth from frame 1 to frame 3 and a smaller last frame. The `frames` check has the setting `silhouette`, and the final check gives the explosion its own range with `explosionDifferMin` and `explosionDifferMax` (15 to 40). The defaults are 8 to 25 for `frames` and 13.5 for `contrast.lightness`.

---
'@thrashplay/wishem-image-pipeline': patch
'@thrashplay/wishem-workbench': patch
---

Add the type `Services` with the field `image`, and let `Generate` read it and send the header `x-wishem-target` (#2506).

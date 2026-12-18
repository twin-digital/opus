---
'@thrashplay/wishem-image-trial': patch
'@thrashplay/wishem-image-pipeline': patch
---

The judge of the image trial runs its calls at the same time (`judge.concurrency`, default 4, with a fall-back on a rate limit error), and `submit` keeps each picture result in the folder of the run, so a next submit judges only the pictures that changed.

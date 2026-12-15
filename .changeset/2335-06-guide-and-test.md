---
'@thrashplay/wishem-agent': minor
'@thrashplay/wishem-workbench-app': patch
'@thrashplay/wishem-image-pipeline': patch
'@thrashplay/wishem-fake-image-service': patch
---

Record the real answers of PixelLab for `generate-image-v2` and `edit-images-v2` in the guide topic `pixellab`, and describe `Generate`, `setReferences`, and the costs in the topic `image-pipeline`.

A completed background job holds its pictures in `last_response.images`; the stage and the fake image service follow this form. `deriveStageType` copies the helper files of the script and of the view, skips a file with the same content, and refuses a file with a different content. A refine of `Generate` sends no reference. A run keeps at most `count` pictures, and the estimate counts requests. The fake image service has the option `pictures`. The browser test of the stage `Generate` is `tests/generate.guide.spec.ts`.

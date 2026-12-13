---
'@thrashplay/wishem-workbench-app': minor
'@thrashplay/wishem': minor
'@thrashplay/wishem-agent': patch
'@thrashplay/wishem-command': patch
'@thrashplay/wishem-docs-check': patch
'@thrashplay/wishem-pixi-page': patch
'@thrashplay/wishem-product-build': patch
'@thrashplay/wishem-renderer-godot': patch
'@thrashplay/wishem-three-renderers': patch
'@thrashplay/wishem-trial-game': patch
'@thrashplay/wishem-workbench': patch
---

Run the image pipeline in the workbench: add the stage types of Wishem at the start, load their scripts, and keep the rules of each pipeline. The workbench archive holds the stage scripts, and the type `Image` of a new project has the fields `width` and `height`. The undo of the last change skips the inputs of the reconciler.

---
'@thrashplay/wishem-product-build': minor
'@thrashplay/wishem-command': minor
'@thrashplay/wishem': minor
---

A product build with a page waits for the player: the time starts with `running` false, and the construct process pauses it when the last page link closes. `run.mjs` passes `--godot` to `construct.mjs`. A build with no page, and a run with `--godot`, start the time at once.

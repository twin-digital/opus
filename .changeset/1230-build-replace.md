---
'@thrashplay/wishem-product-build': minor
'@thrashplay/wishem-command': minor
'@thrashplay/wishem': minor
---

Add `wishem build --replace`. It replaces an earlier build after the checks pass. The message for an existing `--out` names the fix. `wishem build` refuses an `--out` that is a link. `--replace` refuses an input folder in `--out` and an `<out>.tar.gz` that is a folder.

---
'@thrashplay/wishem-product-build': patch
'@thrashplay/wishem-command': patch
---

Keep the earlier build when a build with `--replace` fails. The build runs in `<out>.building` and replaces the earlier build with renames after every step passes. Refuse an `--out` folder in an input folder.

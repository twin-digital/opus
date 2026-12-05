---
'@thrashplay/wishem-product-build': patch
'@thrashplay/wishem-command': patch
---

Keep the earlier build when a build with `--replace` fails. The build runs in `<out>.building` and replaces the earlier build with renames after every step passes. Refuse an `--out` folder in an input folder. The next build moves an earlier build back from `<out>.earlier` after a stop in the swap. The build removes `<out>.building` and `<out>.earlier` only when it made them. Refuse an input folder in `<out>.building` or `<out>.earlier`.

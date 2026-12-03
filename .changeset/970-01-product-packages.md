---
'@thrashplay/wishem-product-build': minor
'@thrashplay/wishem-command': patch
'@thrashplay/wishem-construct-manager': patch
---

Build a product with packages. `wishem build` bundles the product packages that the product scripts import into `construct.mjs`, names them in `THIRD-PARTY-NOTICES.txt`, and stops with the reason `packages` when a package of `dependencies` is not installed by the workbench. Extend the layout helper `script-packages-support` of `construct-manager` (a `LICENSE` in each package, the links of a package, scoped names, and a `version` option).

---
'@thrashplay/wishem-product-build': minor
'@thrashplay/wishem-workbench-app': patch
'@thrashplay/wishem-command': patch
'@thrashplay/wishem-agent': patch
'@thrashplay/wishem-docs-check': patch
'@thrashplay/wishem-three-renderers': patch
'@thrashplay/wishem': patch
---

Add `buildProductInChild`, which builds in a child process with `NODE_ENV=production`. The build runner of the workbench uses it, so a build from the page has the same files as `wishem build`. `buildProductInChild` rejects with the path of the build process file when that file does not exist.

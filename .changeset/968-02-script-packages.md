---
'@thrashplay/wishem-scripts': minor
'@thrashplay/wishem-construct-manager': minor
'@thrashplay/wishem-workbench-app': patch
'@thrashplay/wishem-command': patch
'@thrashplay/wishem-product-build': patch
'@thrashplay/wishem': patch
---

The scripts of a project import the packages of their side. `scriptProcessOptions` adds the package read paths of the side for a scripts folder of a project, and a link out of the project removes them. A link at `<side>/node_modules` or at `node_modules/.pnpm` counts as a link out of the project, at any target. One start walks the links once. `wishem workbench` makes the package folders and warns about each such link. `wishem build` stops for a product with `dependencies`.

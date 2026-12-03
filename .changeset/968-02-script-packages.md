---
'@thrashplay/wishem-scripts': minor
'@thrashplay/wishem-construct-manager': minor
'@thrashplay/wishem-workbench-app': patch
'@thrashplay/wishem-command': patch
'@thrashplay/wishem-product-build': patch
---

The scripts of a project import the packages of their side. `scriptProcessOptions` adds the package read paths of the side for a scripts folder of a project, and a link out of the project removes them. `wishem workbench` makes the package folders and warns about each such link. `wishem build` stops for a product with `dependencies`.

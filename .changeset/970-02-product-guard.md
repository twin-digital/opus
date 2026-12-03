---
'@thrashplay/wishem-scripts': minor
'@thrashplay/wishem-product-build': minor
---

Bundle only the files of the product. `scripts` gets `sidePackageFolders` and `packageFolderOf` in the entry `node`. `wishem build` refuses an import of a product script or of a product package that leads to a file outside the scripts folder and the product packages (also an import with a query), keeps product packages out of the page bundle, refuses other files of the project in a bundle, and stops for a link out of the project.

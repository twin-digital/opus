---
'@thrashplay/wishem-product-build': minor
---

Add `buildProductInChild`, which builds a product in a child Node.js process with `NODE_ENV=production`. It rejects with the path of the build process file when that file does not exist.

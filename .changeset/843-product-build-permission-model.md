---
'@thrashplay/wishem-product-build': minor
---

Breaking: `run.mjs` runs the scripts in the construct process `construct.mjs` with the permission model of Node.js and an empty environment, and stops it on a signal.

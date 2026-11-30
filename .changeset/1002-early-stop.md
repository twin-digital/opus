---
'@thrashplay/wishem-product-build': patch
---

`run.mjs` ends with exit code 0 when Ctrl+C ends the construct process before its own signal arrives.

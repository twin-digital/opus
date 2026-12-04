---
'@thrashplay/wishem-agent': patch
'@thrashplay/wishem': patch
---

Normalize the folder and the import root of `checkCode` with `path.resolve`, so a path that ends with `/` gives the same result as the path with no `/`. Step 11 of the project guide test asserts `TS2322`.

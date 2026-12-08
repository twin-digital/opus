---
'@thrashplay/wishem-renderer-react': minor
'@thrashplay/wishem-product-build': patch
---

`wishem.send(name, values)` of a view sends the optional values in the payload of `update/send`. Values that are not correct give the outcome `invalid`, and `send` sends no input. The stub of `wishem` records the values.

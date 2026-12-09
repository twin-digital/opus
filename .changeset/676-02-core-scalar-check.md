---
'@thrashplay/wishem-core': patch
---

A write of a `string`, `number`, or `boolean` field with a value that agrees with the field type is faster, because the store does not check the whole model.

---
'@thrashplay/wishem-host-nodejs': patch
---

The secret store refuses a value with a character in U+0080 to U+009F, U+2028, or U+2029, or a value that is not well formed.

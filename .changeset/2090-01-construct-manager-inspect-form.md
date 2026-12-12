---
'@thrashplay/wishem-construct-manager': patch
---

The secret guard finds and masks the text of `util.inspect` of a value, so a logged object that holds a value with `'`, `"`, and `` ` ``, or with `\`, shows `[secret <name>]`.

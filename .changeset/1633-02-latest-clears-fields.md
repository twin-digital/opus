---
'@thrashplay/wishem-agent': minor
---

The select step `Latest` of the topic `generators` clears stale fields.

The select step writes `undefined` through `target` for each name of `PUSHED` that it does not write a value to, so the target holds no stale value of an earlier image. The topic `tasks` gives the clear of a field with `undefined` in a task result.

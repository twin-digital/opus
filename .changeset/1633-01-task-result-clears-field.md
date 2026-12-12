---
'@thrashplay/wishem-update': minor
---

A task result clears a field with `undefined`.

`runTask` sends `undefined` of an own prop, or of a name of `through.<prop>`, as `null` in the payload `tasks/result`. The update subsystem applies `null` at these two places as a `clear-field` write. `runTask` fails the task for a `null` of the script at these two places.

A replay of a record made before this change can differ. A task result of that record with `null` at one of these two places failed with `not a prop value`. The replay now applies a clear. Only a script that returned `null` made such a record.

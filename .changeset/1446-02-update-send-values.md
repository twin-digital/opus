---
'@thrashplay/wishem-update': minor
'@thrashplay/wishem-construct-manager': patch
---

`update/send` carries the optional `values` to the handler of a custom name, to the mark of a task, and to the context of the task. The event of a custom name always has `values`: a frozen object with a null prototype. The update subsystem refuses values that are not correct.

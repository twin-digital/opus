---
'@thrashplay/wishem-scripts': minor
'@thrashplay/wishem-update': minor
'@thrashplay/wishem-construct-manager': patch
---

Give a task the declared secrets. `TaskContext` has `secrets`, and the type parameter `S` of `Script`, `Task`, `TaskHandler`, and `task` lists the declared names. The generated `Handlers` passes `Secrets` to `Script`. The mark of a task holds the declared names in `secrets`. `runTask` gives `context.secrets` and fails the task with `SECRET_MISSING` when a declared name has no value. The message `run` of a task process holds `secrets`.

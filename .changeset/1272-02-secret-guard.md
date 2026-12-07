---
'@thrashplay/wishem-construct-manager': minor
---

Add the secret guard to the parent of a task process. The option `readSecrets` reads the declared secrets at each run, and the message `run` gives them to the task process. The guard refuses a result, a put, or a get that holds a value, and replaces a value in an error, a progress message, and a line. Each handler of a message of the task process is total.

---
'@thrashplay/wishem-construct-manager': minor
'@thrashplay/wishem-scripts': patch
'@thrashplay/wishem-product-build': minor
---

Add the secret guard to the parent of a task process. The option `readSecrets` reads the declared secrets at each run, and the message `run` gives them to the task process. The guard refuses a result, a put, or a get that holds a value, and replaces a value in an error, a progress message, and a line. Each handler of a message of the task process is total. A value with a control character, a line separator, or a lone surrogate is not usable. `handleScriptErrors` takes an optional `mask` for the error text before the cut, and the task process masks its secrets with it.

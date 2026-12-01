---
'@thrashplay/wishem-update': patch
'@thrashplay/wishem-construct-manager': patch
'@thrashplay/wishem-agent': patch
'@thrashplay/wishem-scripts': patch
'@thrashplay/wishem-product-build': patch
---

A process that runs scripts continues after an asynchronous error of a script: a rejection that nobody handles, an event `error` with no listener, or a callback that throws. The process prints one line for each script and load: `the script <name> has an asynchronous error: <message>`. The error gives no fault, no input, and no change of the state. An error that no script made ends the process with exit code 1 and its text on the standard error (issue #1037).

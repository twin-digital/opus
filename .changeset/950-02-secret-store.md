---
'@thrashplay/wishem-host-nodejs': minor
'@thrashplay/wishem-workbench-app': minor
'@thrashplay/wishem-docs-check': patch
'@thrashplay/wishem': patch
---

Add the secret store (`@thrashplay/wishem-host-nodejs/secret-store`) and the routes `/@wishem/secrets` of the workbench. The start prints the line `wishem: secret store at <file>`, and the option `secretsFile` and the variable `WISHEM_SECRETS_FILE` set the file. The architecture document shows the secret store.

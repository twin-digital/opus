---
'@thrashplay/wishem-host-nodejs': minor
'@thrashplay/wishem-construct-manager': minor
'@thrashplay/wishem-workbench-app': minor
'@thrashplay/wishem-command': minor
'@thrashplay/wishem-docs-check': patch
---

A task of a workbench script or of a product script gets its declared secrets in the workbench and in `wishem start`.

- `userSecretReader` of `host-nodejs/secret-store` reads the secret store of the user.
- `startScriptHost` and `childProcessLauncher` have the option `readSecrets`.
- The workbench uses its own secret store. `wishem start` uses the store of the user.
- The architecture document shows the readers of the secret store.

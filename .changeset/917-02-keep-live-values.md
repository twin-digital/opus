---
'@thrashplay/wishem-construct-manager': minor
'@thrashplay/wishem': patch
'@thrashplay/wishem-command': patch
'@thrashplay/wishem-workbench-app': patch
---

A change of the product model keeps the live values of a running product construct. `productChanges` gives `replace-definitions`, `add-component`, and `remove-component` inputs, and gives `replace-model` only when the order of the owners or of the kept components changes, when a kept component gets a different type, or when an added component reuses a component ID.

---
'@thrashplay/wishem': patch
'@thrashplay/wishem-docs-check': patch
'@thrashplay/wishem-three-renderers': patch
'@thrashplay/wishem-workbench-app': patch
---

Depend on `agent`, whose tool `removeAsset` takes the argument `clear`. The workbench app has the guide test of `removeAsset` with `clear`.

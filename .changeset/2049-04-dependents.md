---
'@thrashplay/wishem': patch
'@thrashplay/wishem-docs-check': patch
'@thrashplay/wishem-three-renderers': patch
'@thrashplay/wishem-workbench-app': patch
---

The agent tool `removeAsset` takes the argument `clear`, so each dependent of the agent package gets a new version. The workbench app also gets the guide test that sends `removeAsset` with `clear` through the tool server and rewinds it.

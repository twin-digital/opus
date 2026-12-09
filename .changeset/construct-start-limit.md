---
'@thrashplay/wishem-construct-manager': patch
'@thrashplay/wishem-agent': patch
'@thrashplay/wishem-bench': patch
'@thrashplay/wishem-command': patch
'@thrashplay/wishem-docs-check': patch
'@thrashplay/wishem-pixi-page': patch
'@thrashplay/wishem-product-build': patch
'@thrashplay/wishem-renderer-godot': patch
'@thrashplay/wishem-three-renderers': patch
'@thrashplay/wishem-workbench': patch
'@thrashplay/wishem-workbench-app': patch
'@thrashplay/wishem': patch
---

The start of a product construct no longer counts the start of its process in the limit of 10 seconds. The process has 20 seconds to start. `call-tools.ts` waits 40 seconds for an input of a construct.

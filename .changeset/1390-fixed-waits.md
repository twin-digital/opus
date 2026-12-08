---
'@thrashplay/wishem-agent': patch
'@thrashplay/wishem-browser-server': patch
'@thrashplay/wishem-clock': patch
'@thrashplay/wishem-command': patch
'@thrashplay/wishem-construct-manager': patch
'@thrashplay/wishem-host-nodejs': patch
'@thrashplay/wishem-pixi-page': patch
'@thrashplay/wishem-product-build': patch
'@thrashplay/wishem-renderer-godot': patch
'@thrashplay/wishem-renderer-react': patch
'@thrashplay/wishem-scripts': patch
'@thrashplay/wishem-three-renderers': patch
'@thrashplay/wishem-update': patch
'@thrashplay/wishem-workbench': patch
'@thrashplay/wishem-workbench-app': patch
'@thrashplay/wishem': patch
---

The tests wait for events, not for fixed times. Each fixed wait that stays states its reason.

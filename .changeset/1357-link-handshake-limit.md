---
'@thrashplay/wishem-agent': patch
'@thrashplay/wishem-renderer-godot': patch
'@thrashplay/wishem-clock': patch
'@thrashplay/wishem-command': patch
'@thrashplay/wishem-construct-manager': patch
'@thrashplay/wishem-core': patch
'@thrashplay/wishem-docs-check': patch
'@thrashplay/wishem-host-nodejs': patch
'@thrashplay/wishem-hub': patch
'@thrashplay/wishem-pixi-page': patch
'@thrashplay/wishem-renderer-react': patch
'@thrashplay/wishem-renderer-pixi': patch
'@thrashplay/wishem-sample-product': patch
'@thrashplay/wishem-three-renderers': patch
'@thrashplay/wishem-update': patch
'@thrashplay/wishem-workbench-app': patch
'@thrashplay/wishem-workbench': patch
'@thrashplay/wishem-product-build': patch
'@thrashplay/wishem': patch
---

Give each attempt of the hub link 10 seconds to open and to get a welcome. After that, close the socket and connect again, so that a stalled handshake does not stop the retry loop.

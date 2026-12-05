---
'@thrashplay/wishem-scripts': minor
'@thrashplay/wishem-agent': minor
'@thrashplay/wishem-sample-product': patch
'@thrashplay/wishem-command': patch
'@thrashplay/wishem-construct-manager': patch
'@thrashplay/wishem-docs-check': patch
'@thrashplay/wishem-pixi-page': patch
'@thrashplay/wishem-product-build': patch
'@thrashplay/wishem-renderer-godot': patch
'@thrashplay/wishem-renderer-react': patch
'@thrashplay/wishem-three-renderers': patch
'@thrashplay/wishem-update': patch
'@thrashplay/wishem-workbench': patch
'@thrashplay/wishem': patch
---

Add the stored wish of a script: `StoredWish`, `parseStoredWish`, `codeMark`, and `wishCodeMark`. The tool `writeScript` sets the stored wish and the code mark, `readScript` warns about a hand edit, and a wish from a component type panel stores the wish of the designer before the agent starts. The script `Color` of the sample product has a stored wish.

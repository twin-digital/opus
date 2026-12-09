---
'@thrashplay/wishem-agent': patch
'@thrashplay/wishem-docs-check': patch
'@thrashplay/wishem-three-renderers': patch
'@thrashplay/wishem-workbench-app': patch
'@thrashplay/wishem': patch
---

The check of a script reports a value import or a `require` in a helper file when Node.js cannot load the path, and a `require` that loads a different file from the file whose types the check reads.

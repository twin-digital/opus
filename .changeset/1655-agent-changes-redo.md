---
'@thrashplay/wishem-agent': major
'@thrashplay/wishem': patch
'@thrashplay/wishem-designer-driver': patch
'@thrashplay/wishem-docs-check': patch
'@thrashplay/wishem-three-renderers': patch
'@thrashplay/wishem-workbench-app': patch
---

Change the part `changes`: it holds `last` with a label, `limit`, `next`, and `action` in place of `undo`. Add the inputs `changes/redo` and `changes/group`, and the report `state`. The change runner sends a marked `hub/rewind` for `changes/redo`.

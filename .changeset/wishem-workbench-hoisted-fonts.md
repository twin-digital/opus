---
'@thrashplay/wishem-workbench-app': patch
'@thrashplay/wishem': patch
'@thrashplay/wishem-designer-driver': patch
'@thrashplay/wishem-docs-check': patch
'@thrashplay/wishem-three-renderers': patch
---

Let the page server read each enclosing node_modules folder of the workbench package, so the font files of a pinned install are served with status 200.

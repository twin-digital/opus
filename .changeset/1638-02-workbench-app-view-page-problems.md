---
'@thrashplay/wishem-workbench-app': minor
'@thrashplay/wishem': patch
'@thrashplay/wishem-three-renderers': patch
'@thrashplay/wishem-docs-check': patch
---

Report the problems that only the page knows about the product views: a sidecar that is not correct, a component type that does not exist, a view file that cannot be loaded, and a view that throws give rows in the panel of the problems. The page loads each pair of the list alone, so one view file that fails does not stop the other views.

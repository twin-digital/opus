---
'@thrashplay/wishem-workbench-app': patch
'@thrashplay/wishem': patch
'@thrashplay/wishem-docs-check': patch
'@thrashplay/wishem-three-renderers': patch
---

Start the page server again when another process takes the free port that Vite probed for `--port 0`, so that the start does not stop with exit code 1.

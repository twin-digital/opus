---
'@thrashplay/wishem-browser-server': minor
'@thrashplay/wishem-designer-driver': patch
---

The browser container of the designer driver stops itself after an idle limit. Each `open` removes the containers of ended sessions. The `test:ui` of the designer driver runs in 3 parts.

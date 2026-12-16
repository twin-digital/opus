---
'@thrashplay/wishem-workbench-app': minor
---

The workbench answers `POST /@wishem/code/save` for the page origin only. The route calls `ToolServer.saveCode` and gives the outcome as JSON. The page has `saveCode` to post a save.

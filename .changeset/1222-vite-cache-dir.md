---
'@thrashplay/wishem-workbench-app': patch
---

Give each test file its own Vite dependency cache folder, so parallel test files do not fail on `node_modules/.vite/deps`.

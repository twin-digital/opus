---
'@thrashplay/wishem-agent': minor
'@thrashplay/wishem': patch
---

Make the tools `readScript`, `readView`, `checkScript`, and `query` read the code part of the state, not the files. `readScript` and `readView` give `changedBy` and `warnings`. Update the guide and the system prompt for the tools `writeScript` and `writeView`.

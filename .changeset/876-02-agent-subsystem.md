---
'@thrashplay/wishem-agent': minor
'@thrashplay/wishem': patch
---

Add the agent subsystem (`attachAgent`): it runs each wish through an adapter, reports the tools and the end, and does the stop, the time limit, and the undo. Add the adapter interface, `wishPrompt`, and the scripted adapter.

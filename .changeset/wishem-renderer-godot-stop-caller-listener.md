---
'@thrashplay/wishem-renderer-godot': patch
---

Keep the caller listeners of SIGINT and SIGTERM in charge of the stop: `exportGodotPack` raises the signal again only when no other listener remains.

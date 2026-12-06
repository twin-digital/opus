---
'@thrashplay/wishem-host-nodejs': patch
---

Keep a whole file at the path while Wishem replaces a code file, `state.json`, or a definition file (#1263). A write keeps a second name of the old file in `.wishem/replaced/` and renames the new file over the path. A reader of the path gets the old file or the new file, never `ENOENT`. A removal still moves the file aside.

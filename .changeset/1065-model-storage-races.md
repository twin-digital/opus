---
'@thrashplay/wishem-host-nodejs': patch
---

Fix the races in the storage of the model folder (#1065). A write of `state.json` or of a definition file no longer overwrites a version that a person saved after the last read. The write moves the file aside, compares it with the last text, and places the new file with a hard link. A rewind that replaces a hand edit of a model file keeps a copy in `.wishem/replaced/` and prints a line that names it.

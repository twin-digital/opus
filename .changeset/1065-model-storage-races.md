---
'@thrashplay/wishem-host-nodejs': patch
---

Fix the races in the storage of the model folder (#1065). A write of `state.json` or of a definition file no longer overwrites a version that a person saved after the last read. The write moves the file aside, compares it with the last text, and places the new file with a hard link. A write that replaces a hand edit keeps a copy in `.wishem/replaced/` and prints a line that names it. A write waits while a model file is not valid, and a read keeps the model changes that it replaces. A start puts back a model file that a stopped write moved aside.

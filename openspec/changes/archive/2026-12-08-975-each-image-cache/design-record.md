# Design record

The alternatives that the plan did not select, with the reason. No implementer needs this file.

- **`eachImage` as a value import of `@thrashplay/wishem-scripts`** (`task(eachImage(fn))`). Not selected. The helper needs the byte services, the props of the mark, and the digest of the script, and only the context of the task has them. A value import also changes the rule that `task` is the one value import, and the check of imports.
- **`fn` gets the whole item** (with the notes and the candidate). Not selected. The result could then depend on the notes, and the cache key would need them. With only the bytes, the hash of the image is enough.
- **A measure step removes a dropped item from the list.** Not selected. #492 asks that a dropped image shows its reason in a panel. With the note `dropped`, each later panel shows the image and its reason.
- **A select step with an empty list writes an own text field.** Not selected. The status of a task (#951) already shows the text of a failed task in the panel and in a view, and it needs no field in each select step.
- **A hash of the key** (FNV-1a or SHA-256). Not selected. The exact JSON text cannot collide, and the values of the option fields of a step are small.
- **A hit that gets the bytes to check the byte index.** Not selected. A put of the cached bytes makes sure that the index has the entry and needs no second request.
- **A cache on the disk.** Not selected. #975 asks for a cache of live runs only. A cache in memory needs no file in the task process, which writes no file.
- **Package versions in the key.** Not selected. A process keeps the module of a package that it loaded until it ends, and a change of an installed version needs a restart, which empties the cache.
- **The counts in the progress of a task.** Not selected. The progress throttle can drop the last message of a short task, so a test cannot rely on it.
- **`pngjs` as the PNG package.** Not selected. It needs `Buffer`, and a script has no `Buffer`. `fast-png` 8 reads and writes `Uint8Array`, is ESM, and its types pass a strict check with no DOM and no Node.js types (a check on 2026-12-08 with TypeScript 6.0.3).

## The size of the design

`design.md` has about 30 KB for 4 tasks. This is more than 5 KB for each task and less than the total limit of 45 KB. The required sections of `openspec/config.yaml`, the test guide, and the package impact need the text.

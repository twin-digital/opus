# Design record

No implementer needs this file. It holds the check of the outline, the probes, the alternatives, and the work that is open next to this change.

## The outline and main (4ac06c1a)

The plan starts from part A of the outline in the comment of #1013 (tasks A1 to A6, decisions 1 to 6, security). Parts B (#1014) and C (#1015) are not in scope. The check found:

| Outline                                                               | Plan                                                                                                                                                                                        |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A1 to A6, 6 tasks                                                     | 9 tasks: the digest rule (Task 2) and the scripts port (Task 6) are new, A2 and A3 are Tasks 3 and 4, A5 is Tasks 8 and 9. Each is a deliverable that a reviewer can refuse alone           |
| Decision 3: "a newer hand edit becomes an input, and the write waits" | Kept. An edit that a job finds with no quiet time before it waits 50 ms, because the probe found empty reads of an editor that writes in place                                              |
| Decision 4: the generators write the generated files after a change   | Kept. The workbench views have a generator that runs. The scripts have none (#733)                                                                                                          |
| Decision 6: the digest of the state text is the digest of the files   | It holds only with one rule for files. On main a README or a swap file in the scripts folder changes each digest. So the plan also changes the digest rule, which decides #914              |
| "Reload stays the watch, no new message"                              | Kept. One change of the scripts port was needed: on main, the port sends the last version after a rewind, so the handlers of `reload` of the undone code would run and write after the undo |
| The bugs                                                              | Checked again on 2026-11-30. #1044, #1058, #1034, #1032, #1039 are added                                                                                                                    |

## Decisions that a user sees

1. A rewind of the workbench restores the code files, also the text before a hand edit (D1). `main` leaves them.
2. A hand edit is always taken, also with faults, and wins over a change of the state at the same time (D5).
3. Each text that a write or a removal of the storage takes from the disk stays in the hidden store `.wishem/blobs/` of the model folder of its target, and the line of the terminal names it. No undo reads it (R12, D6).
4. A file of the scripts folder that is not code (a swap file, a README, a `.wasm`) gives no reload (D3).
5. Limits: 256 KiB for a file, 4 MiB and 1000 files for a part. A larger file stays a file that runs, and is not restored by a rewind.
6. A symbolic link in a code folder is not state. A link to the folder itself is permitted.
7. A rewind of the workbench changes the code of `play` and keeps its live state.
8. A rewind does not remove a file that was on the disk and was not state at its position (a link, a large file, a file with no text, a file that cannot be read, an extra file, a refused file, a role that could not be read at the start). One line says it.
9. A failed copy into the hidden store is a failed write: nothing is overwritten.
10. A code folder that is removed or replaced is not kept for the rest of the run, also when the same path exists again.
11. The files of one change come in one step, or none of them when a hand edit is found before the step.
12. A rewind can start a product construct before its files are written. When the start fails, a person presses Run.

No question for the owner: each one has an option that the issue, #870, or #844 gives, or that can change later with no loss.

## Probe 1: the compare, the watch, and editors (Node.js 24.16, Linux, 2026-11-30)

A script of 100 lines kept one file and one variable in agreement with the algorithm of D5 (without step 3).

| Case                                                                               | Result                                                                            |
| ---------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Save through `Color.ts~` and a rename                                              | one input, the temporary name gives no job                                        |
| Save in place                                                                      | one input                                                                         |
| 20 saves, 10 ms between them                                                       | one input, the last text                                                          |
| A state write held before the compare, then a save by rename                       | the disk and the state have the text of the person, one conflict                  |
| A rewind to the first text after edits                                             | the disk has the first text, no echo input                                        |
| A different process saves 2000 times by rename (1 ms), the state changes each 3 ms | the disk and the state are equal at the end, 7 writes                             |
| The same, saves in place                                                           | equal at the end, 33 reads of an empty file                                       |
| Time from the read of the compare to the end of the rename                         | median 0.09 ms, maximum 1.6 ms (14 writes, under the load of the two cases above) |

The 33 empty reads are the reason for step 3 of D5: an edit is taken only after 50 ms with no event. A `fs.watch` event of a person's save in place arrives for the truncation, so the quiet time covers the second step of the save.

The window: `linkSync` of the old file before the rename, and a compare of the link after it, would find an edit of the first 0.07 ms. It makes a second name for each write in the folder (a watch event, and a stale file after a crash) and leaves a smaller window. `rename` of the old file away and `linkSync` of the new one leaves no window, but a reader sees no file for a short time, and "atomic" is a requirement. Rejected, both.

## Probe 2: the base results on main (Node.js 26.13.1, 10e34cc1 and 4ac06c1a have the same code here)

The `start` script ran with copies of the workbench model, scripts, and views and of the sample product. The results:

- The parts of `welcome`: `bytes update store product-bytes product constructs`.
- `code/set-files` from a link client: `{"ok":false,"reason":"unknown-type","problems":[]}`.
- `constructs/start` with `{"construct":"play"}`: `ok`, seq 2, and the lines `construct play runs in the process <pid>` and `construct play runs, link at …`.
- A change of `+ 1` to `+ 10` in `AppBar.ts`: `update/reload` (seq 3) and `wishem: the scripts are loaded again (version 2): AppBar`.
- `hub/rewind` to 1: `ok`, then `update/reload` from `scripts` (seq 6, the last version). The file kept the edit 1 second later. `construct play stopped`, because the position was before `constructs/start`. So a test that needs `play` rewinds to a position after the report of `running`.
- `SIGINT`: exit code 0.

## Probe 3: the folder, the FIFO, the block, and the copy (Node.js 24.16 and 26.13.1, Linux, 2026-11-30)

| Case                                                                                           | Result                                                                                                      |
| ---------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| A folder with an `fs.watch` is removed and made again, 20 times, in the worktree and in `/tmp` | 20 of 20 have the same `dev:ino`, so a compare of `dev:ino` alone does not find it                          |
| The same with an open handle of the folder                                                     | 0 of 20 have the same `dev:ino`                                                                             |
| A link takes the place of the folder                                                           | `statSync` gives a different `dev:ino`                                                                      |
| `openSync` of a FIFO with `O_RDONLY`, `O_NOFOLLOW`, and `O_NONBLOCK`                           | returns in less than 0.1 ms, and `fstat` says FIFO. Without `O_NONBLOCK` it does not return in 3 s (review) |
| `openSync` and a read of a regular file with these flags                                       | the text                                                                                                    |
| 100 files of 10 KB: pass 1 (read each file)                                                    | 2 to 3 ms                                                                                                   |
| 100 files of 10 KB: compare and rename of one file in pass 2                                   | median 0.08 ms; maximum 2.8 ms in one run, 0.2 ms in three runs                                             |
| `createByteStore().write` of 10 KB                                                             | median 0.2 to 0.3 ms, maximum 0.7 ms. A byte order mark, `\r\n`, and a multi-byte text come back equal      |
| A file with the name of the hash and a wrong content                                           | `write` gives the hash, and `read` gives no value. So the job reads after the write                         |
| `.wishem` is a file                                                                            | `write` rejects with `ENOTDIR … mkdir`                                                                      |

## The review of the plan (2026-11-30)

The lead agent accepted each finding of the review. These points need more than the review says:

- P-I4: `dev:ino` is not enough (probe 3). The storage keeps a handle of each folder.
- P-I3: The set of undone digests holds each earlier value of the digest of the state, and not only the last one: two quick edits and then a rewind can have a load of the first edit in progress. A full proof is not possible with the digest of a folder. The open case is a load of a mix of undone code and a hand edit that the state did not have. The proposal, the spec `wishem/workbench/workbench-scripts`, and Task 6 say it.
- P-I1: The job copies each text that it destroys, and not only the text of a hand edit: the record ends with the process, so the text of a wish has no other place on the disk either. `.wishem/` was not ignored by git in this repository.
- P-I5: The paths whose size did not change come first in the order of the limits. With only "the paths of the part first", a file that grows would hold a file of the part that did not change.
- P-C1: "It was not state" also holds a removal that a wish of #1015 makes of such a path, because the storage does not know the cause of a change of the part. #1015 can decide to change it.
- P-M1: A `lstat` with the same `dev:ino` also makes the compare of the new path wrong, so the compare reads only the old path.

## Why the jobs of D5 are enough

A write happens only when the disk was equal to the last sync directly before it, and each other content becomes an input first. So an unread edit does not go (except in the window of Risks), and each content that the storage overwrote is in the record and in the hidden store. All files of one change come in one block, so a watch or Vite does not load new code with an old sidecar. An edit never causes a write of the same path, so two storages, a formatter, and the generator of the view types end: the generator adds a prop map, the storage takes it as an edit, and nothing is written.

## Risks that no implementer needs

- [One more input for a hand edit] → Tests with exact sequence numbers change (Task 8, Task 9). `e2e-server.ts` gives each server its own copy of the views, so an edit of `src/views/` by one spec reaches no other server.
- [The part is sent whole at each change] → At most 4 MiB, over the loopback.

## Bugs of the same files

| Issue                                                                             | What this change does                                                                          |
| --------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| #914 (editor files are helper files; not a Bug by type)                           | Decided and fixed by D3. The archive step comments on it                                       |
| #941 item 1 (kept answers after a failure during a replay)                        | Not fixed. The files do not depend on the answers. Step 9 tests a rewind with a failed process |
| #941 item 2 (a refused `reloaded` is the last load)                               | Not fixed. D9 uses the last load less: not when the digests agree                              |
| #1044 (two rewinds to 0 in one turn)                                              | Not fixed. D9 does not change `begun` or `start()`. No test sends two rewinds in one turn      |
| #1037 (PR #1055) and #1058 (list values of a handler)                             | No behavior meets. See the order in `design-record.md`                                         |
| #979 (message of a name that is not in the map)                                   | Not touched                                                                                    |
| #943 (a label crosses a group boundary)                                           | Not fixed. Task 9 renders the same diagram and moves no label of it                            |
| #1007 (a component field shows a wrong component)                                 | Not touched: no change of the panel                                                            |
| #1032 (`order-enabled.guide`: an ID in use), #1039 (servers stay after a timeout) | Not fixed. The new tests use one link each and no new Playwright server                        |
| #1034 (`library-features.mjs`)                                                    | Not touched                                                                                    |

## Alternatives

- **Git, or a folder of backups, as the undo.** It is a second history, and one undo would have two parts that can disagree. Rejected.
- **A question before a rewind that takes a hand edit** (the warning of R12). A rewind comes from each link client and from one key, and an undo with a question is no undo of one step. Rejected: a copy and a line.

- **The part holds hashes, and the byte store the texts.** The byte index exists for assets. A record would not hold the code, and a replay in a different process would need the hidden store. Rejected.
- **One part for both targets.** Simpler list, but a change of the product would send the workbench code to each client, and #1015 would check a prefix. Rejected.
- **A refusal in the hub by source** (as `rewindSources`). A link client can attach with any free ID, so the source is not proof. Rejected. A refusal by type at the link is proof.
- **A refused hand edit** (a check before it is taken). The next state write would overwrite it, or the storage would hold the file forever. Rejected (outline decision 2).
- **The storage tells the script process to load a version** (a new message). The watch does it already. The version number would come back, but the product constructs and Vite need the watch. Rejected.
- **The scripts port sends nothing after each rewind.** Wrong when the file does not go back, and for a construct with no code part. D9 compares digests.
- **A backup of the code at the start of each wish.** A second history. Rejected.
- **A generated-type write after a rewind for the scripts.** #733 has it. The type check of #1014 makes the types in memory.
- **`chokidar` in place of `fs.watch`.** A new dependency; the two script watches and the model storage use `fs.watch`.

## The work next to this change

- **#900 (branch `900-import-images`, starts before this change).** It changes `start.ts` (a Vite plugin), `e2e-server.ts`, `playwright.config.ts`, `render.mjs`, and modifies "The container diagram of the runtime units", as this change does (the new label of the page, the scenario "A page that imports files", and the number of the components in the text of the diagram). The list of the projects in `playwright.config.ts` gets the entries of both. No name of #900 is needed. Tasks 8 and 9 come after its merge, and the delta of that requirement is copied again from `main` before Task 9 and before the archive. Tasks 1 to 7 do not meet it.
- **#1037 (PR #1055, the final commits are on a local branch).** It changes `scripts/src/read-sources.ts` (one scope for each script), `node.ts` (`loadScriptSet` passes `inScript`), `types.ts` (`ScriptSource.scope`, `LoadedScript.scope`), `update/src/update.ts`, `script-host/process.ts`, and `product-build` (`load(run)`). This change touches `read-sources.ts` (one filter of names) and adds functions next to the others. `recordedLibrary` calls `loadScriptSet`, so it gets the scope with no change. Merge `main` before Task 2 when #1055 is merged; else keep both changes.
- **#1014 (draft PR, reviewed plan).** It changes `start.ts` (the folders of the tool server, `checker`), `agent`, `render.mjs`, and modifies "The diagrams show the tool server", as this change does. Its requirement "The diagrams show the code check process" has a relationship "Reads [file system]" from the workbench process to the workbench scripts folder, and its copy of "The diagrams show the tool server" has "Reads [file system]" to the product scripts folder; after this change each label is "Reads, watches, and writes [file system]". When #1014 merges first, this change MODIFIES the two requirements on the text of #1014 (the scenarios "The code check process in the container diagram" and "The container diagram", and the sentence "reads the workbench scripts folder" of the first). When this change merges first, #1014 changes the label in both, and its plan needs a follow-up step for it (reported to the lead agent; the plan of #1014 is not changed here). `checkCode` takes `files.texts` by the path in the folder: #1015 removes the prefix `scripts/` or `views/` of the part.
- **#1015 (needs this change).** It sends `codeInputs('code' | 'product-code').setFiles(…)` through the port of a wish session, and reads the parts. The warning of a hand edit comes from the source of the last `set-files` of a path. The limits of #1014 (256 KiB) are equal.
- **#878 (needs this change).** The tab **Code** reads `product-code` from the link. The status "hand-written" comes from the sources of the record or of the part; the plan adds no field for it, because the sidecar with the stored wish is also a file of the part.
- **#969 (the pattern).** `package.json` and the lockfile are not code files. #969 makes its own part and can use `attachCodeStorage` as the pattern. `prepare`/`commit` of `write-atomic.ts` is reusable.
- **#911 (deferred).** It does not hold this change.
- **#733, #859 (generated types).** Not touched.

## What was not run

The plan has no run of the new behavior. The seven results "after the change" of the test guide come from the rules of D5 and D9 and from the base results. macOS and Windows were not probed: the removal of a path with a different case (D5) comes from the rules of these file systems.

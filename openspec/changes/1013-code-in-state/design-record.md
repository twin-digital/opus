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
3. A hand edit that a rewind removed is in the record until the workbench stops. After that, only the disk is left.
4. A file of the scripts folder that is not code (a swap file, a README, a `.wasm`) gives no reload (D3).
5. Limits: 256 KiB for a file, 4 MiB and 1000 files for a part. A larger file stays a file that runs, and is not restored by a rewind.
6. A symbolic link in a code folder is not state. A link to the folder itself is permitted.
7. A rewind of the workbench changes the code of `play` and keeps its live state.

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

## Alternatives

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

- **#900 (branch `900-import-images`, starts before this change).** It changes `start.ts` (a Vite plugin), `e2e-server.ts`, `playwright.config.ts`, `render.mjs`, and modifies "The container diagram of the runtime units", as this change does. No name of #900 is needed. Tasks 8 and 9 come after its merge, and the delta of that requirement is copied again from `main` before Task 9 and before the archive. Tasks 1 to 7 do not meet it.
- **#1037 (PR #1055, the final commits are on a local branch).** It changes `scripts/src/read-sources.ts` (one scope for each script), `node.ts` (`loadScriptSet` passes `inScript`), `types.ts` (`ScriptSource.scope`, `LoadedScript.scope`), `update/src/update.ts`, `script-host/process.ts`, and `product-build` (`load(run)`). This change touches `read-sources.ts` (one filter of names) and adds functions next to the others. `recordedLibrary` calls `loadScriptSet`, so it gets the scope with no change. Merge `main` before Task 2 when #1055 is merged; else keep both changes.
- **#1014 (draft PR, reviewed plan).** It changes `start.ts` (the folders of the tool server, `checker`), `agent`, `render.mjs`, and modifies "The diagrams show the tool server", as this change does. Its container text has a relationship "Reads [file system]" from the workbench process to the workbench scripts folder; after this change the label is "Reads, watches, and writes [file system]". The second one to merge adapts. `checkCode` takes `files.texts` by the path in the folder: #1015 removes the prefix `scripts/` or `views/` of the part.
- **#1015 (needs this change).** It sends `codeInputs('code' | 'product-code').setFiles(…)` through the port of a wish session, and reads the parts. The warning of a hand edit comes from the source of the last `set-files` of a path. The limits of #1014 (256 KiB) are equal.
- **#878 (needs this change).** The tab **Code** reads `product-code` from the link. The status "hand-written" comes from the sources of the record or of the part; the plan adds no field for it, because the sidecar with the stored wish is also a file of the part.
- **#969 (the pattern).** `package.json` and the lockfile are not code files. #969 makes its own part and can use `attachCodeStorage` as the pattern. `prepare`/`commit` of `write-atomic.ts` is reusable.
- **#911 (deferred).** It does not hold this change.
- **#733, #859 (generated types).** Not touched.

## What was not run

The plan has no run of the new behavior. The seven results "after the change" of the test guide come from the rules of D5 and D9 and from the base results. macOS and Windows were not probed: the removal of a path with a different case (D5) comes from the rules of these file systems.

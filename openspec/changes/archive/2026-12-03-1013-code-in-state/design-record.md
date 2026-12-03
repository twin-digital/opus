# Design record

No implementer needs this file. It holds the check of the outline, the probes, the alternatives, and the work that is open next to this change.

## The outline and main (4ac06c1a)

The plan starts from part A of the outline in the comment of #1013 (tasks A1 to A6, decisions 1 to 6, security). Parts B (#1014) and C (#1015) are not in scope. The check found:

| Outline                                                               | Plan                                                                                                                                                                                                                                                                                                |
| --------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A1 to A6, 6 tasks                                                     | 9 tasks in 12 sections: the digest rule (Task 2) and the scripts port (Task 6) are new, A2 and A3 are Tasks 3a, 3b, 4a, 4b, and 4c, A5 is Tasks 8 and 9. The lead agent accepts the 12 sections, because the plan was full before the split. Each is a deliverable that a reviewer can refuse alone |
| Decision 3: "a newer hand edit becomes an input, and the write waits" | Kept. An edit that a job finds with no quiet time before it waits 50 ms, because the probe found empty reads of an editor that writes in place                                                                                                                                                      |
| Decision 4: the generators write the generated files after a change   | Kept. The workbench views have a generator that runs. The scripts have none (#733)                                                                                                                                                                                                                  |
| Decision 6: the digest of the state text is the digest of the files   | It holds only with one rule for files. On main a README or a swap file in the scripts folder changes each digest. So the plan also changes the digest rule, which decides #914                                                                                                                      |
| "Reload stays the watch, no new message"                              | Kept. One change of the scripts port was needed: on main, the port sends the last version after a rewind, so the handlers of `reload` of the undone code would run and write after the undo                                                                                                         |
| The bugs                                                              | Checked again on 2026-11-30. #1044, #1058, #1034, #1032, #1039 are added                                                                                                                                                                                                                            |

## Decisions that a user sees

1. A rewind of the workbench restores the code files, also the text before a hand edit (D1). `main` leaves them.
2. A hand edit is always taken, also with faults, and wins over a change of the state at the same time (D5).
3. Each file that a write or a removal of the storage takes from the disk stays in `.wishem/replaced/<time>/<path of the file>` of the model folder of its target, and the line of the terminal names it. After a rewind, one line names the replaced hand edits and the `seq` that gives them again. No undo reads a replaced file, and Wishem removes none (R12, D6, D8).
4. A file of the scripts folder that is not code (a swap file, a README, a `.wasm`) gives no reload (D3). A file that is not code and that a script reads in a different way is no longer a helper file.
5. Limits: 256 KiB for a file, 4 MiB and 1000 files for a part. A larger file stays a file that runs, and is not restored by a rewind.
6. A symbolic link in a code folder is not state. A link to the folder itself is permitted.
7. A rewind of the workbench changes the code of `play` and keeps its live state.
8. A rewind does not remove a file that was on the disk and was not state at its position (a link, a large file, a file with no text, a file that cannot be read, an extra file, a refused file, a role that could not be read at the start). One line says it.
9. When the replaced folder cannot be made, the write fails, and nothing is overwritten.
10. A code folder that is removed or replaced is not kept for the rest of the run, also when the same path exists again.
11. The files of one change come in one step, or none of them when a hand edit is found before the step.
12. A rewind can start a product construct before its files are written. When the start fails, a person presses Run.
13. A path has no file for a moment of a write. A save or a removal in that moment can give an error in its program.
14. A start puts back a file that a crash left aside. A removal that a crash cut comes back.
15. A folder with no hard links gets one line before its first write, and a weaker write.
16. A file whose name is too long for a write (235 bytes or more), or is taken in a different case, is held with one line. The other files are written.
17. A rewind does not restore a view of an installed workbench. The state follows the disk (L1 below).
18. The workbench archive and `wishem new` copy no replaced file.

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

The method of this probe (compare, then a rename over the file) lost saves in the exploration below. The plan does not use it.

## Probe 2: the base results on main (Node.js 26.13.1, 10e34cc1 and 4ac06c1a have the same code here)

The `start` script ran with copies of the workbench model, scripts, and views and of the sample product. The results:

- The parts of `welcome`: `bytes update store product-bytes product constructs`.
- `code/set-files` from a link client: `{"ok":false,"reason":"unknown-type","problems":[]}`.
- `constructs/start` with `{"construct":"play"}`: `ok`, seq 2, and the lines `construct play runs in the process <pid>` and `construct play runs, link at …`.
- A change of `+ 1` to `+ 10` in `AppBar.ts`: `update/reload` (seq 3) and `wishem: the scripts are loaded again (version 2): AppBar`.
- `hub/rewind` to 1: `ok`, then `update/reload` from `scripts` (seq 6, the last version). The file kept the edit 1 second later. `construct play stopped`, because the position was before `constructs/start`. So a test that needs `play` rewinds to a position after the report of `running`.
- `SIGINT`: exit code 0.

The results of `main` for the steps of the test guide: step 1 gives no part `code` and no part `product-code`. Step 2 gives `unknown-type`. Step 3 gives the same reload lines. Step 5 gives `ok`, and each file keeps the edit.

## The exploration of the races (2026-12-01)

The owner was concerned about races that overwrite hand edits. Each round of the probe had one storage commit (`S` to `P`) and one save of a person (`V`) in a different process, timed to overlap. The rates are not the rates of real use. Lost: the save ended with no error, and `V` is neither at the path nor in a kept file. Linux 6.8, ext4, Node.js 24.16 and 26.13.

| Method                                          | Lost versions of the rounds | Removals that the storage undid |
| ----------------------------------------------- | --------------------------- | ------------------------------- |
| The model folder today (no compare)             | 6109 of 16000               | 816                             |
| Compare, then a rename over the file (24)       | 2783 of 20000               | 275                             |
| The same (26)                                   | 2872 of 20000               | 305                             |
| A hard link of the target first                 | 744 of 20000                | 325                             |
| The same with a compare of the inode            | 414 of 20000                | 158                             |
| In place, by the path                           | 918 of 16000                | 221                             |
| In place, by an open handle                     | 217 of 16000                | 0                               |
| **Move aside, compare, link** (24)              | 0 of 32000                  | 0                               |
| **Move aside, compare, link** (26)              | 0 of 20000                  | 0                               |
| Move aside, then `COPYFILE_EXCL`                | 374 of 32000                | 0                               |
| Move aside, then `lstat` and a rename           | 691 of 32000                | 0                               |
| An exchange of two files (`renameat2`, 26, FFI) | 0 of 16000                  | 0                               |

- The ways of the saves: truncate, open `r+`, a handle that was open before, a rename, a backup and a new file (vim), a removal and a new file (git), two saves. The commit time is equal to the one of a rename: median 61 to 74 µs for 4 KB.
- The moment with no file: about 60 µs for 4 KB. For 200 KB with a reader that loads the machine: median 270 µs, p99 1.5 to 2.4 ms, maximum 5 ms. The watch of Vite 8.3.4 gave only `change` in 1500 commits, and 4466 transforms gave no error.
- 400 kills at random times, 300 files each: 87 files had no file at the path. After the repair: 0 wrong files, 0 lost old texts.
- The exchange has no moment with no file. It is Linux only and needs `--experimental-ffi` or an add-on. It can replace the method later with no change of behavior. Node.js has no lock that an editor respects.

A second probe at the revision of the plan ran the commit of D6 with a save in place, by a rename, by a removal and a new file, and through an open handle: 0 lost of 4000 rounds with Node.js 24 and 0 of 4000 with Node.js 26, in 7.3 s each. With a rename in place of the link, it lost 162 of 2000. With the open handle, 459 and 468 of 1000 saves were in the moved file only. 100 files of 10 KB: pass 1 2.6 ms, pass 2 9.1 ms. It also showed: `rm -f` in the moment with no file gives exit code 0 and removes nothing; `link` over a folder or a dangling link gives `EEXIST`; a rename of one name of a file over its other name does nothing, so the repair unlinks it; a move to a different file system gives `EXDEV`; a name of 243 bytes has no room for the name of a moved file (`ENAMETOOLONG`; the path is held).

Points that the exploration did not have:

- A repair in `startConstruct` alone is too late. `start.ts` runs `checkScripts` and `startScriptHost` first. A sidecar with no code file then stops the start, so no repair would run.
- A new file that always gives `EEXIST` (a name that differs only in case from a file that is not state) would loop. Two times in one job holds the path.
- A moved file that cannot go back would be taken as a removal by the person. Its path is held until it is back.
- The moved files end with `.wishem-old` and not with `.old`, so the repair touches no file of a person.
- `link` of a file of a different user can give `EPERM` (`fs.protected_hardlinks`), so such a file goes back by a rename.
- The second read is at a `quiet` job that the commit itself starts, so it does not depend on an event of the watch.

Not run: macOS, Windows, NFS, a file system with no hard links, real editors, a loss of power, the real storage.

## The meaning of a rewind over hand edits

| Option                                               | The wish is removed | The state is the one at `seq` | Reason                                                     |
| ---------------------------------------------------- | ------------------- | ----------------------------- | ---------------------------------------------------------- |
| Restore all, keep the files with their names, a line | yes                 | yes                           | Selected                                                   |
| Refuse while a hand edit is after the target         | with force          | yes                           | A person has no place to see the refusal, and no look back |
| Ask in the page                                      | yes                 | yes                           | A client has no page. The undo control of #877 can add it  |
| Keep files whose last change is a hand edit          | no                  | no                            | The file holds the code of the wish; a broken file stays   |
| Three-way merge                                      | sometimes           | no                            | Conflicts, and a merge tool in the state                   |
| Hand edits outside the history                       | no                  | partly                        | The replay of hand code does not work (D10)                |
| Undo reverts only the inputs of the wish             | partly              | no                            | Handler writes have no inverse. #876 and #877 can add it   |

A rewind that keeps hand edits does not give the state at its position, and the file can still hold code of the undone wish. A question before an undo of a wish belongs to the undo control (#877).

The weak case: a wish changes file 1, a person edits file 2, and the undo of the wish also takes the edit of file 2. The line names it, and the redo of the run and the replaced file give it back. A warning, a guard, or a question can come later with no change of a format: the record holds the source of each `set-files`. So the three conditions of "When to ask the owner" are not all true.

**The growth of `.wishem/replaced`.** Wishem removes nothing. Each automatic rule (an age, a size, a number) removes a text that only this folder can have, because the record ends with the process. The size is at most 256 KiB for each write over a file. A person removes the folders; the designer guide says how. #902 is about `.wishem/blobs/`, whose files a state can name, and it does not touch this folder. A different issue can add a tool with a rule that the owner agrees to. Checked on `main`: the model storage watches the model folder with no recursion and ignores the name `.wishem`; the plugins of Vite act on an event only when the folder of the file is the views folder; `wishem build` copies no `.wishem`. In a browser test the model folder is below the root of Vite, so Vite gets events of replaced files. No module of its graph has such a path.

## The ways to a replaced folder (C1 of the review of the revision)

Rules of D6. Each run of step 6, and each put back at step 1 or in the repair, has its own folder. Its name comes from a `mkdir` that fails when the name exists (probe: `EEXIST`). A move looks at the target name with `lstat` in the same synchronous block, and takes a new folder when a file is there. A copy has `COPYFILE_EXCL` (probe: `EEXIST`, and the first file keeps its text). The name of a moved file has a hex number that no `.tmp` and no `.wishem-old` of the path has.

| Way                                                              | Folder                                  | Why no kept text can be overwritten                                                                                                                       |
| ---------------------------------------------------------------- | --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A write of a path with `S`, after `done`                         | The run of step 6                       | Pass 2 commits each path one time in a run, and no other run uses the folder                                                                              |
| The same, after `EEXIST` (a save in the gap)                     | The run                                 | The run ends with this commit. The next run has a new folder                                                                                              |
| A removal, after `done`                                          | The run                                 | As for a write                                                                                                                                            |
| A removal and a write that differ only in case                   | The run                                 | The write has no `S`, so it moves nothing                                                                                                                 |
| Two removals that differ only in case, model folder with no case | The run, then a new one                 | `lstat` finds the name of the first one                                                                                                                   |
| The removed file of a pair goes back after a failed write        | The run, when a later save is there     | The path moved one time in this run, and `lstat` finds a name that differs only in case                                                                   |
| Put back in the block (the moved file is not `S`), then a save   | The run                                 | The path moved one time in this run                                                                                                                       |
| Put back of an `aside` file at step 1, with a later save         | A new folder for this file              | No run has it                                                                                                                                             |
| The moved file is gone                                           | None                                    | Nothing moves                                                                                                                                             |
| The moved file is the same file as its path (linked back)        | None                                    | Only the moved name goes; the text is at the path                                                                                                         |
| The second run of step 6 (step 7), and each restart              | A new folder for each run               | The case of the review: the hand edit and `P1` go to two folders                                                                                          |
| The repair, one or more moved files of one path                  | A new folder for each file that is late | No two files share a folder. The newest one goes back with a `link` that fails when a file is there                                                       |
| The repair after a kill in a repair or between two moves         | New folders                             | A move is one rename: each file has one name, in the code folder or in a replaced folder                                                                  |
| `EXDEV`: the copy at the second read                             | The run of the move, or a new one       | `COPYFILE_EXCL`. `EEXIST`, or a folder that is gone: a new folder. The folder is not removed while a file waits. Two writes of one path: two moved names  |
| `EXDEV`: a kill in the copy                                      | A new folder at the repair              | The moved file is there until the copy ends. The cut copy stays as a second, partial file                                                                 |
| A move that fails (`EACCES`, the folder is gone)                 | None                                    | The file stays at its moved name, which no later move takes, and the line names it. The repair of the next start tries it again                           |
| Two storages of one process                                      | Each its own                            | The exclusive `mkdir`, also with one model folder                                                                                                         |
| Two workbenches on one project                                   | Each its own                            | The exclusive `mkdir`. A repair that takes the moved file of a running commit links it to the path: `gone`, `EEXIST`, or "the same file" (one case below) |
| A person or a program that writes into the folder of a run       | The run, or a new one                   | `lstat` finds its file. A file that it makes between two synchronous calls, in a folder with a random name, is not found                                  |
| An entry that is not a regular file (a link, a FIFO, a folder)   | As above                                | `lstat` sees each kind. A rename of a folder over an empty folder gives no error, so the look is necessary (probe)                                        |
| A folder with no hard links                                      | As above                                | The move to the replaced folder uses no link                                                                                                              |

**A rename and not a link.** The lead agent prefers `link` and `unlink` when they cost no more. They cost more here. A kill between the two calls of a removal leaves one inode with a replaced name and a moved name. The repair puts the moved name back. A save in place at the path then changes the kept text (probe: the kept file had the text of the save). A folder has no hard link (`EPERM`), and on macOS `link` follows a symbolic link (by documentation). The `lstat` and the rename are in one synchronous block, in a folder that only this run knows.

One case is left: a second workbench starts on the folder, and its repair links a removed file back between the "same file" look and the rename of the first one. The path and the replaced file are then one inode, and a later save in place changes both. The text is the one of the path at that time, and it is also in the record of the first process. It needs two workbenches on one project and a window of a few microseconds.

## L1: a view of the installed workbench

`wishem workbench` gives no `views`, so `startWorkbench` uses `src/views` of the installed `workbench-app`. Each other code folder of a project is in the project. The main requirement "The workbench of a project writes nothing in the installed workbench" is absolute. The ways that a code storage can write in that folder: the writes and removals of step 6 (a rewind, an input of a tool), the put back, the temporary files, the moved files, the repair at the start, and the check of hard links. A watch, a read, and an open handle write nothing.

| Option                                                                    | Why                                                                                                                                                                                      |
| ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The folder is only read, and the state follows the disk after a rewind    | Selected. One rule in step 2 of D5. No path has a difference that stays, the state is what the page draws, and a restart gives the same. Each read of the state (#878, #1015) is correct |
| The folder is only read, and the state keeps the text of the rewind       | The state has a text that no page draws, each stop prints a line for each path, and a restart changes the state. A path stays different for the run                                      |
| The views of the workbench are not in the state of an installed workbench | #1013 says that each view is a part of the state. #1015 could not read them                                                                                                              |
| A copy of the views in each project                                       | A change of the layout of a project and of the page (the fixed glob of `src/views.ts`). It can come later with no change of a format                                                     |
| `viewTypes: false` as the signal                                          | `--no-view-types` of a checkout has a different meaning                                                                                                                                  |

No Agreed item of #870 or #1013 is broken: "Each change of that wish is removed, also the script" is about files that a wish can write, and Wishem cannot write the files of an install (the main requirement). A tool of #1015 that changes a view of the installed workbench must refuse. Without that, the storage sends the text of the disk after the input. The three conditions of "When to ask the owner" are not all true: the decision can change later.

The rule costs one more input after a rewind, only when a person edited a view of the install in this run after the target. The redo is not affected: the record keeps its positions.

## Points that the review of the revision did not have

- `EEXIST` of the copy after `EXDEV` also takes a new folder.
- M6: the removal of a pair is held with its write. Without that, the removal runs and no write follows.
- I1: a moved file that is the same file as its path loses only its moved name. The repair of a second workbench gives this case.
- Lint of the `.mjs` fixtures of `host-nodejs` and `construct-manager` needs an ignore, as `construct-manager` has for its other fixtures (Tasks 3b and 7).
- The tests of `workbench-archive` have exact lists of the parts of the link (Task 8).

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
| `createByteStore().write` of 10 KB (not used)                                                  | median 0.2 to 0.3 ms, maximum 0.7 ms. A byte order mark, `\r\n`, and a multi-byte text come back equal      |
| A file with the name of the hash and a wrong content                                           | `write` gives the hash, and `read` gives no value. So the job reads after the write                         |
| `.wishem` is a file                                                                            | `write` rejects with `ENOTDIR … mkdir`                                                                      |

## The review of the plan (2026-11-30)

The lead agent accepted each finding of the review. These points need more than the review says:

- P-I4: `dev:ino` is not enough (probe 3). The storage keeps a handle of each folder.
- P-I3: The set of undone digests holds each earlier value of the digest of the state, and not only the last one: two quick edits and then a rewind can have a load of the first edit in progress. A full proof is not possible with the digest of a folder. The open case is a load of a mix of undone code and a hand edit that the state did not have. The proposal, the spec `wishem/workbench/workbench-scripts`, and Task 6 say it.
- P-I1: The job keeps each text that it replaces, and not only the text of a hand edit: the record ends with the process, so the text of a wish has no other place on the disk either. `.wishem/` was not ignored by git in this repository.
- P-I5: The paths whose size did not change come first in the order of the limits. With only "the paths of the part first", a file that grows would hold a file of the part that did not change.
- P-C1: "It was not state" also holds a removal that a wish of #1015 makes of such a path, because the storage does not know the cause of a change of the part. #1015 can decide to change it.
- P-M1: For two paths that differ only in case, the removal comes directly before the write, and the link is the compare of the new path. No compare of `dev:ino` is necessary.

## Why the jobs of D5 are enough

A write happens only when the file that it moved was equal to the last sync, and each other content becomes an input first. So an unread edit does not go (except in a folder with no hard links), and each content that the storage overwrote is in the record and in the replaced folder. All files of one change come in one block, so a watch or Vite does not load new code with an old sidecar. An edit never causes a write of the same path, so two storages, a formatter, and the generator of the view types end: the generator adds a prop map, the storage takes it as an edit, and nothing is written.

## Risks that no implementer needs

- [One more input for a hand edit] → Tests with exact sequence numbers change (Task 8, Task 9). `e2e-server.ts` gives each server its own copy of the views, so an edit of `src/views/` by one spec reaches no other server.
- [The part is sent whole at each change] → At most 4 MiB, over the loopback.
- [The record of a run goes with the process] → As for the model. The replaced files stay.
- [`.wishem/replaced/` grows] → One file for each write over a file, at most 256 KiB each, with no limit of the number (D6).

## Bugs of the same files

| Issue                                                                             | What this change does                                                                          |
| --------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| #914 (editor files are helper files; not a Bug by type)                           | Decided and fixed by D3. The archive step comments on it                                       |
| #941 item 1 (kept answers after a failure during a replay)                        | Not fixed. The files do not depend on the answers. Step 9 tests a rewind with a failed process |
| #941 item 2 (a refused `reloaded` is the last load)                               | Not fixed. D9 uses the last load less: not when the digests agree                              |
| #1044 (two rewinds to 0 in one turn)                                              | Not fixed. D9 does not change `begun` or `start()`. No test sends two rewinds in one turn      |
| #1037 (PR #1055) and #1058 (list values of a handler)                             | No behavior meets. See "The work next to this change"                                          |
| #979 (message of a name that is not in the map)                                   | Not touched                                                                                    |
| #943 (a label crosses a group boundary)                                           | Not fixed. Task 9 renders the same diagram and moves no label of it                            |
| #1007 (a component field shows a wrong component)                                 | Not touched: no change of the panel                                                            |
| #1032 (`order-enabled.guide`: an ID in use), #1039 (servers stay after a timeout) | Not fixed. The new tests use one link each and no new Playwright server                        |
| #1034 (`library-features.mjs`)                                                    | Not touched                                                                                    |

## Alternatives

- **Git, or a folder of backups, as the undo.** It is a second history, and one undo would have two parts that can disagree. Rejected.
- **A question before a rewind that takes a hand edit** (the warning of R12). A rewind comes from each link client. Rejected for `hub/rewind`. The undo control of #877 can ask.
- **Copies by hash in `.wishem/blobs/`.** No person finds them when the terminal is gone, and #902 would remove them. Rejected.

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
- **#969 (the pattern).** `package.json` and the lockfile are not code files. #969 makes its own part and can use `attachCodeStorage` as the pattern. `prepareChange` of `replace-file.ts` is reusable, also for #1065 (the model folder).
- **#911 (deferred).** It does not hold this change.
- **#733, #859 (generated types).** Not touched.

## What was not run

The plan has no run of the new behavior. The seven results "after the change" of the test guide come from the rules of D5 and D9 and from the base results. macOS and Windows were not probed: the removal of a path with a different case (D5) comes from the rules of these file systems.

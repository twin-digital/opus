# Tasks

Order: 1; 2 and 3a (after 1); 3b (after 3a); 4a (after 3b); 4b (after 4a); 4c (after 4b); 5 (after 4c); 6 and 7 (after 2); 8 (after 5 and 6); 9 (after 8). Tasks 3a to 4c each end with a state in which lint, the type check, and the tests of `host-nodejs` pass. Tasks 8 and 9 start after the merge of #900 into `main`, when it is merged by then.

Rules for each task:

- Read only the sections and requirements of the `Read:` line before the first step. When a name of `design.md` "Context" is not on the branch, stop and report it.
- Write each test first, and show its failing run in the report before the code. A test with real processes or a browser that you write after its code: break the code on purpose, show that the test fails, restore the code, and give the failing run in the report.
- Run lint, the type check, the tests, and builds only for the packages that the task names, from the root of the worktree, in a slot: `node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>`, with no pipe. Exit code 75: run the same command again, at most 40 times. Exit code 124: stop and report it. Each other exit code is the result of the command.
- Each command ends in less than 150 seconds. Run one package in each command, and split a long test run by file.
- An automated test with real processes or a browser keeps a margin: each time limit is at least 3 times the expected time in CI (CI is about 6 times slower than a local run, so the limit is at least 18 times the local time), each wait has its own limit, the sum of the waits is less than the test timeout, and the test leaves no process, on a pass or on a failure (it kills each process that it knows, or its process group).
- A test of an event during a start or a write has a hold point that is an event: a promise of `holdCodeWrite` or `holdWrite`, a call of `onCommitStep` or of the `onStep` of `putBack` (synchronous, so the test acts between two steps of a commit with synchronous calls of `fs`), a call of `onCodeSync` or `onSync`, an `applied` event, or a line of the output. A delay or a poll is not a hold point. A test that proves that something does not occur waits for a later known event (for example a later input of a different file), not for a time. The 50 ms of the storage is `quietMs`, and a unit test can drive it with fake timers. A test that counts inputs of a burst with a real watch uses `quietMs: 1000`, or it counts only in the controlled test (fake timers) and checks only the end texts with the real watch. `startWorkbench` and `startConstruct` have no `quietMs`, so their tests never count the inputs of a burst or of a save in two steps.
- Each new test has a break: a change of the code, named in the step or in the report, that makes the test fail. Show that run, and restore the code.
- A test of a step that restores a state uses a history in which each restored value differs from the current value.
- A test that edits a file that a watch reads says how it saves: in place with `writeFile`, or by rename (a temporary name that starts with `.`, in the same folder).
- The children of `childProcessLauncher`, the script process, `recordedLibrary`, `replace-child.mjs`, and `storage-child.mjs` run `dist/` (`../../dist/<file>.js` of `host-nodejs`, which has one file for each source). Build the package that the task names before the first failing run, and after each change of a source.
- Run the tests with real processes with Node.js 24 and Node.js 26. Put the other version first in the path: `PATH="$HOME/.nvm/versions/node/<version>/bin:$PATH" node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>`. Give the version of each run in the report. Do not change the minimum Node.js version of a product build.
- No test installs packages with npm, except the existing archive tests.
- Write scripts, notes, and the report only in `.superpowers/` of the worktree, the report as `.txt`. Write no file to `/tmp`. A test can make its own folder with `mkdtemp`, and removes it. No command removes a path that comes from a variable or a glob.
- Run Prettier on each file that you change. Commit with `git commit --no-verify`. Do not push.
- Report each thing that is not in the scope of the task, and do not correct it.
- Use ASD-STE100 in each document and comment that you write.

## Internal interfaces of `host-nodejs`

Tasks 3a to 5 use these names. They are not exported from the package, except `repairCodeFolders` (design "Interfaces").

```ts
// src/code-folders.ts and src/code-storage.ts
interface CodeRead {
  readonly files: CodePart
  readonly held: ReadonlyMap<string, string>
  /** The role and the reason. `code` is the code of the error, for example `EACCES`. */
  readonly unreadable: ReadonlyMap<CodeRole, { readonly reason: string; readonly code?: string }>
}
/** `synced`: the order of the limits (D4). Default: no path. */
const readCodeFolders: (folders: CodeFolders, synced?: CodePart) => Promise<CodeRead>
interface CodeStorage {
  watch(): void
  close(): Promise<void>
}
const attachCodeStorage: (options: {
  hub: Hub
  id: string
  folders: CodeFolders
  /** The model folder that keeps each file that the storage overwrites or removes, in `.wishem/replaced/`. */
  modelFolder: string
  first: CodeRead
  log: (line: string) => void
  onSync?: (sync: CodeSync) => void
  holdWrite?: (paths: readonly string[]) => Promise<void>
  onCommitStep?: OnCommitStep
  quietMs?: number
}) => CodeStorage
// src/replace-file.ts
/**
 * `start`: before the move. `compared`: also when the moved file is not `S`, before the put back. `back-linked`: between
 * the link and the unlink of a put back. `done`: the temporary file is gone, and the moved file is not yet in the
 * replaced folder.
 */
type CommitStep = 'start' | 'moved' | 'compared' | 'back-linked' | 'placed' | 'done'
/** For tests: a synchronous call between two steps of a commit or of a put back. */
type OnCommitStep = (step: CommitStep, target: string) => void
/** `moved`: for the replaced folder. `aside`: a file that could not go back. */
interface CommitResult {
  result: 'done' | 'edit' | 'failed'
  error?: Error
  moved?: string
  aside?: string
}
interface PreparedChange {
  commit(): CommitResult
  discard(): void
}
/** `text`: `null` removes the file. `expected`: `S`. */
const prepareChange: (change: {
  target: string
  text: string | null
  expected: string | undefined
  hardLinks: boolean
  onStep?: OnCommitStep
}) => Promise<PreparedChange>
/** `undefined`: not known, because the file cannot be made. */
const hasHardLinks: (folder: string) => Promise<boolean | undefined>
/**
 * Puts back one moved file. `aside`: the path has no file, and each way failed. `later`: the path has a different file.
 * `gone`: the moved file does not exist.
 */
const putBack: (
  moved: string,
  target: string,
  hardLinks: boolean,
  onStep?: OnCommitStep,
) => 'back' | 'later' | 'aside' | 'gone'
/** Makes `<model folder>/.wishem/replaced/<time>-<4 hex>`, which no other call gives. */
const makeReplacedFolder: (modelFolder: string) => string
interface KeptFile {
  /** The place of the file: in a replaced folder, or the moved name when it stays. Absent: no file is left to keep. */
  place?: string
  /** `EXDEV`: the moved file waits for its copy. */
  crossDevice: boolean
  error?: Error
}
/** Moves one moved file to `<folder>/<role>/<name>`, or to a new replaced folder when that name is taken. */
const keepMoved: (move: {
  moved: string
  target: string
  folder: string
  role: CodeRole
  modelFolder: string
}) => KeptFile
/** The copy after `EXDEV`, with the same rules. */
const copyMoved: typeof keepMoved
```

## The lines of the code storage

With absolute paths (`wishem: product: …` for the product):

```text
wishem: wrote <path>
wishem: wrote <path> (the file before it: <model folder>/.wishem/replaced/<time>-<4 hex>/scripts/<file>)
wishem: removed <path> (the file before it: <model folder>/.wishem/replaced/…)
wishem: the rewind replaced hand edits of scripts/Count.ts, views/Count.tsx. They are in <folder>. A rewind to 41 restores them.
wishem: <path> was saved during its write. The save is in <replaced file>
wishem: <path> was put back: a write of it did not end
wishem: <path> has a newer file, so the file of a write that did not end is in <replaced file>
wishem: cannot put back <path>: EACCES: permission denied, link …. The file is <moved file>
wishem: the folder <path> has no hard links, so a save at the moment of a write can be lost
wishem: the folder <path> is only read, so the state follows its files
wishem: <path> was edited by hand at the same time, so the edit stays
wishem: <path> is not kept in the state: it is not a regular file
wishem: <path> is not written: it is not a regular file
wishem: <path> is not removed: it was not state at that position
wishem: cannot write <path>: EACCES: permission denied, rename …
wishem: cannot write <path>: the file before it cannot be kept: EACCES: permission denied, mkdir …
wishem: the folder <path> cannot be read, so its code is not kept: ENOENT: …
wishem: the folder <path> was replaced, so its code is not kept
wishem: the process stops, and <path> does not hold the last change of the code
```

## Task 1: The code part

Read: design.md D2, "Interfaces" (`core`), "Data Model"; spec `wishem/core/code` (all)

Files: `core`: `src/code.ts`, `src/code.test.ts`, `src/code.hub.test.ts` (new), `src/index.ts`, `src/index.test.ts`, `README.md`; `nodejs/wishem/CLAUDE.md` (the line of `core`); `.changeset/1013-01-core-code-part.md`

Interfaces: produces `createCode`, `codeInputs`, `setFilesType`, `isCodeFileName`, `isCodePath`, `CODE_LIMITS`, `CodePart`, `CodeRole`, `SetFilesPayload`

Rules of the code: Check the path with a regular expression on the whole path. `Object.hasOwn` reads an entry. The first files get the same checks, and a problem is a `ModelError`. The UTF-8 length of a text comes from a loop over its code units (no `TextEncoder`, `core` has no Node.js types). The total of a part is kept in a `WeakMap` by the part object, so an input costs only its own files.

- [ ] 1.1 Write failing tests of `isCodeFileName` and `isCodePath`: each name of the spec for each role, 128 and 129 characters, a name of only an extension (`.ts`), `Color.TS` (not a code file name), `scripts/x.ts/`, `Scripts/x.ts`, `scripts//x.ts`, `colors.gen.ts` (a correct name), `Color.script.gen.ts` and `Color.view.gen.ts` (not correct in each role), `views/__proto__.ts` (a correct name, and the part has it as an own key). Then write them. Verify.
- [ ] 1.2 Write failing tests of `createCode` with a real hub: the first files, a first file that is not correct (path, text, limit: one `ModelError` with each problem), each scenario of "One input changes one or more code files" and "The code part refuses files that are not correct", a payload that is not an object, `files` with no entry or that is an array, a value of a number, an input of a different type, the total at the limit and one byte above it (with a multi-byte text), 1000 and 1001 files, a removal and an addition in one input at the limit of the files. Then write the code. Verify.
- [ ] 1.3 Write failing tests of the rewind and of a replay of the record as JSON (`code.hub.test.ts`), with a checkpoint interval larger than the number of inputs. Break the copy of the part on purpose (change the part in place), and show that they fail. Verify.
- [ ] 1.4 Document the part in the README (its example is a tested block, as the other ones), add the exports, the line of `CLAUDE.md`, and the changeset (minor of `core`). Run lint, the type check, the tests, and the build of `core`.

## Task 2: One rule for the files of a scripts folder

Read: design.md D3, "Interfaces" (`scripts`); spec `wishem/scripts/script-contract` (all of the delta), `wishem/core/code` "The name of a code file follows one rule"

Files: `scripts`: `src/digests.ts`, `src/digests.test.ts`, `src/digests-text.test.ts` (new), `src/watch.ts`, `src/watch.test.ts`, `src/read-sources.ts`, `src/node.ts`, `src/node.test.ts`, `src/suffixes.ts`, `README.md`; `agent`: `guide/script-api.md` (only when a text names helper files); `.changeset/1013-02-scripts-code-files.md`

Interfaces: consumes `isCodeFileName`, `CodePart`; produces `digestScriptFiles`, `codeDigests`

- [ ] 2.1 Write failing tests: `Count.ts~`, `.Count.ts.swp`, `4913`, `notes.md`, and `.Count.ts.1a2b3c4d.tmp` change no digest and give no event of the watch (the watch test then saves `Count.ts` and checks that the first report names only it), and `.Count.script.json` is not loaded. Then use `isCodeFileName('scripts', name)` in `digests.ts` and `watch.ts`. `read-sources.ts` (line 44 and after: it wraps the import with `inScript`, #900) has only a sidecar rule and no helper-file filter: change it only where D3 needs it. Verify. `grep` the tests and the documents that name a helper file, and put the list in the report.
- [ ] 2.2 Write failing tests of `digestScriptFiles` and `codeDigests`: equal to `readScriptDigests` for a folder with two scripts, a helper, a generated file, a test file, a `.md`, and a helper `colors.gen.ts` (it changes the digest), a script with no code file; a byte order mark, `\r\n`, and a multi-byte text; a changed text; no script. Then make `readScriptDigests` read the files and call `digestScriptFiles`. Verify that no existing test of the digests changes, except for a file that is not code.
- [ ] 2.3 Update the README, and add the changeset (minor of `scripts`). Run lint, the type check, the tests, and the build of `scripts`, and the tests of `update` and of the files `*reload*` of `construct-manager`.

## Task 3a: Read the code files, and replace a file with no lost save

Read: design.md D4, D6 (from the start to "The replaced file"), "Interfaces" (`host-nodejs`: `CodeFolders`), "Security" (Paths, Links and special files); "Internal interfaces of `host-nodejs`" of this file; spec `wishem/host-nodejs/code-storage` "The first read takes the code files of the folders", "A file that is not a regular text file is not state", "A newer hand edit wins over a write", "A write loses no save of a person", "The limits of a write are known", "The storage keeps each file that it overwrites or removes", "A replaced file is never overwritten"

Files: `host-nodejs`: `src/code-folders.ts`, `src/code-folders.test.ts`, `src/replace-file.ts`, `src/replace-file.test.ts`, `src/replace-file.races.test.ts` (all new)

Interfaces: consumes `isCodeFileName`, `CODE_LIMITS`, `CodePart`, `CodeRole`; produces `CodeFolders` (with `readOnly`), `CodeRead`, `readCodeFolders`, `readCodeFileSync` (one path, for the compare: the text, a reason, or absent), `prepareChange`, `putBack`, `makeReplacedFolder`, `keepMoved`, `copyMoved`, `OnCommitStep`

The order of the limits: each read counts the paths of the last sync whose size is the size of their synced text, then the other paths of the last sync, then the other paths; each group in the order of the names.

- [ ] 3.1 Write failing tests of `readCodeFolders`, one for each row of D4: both roles, one role, the order, a link to a file in the folder and out of it, a link to a folder with a code file name, a FIFO (`mkfifo`; skip on Windows), a file of 262144 and 262145 bytes, bytes that are not UTF-8, U+0000, a byte order mark that stays, the total, the 1001st file, with `synced`: a file of the part that grows above the total (only it is held), 1000 files of the part and 5 more (only the 5 are held), no more than 4 MiB read (a spy counts the bytes); a folder that does not exist (its reason has the code `ENOENT`), a folder that is a link, a file with no read permission (skip as root). A spy of `fs` shows that no byte of a link target is read. A file `.Color.ts.1a2b3c4d.wishem-old` is not read. Then write it.
- [ ] 3.2 Write failing tests of `readCodeFileSync`: each result, a path that becomes a link between `lstat` and the open (the spy replaces it at the `lstat` call: the hold point), and a FIFO with no writer. The FIFO test runs the read in a child process with a kill after 30 seconds, so a read with no `O_NONBLOCK` fails the test and leaves no process (skip on Windows). Then write it.
- [ ] 3.3 Write failing tests of `prepareChange` with no second process: a write, a new file, a removal; `commit` is synchronous; the modes `0o755` and `0o600`; `discard`; no temporary file after each result; the steps of `onStep` in order. A failure at each step, with a mock: the move (`EBUSY`: nothing changed), the read, the link of the new file (`ENOSPC`: the old file is back, the same inode), the unlink of the temporary file (the result is `done`). `putBack`: `EEXIST`, a link, a FIFO, a folder, `EPERM` of the link (the rename), and a failure of each way (`aside`, the moved file has its bytes), a moved file that does not exist (`gone`). `makeReplacedFolder`: a folder that exists with the name (a mock of the random bytes: a different name; break: a recursive `mkdir`). `keepMoved`: a rename with the same inode, `EXDEV` (a mock; a FIFO and a link stay, and no call copies them), a replaced file that exists (it keeps its bytes, and the moved file goes to a new folder; break: no look before the rename), a replaced name that differs only in case (a mock of `lstat`; the same), a folder that a person removed (the moved file stays, with its bytes), a moved file that does not exist (no place), a moved file that is the same file as its path (it loses the moved name, and no replaced file is made; break: no compare of the two names). `copyMoved`: the bytes, a replaced file that exists (a new folder; break: no `COPYFILE_EXCL`), a failed copy (the moved file stays). A `.tmp` or a `.wishem-old` that has the first hex number (a mock of the random bytes): a different number, and the file keeps its bytes (break: no look). Two files whose inode numbers are equal only as numbers are not the same file (a mock: `2n ** 63n + 1n` and `+ 2n`; break: `Number`). Then write it. More breaks: the result of the link is ignored; the put back is left out.
- [ ] 3.4 Write failing tests of each interleaving in `replace-file.races.test.ts`: the test acts as the person in `onStep`, at `start`, `moved`, `compared`, and `placed`. At each point: a save in place (create or truncate), by a rename, by a removal and a new exclusive file, through a handle that was open before, a removal, a link, a FIFO, and a folder. For a write, a new file, and a removal. Each text differs from each other text. Expect for each cell: the bytes at the path, the bytes of the moved file, the result, and the error that the call of the person got. A text of the person whose call gave no error is at the path or in the moved file. A save at `start` and one more at `moved`: both texts are there. Two scenarios of "The limits of a write are known": an open with `r+`, and a removal that ignores a missing file, at `moved`. The third one (a handle and a different file system) is in 3.3 with the mock of `EXDEV`: the copy has the text before the late write, and the write gives no error. Break: the moved file is not unlinked. Then the same table with `hardLinks: false`, with no loss at `start`, `moved`, `compared`, and the old text is never lost. Breaks, one at a time: no compare; `renameSync` in place of `linkSync` for the new file; `renameSync` in the put back of a regular file. Each break fails a different cell. Run lint, the type check, the tests of the new files, and the build of `host-nodejs`.

## Task 3b: Two processes, and the repair after a crash

Read: design.md D4 "The folder", D6, "Security" (Links and special files); "Internal interfaces of `host-nodejs`" and "The lines of the code storage" of this file; spec `wishem/host-nodejs/code-storage` "A write loses no save of a person", "A reader gets no partial file", "The storage keeps each file that it overwrites or removes", "A replaced file is never overwritten", "A start repairs a write that a crash cut", "A folder with no hard links", "A folder can be only read"

Files: `host-nodejs`: `src/replace-file.ts`, `src/replace-file.processes.test.ts`, `src/repair-code-folders.ts`, `src/repair-code-folders.test.ts`, `src/fixtures/replace-child.mjs`, `src/fixtures/save-child.mjs` (new), `eslint.config.d/10-ignores.js` (new: it ignores `src/fixtures`, as the one of `construct-manager` ignores its fixtures)

Interfaces: consumes Task 3a; produces `hasHardLinks`, `repairCodeFolders`

- [ ] 3.5 Write failing tests of many saves and writes at one time, with two processes: `save-child.mjs` saves with 4 ways (in place, rename, removal and new file, open handle), 150 rounds each. A round starts at one `hrtime` for both processes, with a jitter of -110 to +150 µs. The test counts the lost versions (a save with no error whose text is at no place) and expects 0; it also prints the saves that met a write, and expects no number of them. Expected: 1.2 s local, 8 s in CI; the limit of the child 40 s, of the test 90 s. Break: `renameSync` in place of `linkSync` (about 50 lost of 600). A reader loop in a child process during 300 commits of 200 KiB sees only full texts or `ENOENT` (limits 40 s and 90 s; break: `writeFileSync` to the path). Each child is killed in `finally`. Run the file with Node.js 24 and 26.
- [ ] 3.6 Write failing tests of `hasHardLinks` (true, each error of the link, a file that cannot be made is "not known", no file stays) and of `repairCodeFolders`: each scenario of "A start repairs a write that a crash cut"; `replace-child.mjs` kills itself with `SIGKILL` in `onStep` at `start`, `moved`, `compared`, `placed`, and `done`, for a write, a removal, and a put back (also at `back-linked`), and directly after the move to the replaced folder, each with and with no save of a person after the kill (at most 40 children, 10 at one time; a child has 0.3 s local and 2 s in CI, its limit 20 s, the test 110 s). Also: three moved files of one path (the newest `ctime` is back, the two other ones are in two replaced folders; break: one replaced folder for the call and no look before the rename), a second repair after one cut between two moves (a new folder, the first one keeps its file), `EXDEV` of a move to a replaced folder (a mock: the copy comes in the same call), a folder that is only read (a moved file and a `.tmp` stay, with no line; break: the repair of each folder), a folder that does not exist (no line), a name that is no code file name (it stays), a moved link, a `.tmp` that is the same file as its path (it goes) and one that is not (it stays), two files whose inode numbers are equal only as numbers (a mock: `2n ** 63n + 1n` and `+ 2n`; the moved file is kept), a replaced folder that cannot be made (the moved file stays, one line), a failure (`EACCES`, a mock: one line, no throw), no hard links, a second call with no change and no line. Breaks: no repair; a repair that renames over the path; no compare of the same file.
- [ ] 3.7 Run lint, the type check, the tests (by file), and the build of `host-nodejs`. Verify that `src/model-folder-storage.ts` has no change. The changeset is in Task 5.

## Task 4a: The jobs of the code storage

Read: design.md D4, D5, D6, D8 ("A folder that is only read"), "Interfaces" (`host-nodejs`: `CodeFolders`, `CodeSync`), "Data Model" (the state diagram), "Failure Modes"; "Internal interfaces of `host-nodejs`" and "The lines of the code storage" of this file; spec `wishem/host-nodejs/code-storage` "The first read takes the code files of the folders", "A hand edit is an input", "A write of the storage does not come back as an input", "A change of the code part writes the files", "A failed write is reported and tried again", "A write loses no save of a person", "A folder can be only read"

Files: `host-nodejs`: `src/code-storage.ts`, `src/code-storage.test.ts` (a real folder, a real hub, a real watch), `src/code-storage.controlled.test.ts` (mocked `fs.watch` and fake timers), `src/test/code.ts` (all new)

Interfaces: consumes Task 1, Task 3a, and Task 3b; produces `attachCodeStorage`

This task writes the storage with all of D5 and D6, except these parts, which a later task adds with its tests: `foreign` and the removal of it (4b); the call of `hasHardLinks`, the line of the rewind (`handTexts`, `rewound`), and the last job of `close()` (4c). Here, `close()` stops the watches and the timer, waits for the running job, and closes the handles and the ports.

- [ ] 4.1 Write failing controlled tests of the jobs, with no real watch: steps 1 to 7 of D5 one by one, the two causes, one job at a time with one more after a request, no job for an input that changes no code, the order of the writes, one `holdWrite` for each job, a difference in pass 1 (no file is written) and in pass 2 (the next files are not written), a pair that differs only in case (a mock of `fs` with no case: the temporary file exists before the removal, the removal comes directly before the write; the write fails: the old file is back with its `S`; on the real file system: two files), a new file that gives `EEXIST` two times with no file in the read (one line, the other files are written: a break with no limit must not block the test, so the mock throws at the 10th call), the same for the write of a pair (the removal of the pair is held too), `ENAMETOOLONG` of a prepare and of a move (mocks: one line, the other files are written, a later job prints nothing, a change of the file or of the part tries again; break: no `blocked`), the moved files of a job that ends with `done`, `edit`, and `failed` after a removal (each one is in the replaced folder at `onSync`; break: the move only after `done`), a path of `aside` (held, no `null`, put back by the next job; a person who moves the file back: no `null`, then a hand edit is taken; a person who removes it: one `null`; break: `gone` as `aside`), a folder that is only read (a rewind over a hand edit, an input of a different subsystem that changes, adds, and removes a file, a held path, a refused text, the same with a second folder that is written: the sent texts, one line for the folder in each such job, no write; break: the rule of step 2 is left out; step 5 has no guard of its own, because step 2 gives it no path of such a folder (D5)), the second read (the first `quiet` job, which a commit requests also with no event of the watch; one line; a missing replaced file), the count of the inputs of a burst, of a save in place, and of two removals, the lines, `taken`, `written`, `removed`, `held`. Then write the storage.
- [ ] 4.2 Write failing tests of "A hand edit is an input" and "A write of the storage does not come back as an input", with a real watch and `quietMs: 1000`: rename editor, in place, 20 saves and a sidecar, a fault in the code, an added and a removed file, a write and then a hand edit of the same file, two storages on one folder (each with its own hub), a change between the first read and `watch()`. Count the inputs of the record at a later known input. Verify.
- [ ] 4.3 Write failing tests of "A change of the code part writes the files" with rewinds: three texts of one file, an added pair, a removed pair, a rewind forward. Each restored text differs from the current one. The reader loop of the sidecar with no code file runs in a child process. A change of a code file and its sidecar: a `setImmediate` and a promise job that the test starts at the first `onCommitStep` run after the second commit. Verify. Run lint, the type check, the tests of the new files, and the build of `host-nodejs`.

## Task 4b: Conflicts, failures, and files that were not state

Read: design.md D4, D5, D6 (Commit, Put back, The replaced file), D8 ("A folder that is only read"), "Failure Modes", "Risks"; "Internal interfaces of `host-nodejs`" and "The lines of the code storage" of this file; spec `wishem/host-nodejs/code-storage` "A file that is not a regular text file is not state", "A newer hand edit wins over a write", "A write loses no save of a person", "The limits of a write are known", "A failed write is reported and tried again", "A hand edit that the code part refuses stays on the disk", "A removed folder is not an edit", "A rewind does not remove a file that was not state", "A folder can be only read"

Files: `host-nodejs`: `src/code-storage.ts`, `src/code-storage.test.ts`, `src/code-storage.conflict.test.ts`, `src/code-storage.failures.test.ts`, `src/code-storage.foreign.test.ts`, `src/code-storage.read-only.test.ts`, `src/fixtures/storage-child.mjs` (new), `src/test/code.ts`

Interfaces: consumes Task 4a, `save-child.mjs`; produces `foreign` of the storage

- [ ] 4.4 Write failing tests of "A newer hand edit wins over a write" in `code-storage.conflict.test.ts` with `holdWrite`: each scenario; an edit by rename and in place at the hold point; an edit that is equal to the new text (no input, no line); a removal by the person at the hold point of a write; a write by the person at the hold point of a removal; a new input at the hold point (the newer text is written); an edit of a different file at the hold point; 5 rewinds in one turn with an edit at the first hold point. With `onCommitStep`, each scenario of the requirement in the storage (a real hub): a save at `start`, `moved`, `compared`, and `placed` of the first and of the second file of a job, by a rename, in place, and by a removal and a new file; a link and a FIFO at `start`; a save at `start` and one at `moved`. After each test, the folder and the part are equal, and each text of the person is in the record, or in a replaced file that a line names. Breaks, each with its failing test: no compare in pass 1; the result `edit` taken as `done`; `S := P` after `edit`; a missing file of `aside` as an edit; step 3 (an edit is taken at once). One bounded test with `save-child.mjs` against the storage (30 rounds, a `set-files` of a different text for each round, `onSync` ends the round): 0 lost versions at the paths, in the record, and in the replaced files. Expected 4 s local, 24 s in CI; the limit of the child 75 s, of the test 100 s; each wait for `onSync` ends at one common deadline of 85 s, which also kills the child. Break: `renameSync` in place of `linkSync` for the new file fails the cells of `onCommitStep`.
- [ ] 4.5 Write failing tests of "A folder can be only read" in `code-storage.read-only.test.ts`, with real folders and a real hub: each scenario except the one of the repair; a spy of `fs` shows no call that makes, moves, links, changes, or removes an entry of the folder, also at the start and at the stop; a hand edit directly after the rewind (the last text is in the part and on the disk); a rewind forward. The compare of the folder has each name, the bytes, the inode number, and the modification time. The stop scenario with `P ≠ S` is in 4.8. Break: the rule of step 2 is left out. Step 5 has no guard of its own (D5 step 2). Then write failing tests of the failures in `code-storage.failures.test.ts`: a failed move and a failed link of the new file (mocks that fail one time: the old text is at the path) and the next try, a failed write of a code file that stops the sidecar, a refused edit (each limit) and a rewind of its path, a smaller file after it, a burst of a good file, a removal, and a file that the part has no place for (a wrapper of the hub in the test applies a `set-files` that fills the total directly before the `set-files` of the burst): the good file and the removal are in the part, and a rewind writes the good file, a refused file after a change of the part (it is sent again), a folder of 1005 files (the first edit of a file of the part is taken, 5 lines), a FIFO at the hold point (the storage runs in a child process that the test kills after 30 seconds, skip on Windows), a link at the start, a link during the run, a link at the hold point, a file that is not text, a removed folder with the other role still in agreement, a folder that is removed and made again empty and then an input of the other role (no input, no removal, the files of the part stay; also with the same `dev:ino`: the test makes the folder 20 times), a folder that a link to a second folder replaces at `holdWrite` (the second folder stays empty), a folder that cannot be listed for one job (a mock with `EMFILE`) and then can, a watch error. Verify that no test leaves a file `.*.tmp` or `.*.wishem-old`.
- [ ] 4.6 Write failing tests of "A rewind does not remove a file that was not state" in `code-storage.foreign.test.ts`: one test for each reason: a link, a folder, a FIFO, 262145 bytes, not UTF-8, U+0000, no read permission (skip as root; a mock with `EACCES` runs always), the total, the 1001st file, an edit that the hub refused, and a role that cannot be listed at the start (a mock with `EACCES` and one with `EMFILE`). In each one, the file becomes a regular small file, it is in the part, a rewind to the first position leaves it on the disk with one line, and a rewind forward and a hand edit of it work. A views folder that does not exist at the start and is made later: a rewind removes its files. A path of `aside` with no `P` (an input removes the file while it cannot go back) is removed with the line `removed` when it is back, and not with the line of `foreign` (break: `aside` in `foreign`). Break the rule on purpose, and show the failing tests. Run lint, the type check, the tests of the new files, and the build of `host-nodejs`.

## Task 4c: The replaced files, the line of the rewind, and the stop

Read: design.md D5, D6, D8 ("A folder that is only read", "The line of the rewind"), "Failure Modes", "Risks"; "Internal interfaces of `host-nodejs`" and "The lines of the code storage" of this file; spec `wishem/host-nodejs/code-storage` "The storage keeps each file that it overwrites or removes", "A replaced file is never overwritten", "Wishem does not read or remove a replaced file", "A line names the hand edits that a rewind replaced", "A folder with no hard links", "A start repairs a write that a crash cut", "A folder can be only read", "The stop of the storage loses no file"

Files: `host-nodejs`: `src/code-storage.ts`, `src/code-storage.replaced.test.ts`, `src/code-storage.stop.test.ts` (new), `src/fixtures/storage-child.mjs`, `src/test/code.ts`; `nodejs/wishem/.gitignore` (new), `workbench/eslint.config.d/` (new folder) with `60-replaced.js` (new), `sample-product/eslint.config.d/60-replaced.js` (new)

Interfaces: consumes Task 4b; produces the complete `attachCodeStorage`

- [ ] 4.7 Write failing tests of "The storage keeps each file that it overwrites or removes", "A replaced file is never overwritten", "Wishem does not read or remove a replaced file", "A line names the hand edits that a rewind replaced", and "A folder with no hard links" in `code-storage.replaced.test.ts`: each scenario (the one of the copy of a model folder is in 8.6), a file with a byte order mark and `\r\n`, two writes of one text (two folders), an input that the test sends at the last `onCommitStep` of a job so that the same job writes the path again (two folders, the hand edit is in the first one), a restart of step 6 after `edit` of the second file and a second write of the first file (two folders), two storages on one folder and one model folder that write one path (two folders), a replaced file that a person made in the folder of the job at `onCommitStep` (it keeps its bytes, and the moved file is in a new folder), an `EXDEV` copy with a second write of the path before it (a mock; two folders, each text is there), the form of `<time>`, an empty replaced folder after an `edit` (removed), a failed move to the replaced folder that is not `EXDEV` (the line names the moved file); the line of the rewind: two rewinds before one job (the first `seq`), a rewind forward before the job (no line), a hand edit that wins (its path is not in the line), an undo, a redo, and a second undo (two lines), a removal, a removal by a person and a rewind (the line `wrote`, no line of the rewind), a rewind to the `seq` of the line (the bytes). The check of hard links: a start, a hand edit, and a stop make no file in the folder (a spy of `fs`); the check comes one time, before the first prepared change; a file that cannot be made one time, and the next job asks again; a folder that is only read gets no check. A process that is killed (`SIGKILL`, `storage-child.mjs`) at each `onCommitStep` of the second file of a rewind of three files, and directly after the line; then a new storage on the folder: each file has its old or its new text, each hand edit is at its path or in a replaced file, the part is equal to the folder. Add `nodejs/wishem/.gitignore` (`/workbench/model/.wishem/`, `/sample-product/model/.wishem/`) and `eslint.config.d/60-replaced.js` in `workbench` and in `sample-product` (it ignores `model/.wishem/**`; show `eslint model` with a `.ts` file in `model/.wishem/replaced/t/scripts/` before and after, and remove the file), and check `git check-ignore` for a replaced file of the two folders. A test with the watch of a model folder storage shows that a replaced file gives it no read, up to a later known event. Breaks: the replaced file is removed; the replaced folder of one run of step 6 is used for the next run with a rename that does not look; `rewound` is never dropped; `hasHardLinks` at the start. Verify.
- [ ] 4.8 Write failing tests of the stop in `code-storage.stop.test.ts`: each scenario, the stop scenario of "A folder can be only read" (break: the last job writes it), the second read at `close()`, a moved file that waits for its copy at `close()` (a mock of `EXDEV`), a link, a refused file, and a hand edit in the quiet time with `P = S` (no line), a stop with a running job, a stop in the quiet time with an edit, a stop of a storage whose `watch()` was not called (no open handle of a folder is left), the same promise on each call, and a hub that is stopped before `close()`. Verify. Run lint, the type check, the tests of each `code-storage` file, and the build of `host-nodejs`, and the lint of `workbench` and of `sample-product`.

## Task 5: The construct keeps code, and the link refuses its inputs

Read: design.md D6 (The repair), D7, D8 (the first three paragraphs), "Interfaces" (`hub`, `host-nodejs`), "Security"; "The lines of the code storage" of this file; spec `wishem/hub/link`, `wishem/host-nodejs/server`

Files: `hub`: `src/link/serve-link.ts`, `src/link/serve-link.refused.test.ts` (new), `src/index.ts`, `README.md`; `host-nodejs`: `src/link-server.ts`, `src/serve-hub.ts`, `src/serve-hub.test.ts`, `src/start-construct.ts`, `src/start-construct.code.test.ts` (new), `src/index.ts`, `README.md`; `nodejs/wishem/CLAUDE.md` (the line of `host-nodejs`); `.changeset/1013-03-hub-refused-inputs.md`, `.changeset/1013-04-host-code-storage.md`

Interfaces: consumes `attachCodeStorage`, `readCodeFolders`, `createCode`, `setFilesType`; produces `ServeLinkOptions`, `ConstructOptions.code`, `onCodeSync`, `holdCodeWrite`, `CODE_ID`, `PRODUCT_CODE_ID`, `repairCodeFolders` (export)

- [ ] 5.1 Write failing tests of `refusedInputs` in memory: each scenario of the link spec, an unknown subsystem of the client with a refused type, an output subsystem, two links, a refused type after `hub.stop()`. Then write it. Verify that no existing test of the link changes.
- [ ] 5.2 Write failing tests of `startConstruct`: each scenario of the server spec, only one role, only the product, a product with no `code.product`, the lines with and with no `product: `, the order (the watch starts after `onStart`), a failed `onStart`, a port in use, the close. Then write it. A test looks for open watches, open handles of the code folders, and attached IDs after each failed start. A rewind puts the replaced file of each target into its own model folder, and `/bytes/<hash>` of its bytes gives 404. The repair comes before the first read: a moved file of each target is back and in the part, with one line for each. Break: the repair after the read. With `readOnly: ['views']`: the scenario of the server spec, and a moved file of the views folder stays. Break: `readOnly` is not given to the storage, and not given to the repair.
- [ ] 5.3 Write failing tests with a real WebSocket (`openLink` on the address of the construct): `set-files` of each part, with the IDs `page-input` and `wish-3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73`; the attach of `code-files` and `product-code-files` gives `id-in-use`; a rewind through the link restores a file. After each refusal, the record length and the bytes of the folder are equal to before. Remove the check on purpose, and show that the test fails.
- [ ] 5.4 Update the two READMEs and `CLAUDE.md`, and add the two changesets (minor of `hub`; minor of `host-nodejs`). Run lint, the type check, the tests, and the build of both packages, and the type check and the tests of `construct-manager` and `command`.

## Task 6: A rewind runs no handler of the undone code (one exception: a load of a mix, D9)

Read: design.md D9, "Interfaces" (`update` and `construct-manager`: `codeDigest`); spec `wishem/update/update-subsystem` "The scripts port sends the current code after a rewind", "The scripts port follows the code of the state", "The scripts port sends no load of undone code", `wishem/workbench/workbench-scripts` (all of the delta)

Files: `update`: `src/scripts-port.ts`, `src/scripts-port.code.test.ts` (new), `README.md`; `construct-manager`: `src/script-host/attach.ts`, `src/script-host/host-rewind-code.test.ts` (new), `src/script-host/attach-test-support.ts`, `README.md`; `.changeset/1013-05-update-code-digest.md`

Interfaces: consumes `codeDigests` (tests), `createCode` (tests); produces `AttachScriptsOptions.codeDigest`, `AttachScriptHostOptions.codeDigest`

More of D9. A position with a failed reload: `part.digest` is the one of the last good code. The value changed, so the port keeps the good version, and the load of the bad file gives `update/reload-failed`. A load of a mix, which rule 4 does not find: code that the rewind removes, and a hand edit of a different file that the state did not have yet (less than about 50 ms old), or a folder with a file that is not state.

- [ ] 6.1 Write failing tests with a real hub, a code part, a library of sets with digests, and a `codeDigest` that reads the part: each scenario of "The scripts port follows the code of the state"; a rewind to a position between `set-files` and `update/reload`, and between `update/reload` and `set-files`; a rewind with a failed last load, with equal digests and with digests that differ; a rewind with `accepted` and `loaded` that differ (a refused load, the six cases of #900 in `scripts-port.accepted-load.test.ts` and `scripts-port.refused-load.test.ts` as the base), where `restore` sends `accepted` first; the good code, a load that fails, a rewind to before both, and a rewind to the bad position, with a `reload` handler that writes in each version (no `update/reload` of a different version, no write); `reloaded` after the applied rewind (the hold point) with the last code before it, with an earlier code of two edits, with the code of the state, and with a code that the state never had; the undone code that comes back; a second rewind that does not change the digest after such a load; two sets with one digest; a rewind to 0 (the order of `update/start`); a `codeDigest` of `undefined`; an input that changes no code (one call of the digest for each event is permitted, no `update/reload`). Then change `restore` (`bring(bring(shown, accepted), loaded)`), `reloaded`, and `check`. Verify that the tests of #900 stay green: `scripts-port.{accepted-load,fault-rewind,refused-load,rewinds,settle,start-flight}.test.ts`, with the older `scripts-port*.test.ts` files.
- [ ] 6.2 Write failing tests in `host-rewind-code.test.ts` with a real script process, a real hub with the part `code` of its scripts folder, and the test writing the files of the part at an `applied` event (no storage): the new scenarios of `workbench-scripts` with a rewind (for the load in progress, the hold point is a fake host in `host-rewind-code.test.ts` that gives the scan after the `applied` event of the rewind; `scanned` gets `ok`), the bad position with a `reload` handler that writes, and a rewind with a killed script process (no `update/reload`, the kept answers). The handler of `reload` writes a title that differs from each other title. Remove rule 1 and then rule 4 of D9, and show that a `reload` test fails each time. Run them with Node.js 24 and 26.
- [ ] 6.3 Update the two READMEs, and add the changeset (minor of `update` and of `construct-manager`, one change). Run lint, the type check, the tests, and the build of both packages.

## Task 7: A replay in a different process

Read: design.md D10, "Interfaces" (`createVersionLibrary`, `recordedLibrary`); spec `wishem/workbench/code-state` "A different process can replay a record with code", `wishem/update/update-subsystem` "A library can hold chosen versions"

Files: `update`: `src/library.ts`, `src/library.test.ts`, `src/index.ts`; `construct-manager`: `src/recorded-library.ts`, `src/recorded-library.test.ts`, `src/recorded-library.child.test.ts`, `src/fixtures/replay-record.mjs` (new), `eslint.config.d/10-ignores.js` (add `src/fixtures`), `src/node.ts`, `README.md`; `.changeset/1013-06-recorded-library.md`

Interfaces: consumes `codeDigests`, `loadScriptSet`, `CodePart`, `setFilesType`; produces `createVersionLibrary`, `codeVersions`, `recordedLibrary`

The rules of the steps:

1. `codeVersions(record, part)` walks a record of the workbench: the part of `record.start.state`, each `set-files` of the part, and each `hub/rewind` (the code of its target). It keeps one part for each sequence number, and gives each different part one time.
2. The wanted versions are `version` and `digest` of the part `update` of `record.start.state`, and each payload of `update/reload`.
3. For each wanted digest, the first code whose `codeDigests(...).digest` is equal. Its `scripts/` files go to a new temporary folder, `loadScriptSet` loads it, the digest of the set is compared again, and the folder is removed. A load that fails (an import of `./lib/x.ts` of a sub-folder, which no part holds, or of a package) gives no set for that version, and the function does not reject.
4. `createVersionLibrary` (`update`) makes the library. A version that was not found has no set, so the replay gives the error of today. Version 1 gets an empty set with the digest `""` when it is not found, because the first part of the update subsystem reads it; its digest differs, so it can never run in place of the version 1 of a record.

The comment of the function says: never call it in the workbench process. A version that only one of the two watches saw, or a file that is not state, gives the error of today.

- [ ] 7.1 Write failing tests of `createVersionLibrary` (the gap, `latest`, `add`, no version 1, an empty map). Then write it.
- [ ] 7.2 Write failing tests of `codeVersions`: a start that is a later checkpoint, several `set-files` (a text, `null`), a rewind back, a rewind forward over a rewind, an input of the other part, equal parts one time. Compare the part of each position with a real hub of the same record. Then write it.
- [ ] 7.3 Write failing tests of `recordedLibrary` with real processes: the test makes the record in a child process that loads a real folder, and a second child (`replay-record.mjs`, built packages, no scripts folder) gets the JSON, replays it, and prints the parts. Each scenario of the spec; a helper file that changes between two versions; a script that is removed; a trimmed record whose first version is 3; a record with no script; a version whose script imports `./lib/x.ts`, and one that imports a package that does not exist (no set for that version, the function does not reject, the replay gives the error of a version that is not loaded, the other versions run); a digest that no code has for the version 1 and for the version 2 (the two texts of the error). No temporary folder is left, also after a load that fails. Run them with Node.js 24 and 26.
- [ ] 7.4 Document the function in the README (also that it runs the code), and add the changeset (minor of `update` and of `construct-manager`, one change). Run lint, the type check, the tests, and the build of both packages.

## Task 8: The workbench keeps its code

Read: design.md D6 (No removal, The repair), D8, D9 (last paragraph), "Examples", "Failure Modes", "Security", "The test guide"; "The lines of the code storage" of this file; design-record.md "Bugs of the same files" only for a question about a bug; spec `wishem/workbench/code-state` (all), `wishem/distribution/project` (all of the delta), `wishem/host-nodejs/code-storage` "Wishem does not read or remove a replaced file", "A folder can be only read"

Files: `workbench-app`: `scripts/start.ts` (`WorkbenchOptions` and `checker?: CodeCheckerOptions` of #1057 stay), `scripts/e2e-server.ts`, `.gitignore`, `src/test/code-guide.ts` (new), `src/start.code.test.ts`, `src/start.code.guide.test.ts`, `src/start.code-faults.guide.test.ts`, `src/start.code-child.guide.test.ts` (new), the tests with changed sequence numbers, `tests/workbench-scripts.guide.spec.ts`, `README.md`; `command`: one test of the parts; `workbench-archive`: `src/archive/copy-rules.ts`, `src/archive/copy-rules.test.ts`, `src/launcher/new-project.ts`, `src/launcher/new-project.test.ts`, `src/launcher/workbench.ts`, `src/launcher/workbench.test.ts`, `tests/project.guide.test.ts`, `README.md`; `.changeset/1013-07-workbench-code-state.md`, `.changeset/1013-08-installed-workbench.md`

Interfaces: consumes `ConstructOptions.code`, `onCodeSync`, `holdCodeWrite`, `codeDigest`, `codeDigests`; produces `WorkbenchOptions.onCodeSync`, `WorkbenchOptions.holdCodeWrite`, `WorkbenchOptions.writeViews`, `ProjectWorkbenchOptions.writeViews: false`

The automated form of the guide: steps 1 to 6 with no browser in `start.code.guide.test.ts`, steps 7, 8, and 10 in `start.code-faults.guide.test.ts`, step 9 in `start.code-child.guide.test.ts`, step 12 in `tests/project.guide.test.ts` of `workbench-archive`. The page of steps 3, 5, and 7 is in `code.guide.spec.ts` (Task 9). Step 11 is by hand.

- [ ] 8.1 Write failing tests in `start.code.test.ts`: the parts of "The workbench construct holds the code" (also `--no-scripts`, only product scripts, only product views), the IDs of the sources, the lines, the repair of both targets before `checkScripts` and `startScriptHost` (with a moved `AppBar.ts` and a moved `Count.ts` the workbench starts; break: the call only in `startConstruct`), one hash for many inputs that change no code, and the test of `command` that `wishem start` has no code part. With `writeViews: false` and a copy of `src/views` as `views`: a moved file of the folder stays at the start, a hand edit of `AppBar.tsx` is in `code`, and after a rewind to before it and the end of the job that takes it back (`onCodeSync`), the folder has each name, bytes, inode number, and modification time of after the edit, with one line. With the default, the same rewind writes the file. Breaks: `writeViews` has no effect; `readOnly` for each role (a script is not written). Then change `start.ts`. Verify.
- [ ] 8.2 Give each server of `e2e-server.ts` its own copy of `src/views/` with no test file (`.e2e-*-wb-views/`, a name for each mode, also the mode `--import` of #900), and add the folders and `.e2e-code-guide/` (the folder `T` of the guide) to `.gitignore` of the package. With a copy, no page shows a rewind of a workbench view (`src/views.ts` has a fixed glob of `./views`), so the automated page test has the product views only, and step 11 of the guide is a step by hand. Find each test with an exact sequence number or a rewind to a sequence number (`grep -rnE "seq\)?\.?toBe\(|rewind\(" nodejs/wishem/workbench-app`), give the list in the report, and change only what a `set-files` moves. `workbench-scripts.guide.spec.ts`: steps 5 to 7 get their `set-files` inputs, and step 9 rewinds while `AppBar.ts` has a text that differs from the first one, so the file is restored and the reload comes from the watch (no exact number after a hand edit: use the numbers that the results give).
- [ ] 8.3 Write `start.code.guide.test.ts` (guide steps 1 to 6 with `startWorkbench`, `play` in a child process, real files, and a client of `/link` at the address of the page): the parts, the refusals at both addresses and at `/constructs/play/link`, the edits, the burst, the fault, the rewind to `P`, to `Q`, and to `P`. The waits are `onCodeSync`, `applied` events of the two hubs, and lines. The burst checks only the end text, and not the count of its inputs. After each rewind, compare the bytes of each file. Each text that a rewind took from the disk is in the file that its line names, and the line of the replaced hand edits of each target has the paths, the folder, and the `seq` that gives them again. At `Q`, a rename adds the number of the last good code, `reloadError` is set at the end, and a `reload` handler that the last good code has did not run again. The count of `play` does not go back.
- [ ] 8.4 Write `start.code-faults.guide.test.ts` (steps 7, 8, 10): the definition and the code, with the end state in the two hubs and on the disk; the links; a hand edit at `holdCodeWrite` during a rewind of two files; a product construct whose start failed with the edited code, and a rewind to a position where it ran, with `holdCodeWrite`: it starts before the write, it is `failed` after the write also, and a `constructs/start` (a person presses Run) runs the restored code; a regular file that takes the place of the link, and a rewind to before (the file stays, one line); the rewind and the close at once. And `start.code-child.guide.test.ts` (step 9): the `start` script as a child process in its own process group, a killed script process, the restart after the move of `AppBar.ts` to `.AppBar.ts.1a2b3c4d.wishem-old` (the line before the line of the script process). No process is left, on a pass or on a failure. `git check-ignore` in a `mkdtemp` folder with `git init` and the `.gitignore` text of `writeLayout` ignores `product/model/.wishem/replaced/t/scripts/Count.ts`.
- [ ] 8.5 Break one at a time, and show the failing test: no `codeDigest`; no `foreign`; no replaced file; no repair; no refusal at the link; the storage with no compare; `views` not in `code`; no `writeViews: false` in the launcher (`workbench.test.ts`). Restore each. Run the three guide tests with Node.js 24 and 26, each file in less than 150 seconds.
- [ ] 8.6 Write failing tests that `model/.wishem/replaced/t/scripts/A.ts` and `scripts/.A.ts.1a2b3c4d.wishem-old` are not in the copy of `copyPackage` and not in the project of `writeLayout`, and exclude these names in the two copies. The same for `scripts/.A.ts.1a2b3c4d.tmp` and for a file of the storage in `src/views` (`copyPackage`). Each has a break: no filter in that copy. Write a failing test that `workbenchOptions` gives `writeViews: false`. Find each exact list of parts in `tests/` with `grep`, and add `code` and `product-code`. Change `tests/project.guide.test.ts`: a new subtest of guide step 12 after step 10 with its own start: the test lists each entry of the installed `workbench-app` (name, bytes, inode number, modification time), edits `src/views/AppBar.tsx` in place, waits for the `applied` event with the edit in the part `code`, lists again, rewinds to the position before, waits for the `applied` event that gives the edit again and for the line of the folder, lists a third time (equal to the second list), starts again and reads the part, and restores the file in `finally`. The restored text of the rewind differs from the edit. Each wait has its own limit, at least 3 times the time in CI, and the sum is below the limit of the subtest; `t.after` kills each process. Break: the launcher with no `writeViews: false` (the file gets the first text). Run `node --test tests/project.guide.test.ts` in a slot; when it needs more than 150 seconds, stop and report it. Update the two READMEs, and add the changesets (minor of `workbench-app`; patch of `@thrashplay/wishem`). Run lint, the type check, the build, and the tests of `workbench-app` by file, the tests of `workbench-archive`, and the tests of `command` that start a workbench.

## Task 9: The page follows a rewind, and the documents

Read: design.md D1, D6, D8 ("A folder that is only read", "The line of the rewind"), "Container diagram", "The test guide", "Risks", "Package Impact"; "The lines of the code storage" of this file; spec `wishem/workbench/code-state` "A rewind loads the restored code in the product constructs and the page", `wishem/host-nodejs/code-storage` "The limits of a write are known", "A folder with no hard links", "A start repairs a write that a crash cut", "A folder can be only read", `wishem/host-nodejs/model-folder` (all of the delta), `wishem/architecture/diagrams` (all of the delta)

Files: `workbench-app`: `tests/code.guide.spec.ts` (new), `playwright.config.ts`, `README.md`, `tests/reload-support.ts` (only when a helper is missing); docs: `architecture/{README.md,render.mjs,containers-*.svg,components-workbench-process-*.svg,entities-model-folder-*.svg}`, `concepts.md`, `glossary.md`, `designer-guide.md`; `openspec/changes/1013-code-in-state/specs/wishem/architecture/diagrams/spec.md` (copied again from `main`; main has the requirement "The diagrams show the code check process" and the arrow of `renderer-react` in the package view: keep them); `.changeset/`

Interfaces: uses Task 8

- [ ] 9.1 Add the project `code` to `playwright.config.ts` (`testMatch: 'code.guide.spec.ts'`, `RUN_URL`, the `connectOptions` of `reload`), and its row and the number of the projects to the README (#900 changes the same list: keep both entries). Write `code.guide.spec.ts` on the server `--run` (port 4186, no new server), for the product views only: run `play`, a `MARK`, edits of `Count.ts` and of the text of `Count.tsx`, a new view with its sidecar for a component type with no view, the page shows each one; a rewind through the link to the `MARK`: the page shows the first view and not the new one with no reload by the test, the count does not go back and advances by 1; a rewind forward: the edited view and code. Each text differs from the one before. The test restores the files in `finally`. Break the write of `views/` on purpose, and show that it fails. Run it with `WISHEM_E2E_SERVERS=run` and `--project=code`, and check that Playwright lists its tests (zero tests is a failure). Then run `reload.guide.spec.ts`, `reload-faults.guide.spec.ts`, `workbench.spec.ts`, `workbench-scripts.guide.spec.ts`, and `scripts.guide.spec.ts`.
- [ ] 9.2 Copy "The container diagram of the runtime units" and "The diagrams show the tool server" again from `openspec/specs/wishem/architecture/diagrams/spec.md`, and apply the changes of the delta. Change `render.mjs`: the store "Views folders", the new relationships (also from the component "Code storages" to the model folder and to the product model folder, "Moves replaced files [file system]"), the component "Code storages", the entity `ReplacedFile` of the entity diagram of the model folder, the descriptions, and the number of containers. Run `node nodejs/wishem/docs/architecture/render.mjs`, then `--check`, and look at the changed images in each theme (the `diagrams` skill). No line crosses a label that `main` does not cross.
- [ ] 9.3 Update `architecture/README.md` (the paragraphs of the workbench process and of the start script, a new row "Views folders", the rows of the workbench process, of the two scripts folders, and of the two model folders (also `.wishem/replaced/`, which the workbench process fills, and no program reads or removes), the text of the entity diagram (`ReplacedFile`), the text that a rewind never writes the views of an installed workbench, the component diagram of the workbench process ("Code storages", `host-nodejs`, `attachCodeStorage`; the store of the tool server "Views, scripts, and guide" is also the store of the code storages), and the list of specifications), `concepts.md` (the record and an undo; the paragraph of the part `update`: a replay in a different process with the code of the record), `glossary.md` (code part, code storage, hand edit, code file, replaced file), and `designer-guide.md` ("Undo": a rewind takes the code files back, also a later hand edit, and also of a file that no wish changed; the files before it are in `.wishem/replaced/<time>/` of the model folder, with their names; the line of the rewind, and how to go back: a rewind to its number in the same run, or a copy of a file from the folder; Wishem never removes these folders, and a person can; the moment with no file: save again after an error; a program that keeps a file open; with a model folder on a different file system, a text that a program writes through a handle after the copy is lost; a folder with no hard links (the line comes before the first write); a start that puts a file back after a crash (after a crash, start the workbench one time before `wishem build`); in an installed workbench, an edit of a workbench view is in the state, and an undo does not restore it (Wishem writes nothing in the install); an undo restores no file of a sub-folder, and removes no file that was not state; which files are code; the lines; press Run after a start that failed). Correct each text of `concepts.md`, `command/README.md`, `host-nodejs/README.md`, and `architecture/README.md` that says that `.wishem/` of a model folder holds only the hidden store, or that each file of `.wishem/` is a cache: `.wishem/replaced/` is no cache. A person who removes `.wishem/` removes these texts. `grep -rniE "rewind|undo" nodejs/wishem --include=*.md` without `CHANGELOG.md` finds no text that says that the files stay.
- [ ] 9.4 Replace `.changeset/1013-plan.md`: each change has its file from Tasks 1 to 8 (eight files), and one file with a patch of each dependent with no entry (`grep -l` in the `package.json` files for the changed packages). Run lint, the type check, the tests, and the build of `workbench-app` (by file) and `docs-check`. Run each step of the test guide (also steps 11 and 12) one time with real processes, and give the results in the report.

## Workflow follow-up

- No break-test runs in this change: the milestone does it (`docs/flow/break-tests.md`).
- The final review runs `build typecheck test` with the turbo filters `...@thrashplay/wishem-core`, and `test:ui` of `workbench-app`.
- Before the archive, compare each requirement that a delta spec modifies with `openspec/specs/wishem/` of `main` again (#900, #1014, and #1037 can be merged).
- #1014: the second one of the two changes to merge adapts. When #1014 is merged first, MODIFY its requirement "The diagrams show the code check process" in the delta of this change (the sentence, and the label to the workbench scripts folder in its first scenario: "Reads, watches, and writes [file system]"), copy "The diagrams show the tool server" again and set the same label to the product scripts folder, and run `render.mjs`. When this change is merged first, #1014 does these steps.
- Archive the change after the final review, with the sync of its specs.
- After the merge, comment on #914 (the rule of D3), on #878, #969, and #1015 (the parts, `setFiles`, `attachCodeStorage`; on #1015 also that a `set-files` of a view of an installed workbench goes back to the text of the disk, so a tool must refuse the write), on #870 (question 1), on #902 (it does not touch `.wishem/replaced/`), and on #1065 (`src/replace-file.ts`).

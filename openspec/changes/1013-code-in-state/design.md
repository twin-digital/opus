# Design

## Context

See `proposal.md` for the reason. `design-record.md` has the probes and the alternatives. These names are on `main` (4ac06c1a):

- `core`: `createByteIndex` (the pattern of a small model subsystem), `ModelError`. `hub`: `ModelSubsystem`, `InputRefusedError`, `isId`, `serveLink(hub, channel)` (`handleSubmit`), `hubInputs.rewind`. The hub gives a rewind no input: it applies the recorded inputs again, and it sends one `applied` event of `hub/rewind`.
- `host-nodejs`: `startConstruct` (`src/start-construct.ts`: the list of subsystems, `storages`, `closeStorages`, `onStart`), `attachModelFolderStorage` (its `SETTLE_MS`, the lines with `nameProduct`), `serveHub`, `attachLinkServer`.
- `scripts`: `readScriptDigests` (`src/digests.ts`), `watchScripts`, `readScriptSources`, `loadScriptSet`, `src/suffixes.ts`. Each other file of the folder is a helper file (#914).
- `update`: `attachScripts` (`restore` after a rewind, `lastLoad`, `reloaded`), `createScriptLibrary`, `changedScripts` (`scripts`). An `update/reload` to a set with equal digests runs no handler.
- `construct-manager`: `attachScriptHost`, `startScriptHost` (the script process has its own library and watch), `watchProductScripts`, `launchers.ts`. The workbench never starts the script process again (#845).
- `workbench-app`: `startWorkbench` (`scripts/start.ts`), `keepViewTypesCurrent` (writes the prop map of a sidecar with no `props`), `productViewsPlugin`, `scripts/e2e-server.ts`.

Today four folders hold code: the scripts and the views of the workbench, and the scripts and the React views of the product. This change adds no reload message: the storage writes the files, and the watches reload (#844, #845, Vite).

## Goals / Non-Goals

Goals:

- One undo path for the model and the code (question 1 of #870). #1015 can use both with no change.
- A rewind restores each file, also over a hand edit (D1). Each file that the storage overwrites or removes stays on the disk, with its name (D6).
- A write loses no version that a save put on the disk, also in the middle of the write (D6). Risks has the limits.

Non-goals:

- A check of code, a tool that writes code, and an input of a person in the page that changes code.
- The generated files. They are derived: the generators write them after a change, as for a hand edit.
- The state of a product construct. A rewind of the workbench changes its code by the normal reload and keeps its live state (#844, D1).

## Decisions

### D1. The code is state, and a rewind restores the files (question 1 of #870)

Yes. The text of each script, view, sidecar, and text helper file is a part of the workbench construct. The files follow it. The record holds each version of the code, because the payload of `set-files` is the text. A rewind restores the part, and the storage writes the files. A hand edit is a step of the same history, as a hand edit of `state.json` is.

R12 (Agreed) permits hand edits, and the system warns before a reapply destroys one. A rewind is not a reapply, but it can take a hand edit from the disk. So the replaced file stays in `.wishem/replaced/` (D6), and one line names the hand edits, the folder, and the `seq` to go back to (D8). The record holds the undone positions, so a rewind to that `seq` is the redo. No undo reads a replaced file, so it is not a second history. A rewind that keeps hand edits does not give the state at its position, and the file can still hold code of the undone wish. A question before an undo of a wish belongs to the undo control (#877).

### D2. The code part

`createCode({ id, files })` in `core/src/code.ts`. The part is a frozen flat map `scripts/<file>` or `views/<file>` to the text. The spec `wishem/core/code` gives the rule of the names and the limits.

- Check the path with a regular expression on the whole path. `Object.hasOwn` reads an entry. The first files get the same checks, and a problem is a `ModelError`.
- The UTF-8 length of a text comes from a loop over its code units (no `TextEncoder`, `core` has no Node.js types). The total of a part is kept in a `WeakMap` by the part object, so an input costs only its own files.
- No change gives the same part object, so the link sends nothing and the storage has no job.
- `isCodeFileName(role, name)` is the one rule of the repository. `scripts`, `host-nodejs`, and the part use it. Only `.script.gen.ts` and `.view.gen.ts` are generated: a helper with a different `.gen.ts` name is code, as on `main`.

The IDs are `code` (target `workbench`, store `store`) and `product-code` (target `product`). The parts come after the stores in the list of the hub.

### D3. The digests use the rule of the part

`readScriptDigests` reads only regular files with a code file name for `scripts`, `readScriptSources` skips a sidecar with a different name, and `watchScripts` ignores an event of a different name. So a digest of the texts of the part can equal a digest of the folder, and an editor file or a file of the storage (`.Color.ts.1a2b3c4d.tmp`, `.Color.ts.1a2b3c4d.wishem-old`) gives no reload. This decides #914. A file that is not code and that a script reads in a different way is no longer a helper file.

`digestScriptFiles(files)` is the pure part of `readScriptDigests`. `codeDigests(part)` calls it for the `scripts/` entries.

### D4. Reading the folders

`readCodeFolders(folders)` in `host-nodejs/src/code-folders.ts` reads each role with `readdir({ withFileTypes: true })`, only names that pass the rule, in the order of the names. An entry gives a text or a reason:

| On the disk                                            | Result                                                |
| ------------------------------------------------------ | ----------------------------------------------------- |
| regular file, strict UTF-8, no U+0000, at most 256 KiB | the text (a byte order mark and `\r\n` stay)          |
| symbolic link, folder, FIFO, socket, device            | `it is not a regular file`                            |
| more than 256 KiB (`stat` before the read)             | `it has more than 262144 bytes`                       |
| not UTF-8, or U+0000                                   | `it is not UTF-8 text`                                |
| `EACCES` and each other error of the file              | the message of the error                              |
| `ENOENT` between `readdir` and the read                | the file does not exist                               |
| above the total or the number of files, at each read   | `the code has more than 4194304 bytes` (`1000 files`) |
| the folder cannot be listed, or is a different one     | the role is `unreadable`: no edit and no write of it  |

Open each file with `O_RDONLY | O_NOFOLLOW | O_NONBLOCK` (the last two are 0 on Windows, after an `lstat`) and `fstat` the handle. So a link that replaces the file between the two calls is not followed, and the open of a FIFO does not block the process.

**The limits.** Each read counts the files in this order: the paths of the last sync whose size is the size of their synced text, the other paths of the last sync, the other paths; each group in the order of the names. A read takes at most 4 MiB. An extra file is held, so it is not an edit, and a file that grows does not hold a different file.

**The folder.** It can be a link: the storage resolves it one time, at the start, with `realpath`. The storage opens the folder (no handle on Windows) and keeps the handle until `close()`. The identity of the folder is `dev:ino` of that handle. While the handle is open, no other folder gets its inode number (probe 3). When a `statSync` of the path gives a different identity, no folder, or `ENOENT`, the role is **unreadable for the rest of the run**, and its watch ends. Each other failure to list the folder makes the role unreadable for that job only. A folder that does not exist at the start, or that cannot be opened, gets its identity at the first job that can open it.

### D5. The code storage

`attachCodeStorage` in `host-nodejs/src/code-storage.ts` keeps one part and its folders. It attaches an input subsystem and an output subsystem to the hub: `code-files` and `code-files-writer`, or `product-code-files` and `product-code-files-writer`.

State: `synced` (path to text, the last content on which the disk and the part agreed), `refused` (path to the text that the hub refused), `warned` (path to the reason that was printed), `foreign` (the paths whose file was on the disk while it was not state), `aside` (the moved files that are not back, D6), `kept` (the replaced files before their second read, D6), `handTexts` and `rewound` (D8).

One job runs at a time. A request during a job starts one more job. Two causes:

- **`change`**: an `applied` event after which the part object differs. The job starts at once.
- **`quiet`**: 50 ms with no event of `fs.watch` for a code file name (a `null` name counts). `watch()` starts the watch of each folder and requests one `quiet` job, for a change during the start.

A job:

1. Check the identity of each folder, put back each file of `aside` (its path is held until then), and read the disk (D4). For each path of `synced`, the disk, and the part, find the disk text `D`, the synced text `S`, and the part text `P` (absent is a value). A path with a reason is **held**: print the reason one time (again when it changes), and skip it. A held path with no `P` goes into `foreign`. A role that was unreadable at the start for a reason that is not `ENOENT` is foreign as a whole.
2. `D = S`: no edit. `D ≠ S` and `D = P`: `S := D`, no edit. A `D` that is equal to `refused` is no edit, and the path is held as in step 1. Each other path is an **edit**.
3. With an edit in a job that is not `quiet`: end the job with no write, and (re)start the quiet timer.
4. With edits in a `quiet` job: send one `set-files` with them. `ok`: `S := D` for each one, and print `… was edited by hand at the same time, so the edit stays` for each one with `P ≠ S` before. `invalid` for more than one path: send the removals as one input, and then each other path alone, in order. `invalid` for one path: put it in `refused`, and print each problem (one time, as in step 1). `not-running`: end the job.
5. The **writes** are the paths with `P ≠ S` that are not held (a held path with `P ≠ S` gets the line "is not written" one time). A removal of a path of `foreign` is held for the run, with the line "is not removed" (one time, again after `P` was present). Order: writes of files that are not sidecars; writes of sidecars; removals of sidecars; the other removals. A removal of a path that differs only in case from a write comes directly before that write (a file system with no case). With no write, end.
6. Prepare each change (D6). A failure: one line, discard each prepared change, end the job with no write. Wait one time for `holdWrite` (tests). Then, in one synchronous block with no `await`:
   - Pass 1: for each path, check that the part still has `P` and compare the identity of the folder (`statSync`). For each path with `S`, also read the file again as in D4. A difference: discard each change, write nothing, and start at step 1 as a job that is not `quiet`.
   - Pass 2: for each path in order, the identity again, and the commit of D6. `done`: `S := P`. `edit`: discard the other changes, and start at step 1 as above. `failed`: one line, discard the other changes, end the job. A new file whose commit gives `edit` and whose path has no file at step 1 after it, two times in one job, is `failed` (a name that differs only in case).
   - Then move each moved file into the replaced folder (D6). Print the lines after the block.

7. After the last write, start at step 1 one more time as a job that is not `quiet`, so a change during the writes is found. A commit also restarts the quiet timer, for the second read of `kept` (D6).

`refused` of a path is cleared when its `D` changes, and all of it when the part object changes.

`close()` stops the watches and the timer, waits for the running job, and runs one last job. The hub stops at that time, so the last job sends nothing: it skips each path with an edit, writes the other paths, and prints the line of the stop for each path with `P ≠ S` at its end. With `P = S` (a link, a refused file, a plain hand edit) there is no line. It does the second read of `kept`. Then the handles of the folders and the ports close.

### D6. A write moves the old file aside

`prepareChange` in `src/replace-file.ts` prepares one write or removal, and its `commit` is synchronous. The path has no file for about 0.06 ms of a write (maximum 5 ms in a probe). The model folder storage does not change (#1065).

**Prepare.** Write the temporary file `.<name>.<8 hex>.tmp` with the mode of the file that exists. With `S`, make the replaced folder of the job, `.wishem/replaced/<time>-<4 hex>/<role>` in the model folder of the target (`code`: the workbench; `product-code`: the product). `<time>` is the UTC time as `2026-12-01T10-15-30-123Z`. A failure is a failed write. A folder that stays empty is removed, and no write makes a code folder.

**Commit with `S`.** A removal has no step 3 and 4.

1. `renameSync` the file to `.<name>.<8 hex>.wishem-old`. `ENOENT` is `edit` (the person removed it). Each other error is `failed`, and nothing changed.
2. Read the moved file as in D4. When it is not `S`, put it back, and give `edit`.
3. `linkSync` the temporary file to the path. `EEXIST` is `edit`: a later save is there and stays. Each other error: put the moved file back, `failed`.
4. Unlink the temporary file.

**Commit of a new file.** Steps 3 and 4 only. `EEXIST` is the compare. When the write of a pair that differs only in case is `failed`, put the removed file back, and its `S` stays.

**Put back.** `linkSync` the moved file to the path, and unlink the moved name. `EEXIST`: a later save is there, so the moved file goes into the replaced folder, with a line. For an entry that is not a regular file (a link, a FIFO, a folder), or a different error of `linkSync`: `renameSync`, when `lstat` of the path gives `ENOENT`. When each way fails, the file stays aside with one line, and its path goes into `aside`. So its missing file is no removal by the person.

**The replaced file.** `renameSync` of the moved file to `<replaced folder>/<name>`, the same inode, so a write through an open handle goes there. Each text is kept, also one that a wish made. `EXDEV` (a different file system): the moved file stays in the code folder until the second read, and is then copied (`COPYFILE_EXCL`) and unlinked. A different failure: it stays there, and the line names it. The second read: the first `quiet` job after the commit, and `close()`, read each kept file one time. A text that is not `S` gives one line, and is not taken as an edit.

**No removal.** Wishem removes no replaced file: it can be the text of a person. The person removes the folders by hand; a missing one is no error. #902 removes files of `.wishem/blobs/` only. No watch and no program reads `.wishem/replaced/`. Git ignores `.wishem/` in a project of `wishem new`. Task 4 adds `nodejs/wishem/.gitignore` for this repository.

**No hard links.** When a folder gets its identity, `hasHardLinks(folder)` makes an empty file `.wishem.<8 hex>.tmp`, links it, and unlinks both. A file that cannot be made: not known, so `link`. A link that fails: one line, and for this folder step 3 and "Put back" use `renameSync` after an `lstat` with `ENOENT`. This can lose a save between the two calls, and never `S`.

**The repair.** `repairCodeFolders` handles each `.<code file name>.<8 hex>.wishem-old` of a code folder, the newest `ctime` first. The same file as its path (`dev:ino`): unlink it. Else put it back, as above, with a line. Then it unlinks each `.<code file name>.<8 hex>.tmp` that is the same file as its path. A failure is one line. `start.ts` calls it before `checkScripts` and `startScriptHost`, because a script with no code file stops the start. `startConstruct` calls it before `readCodeFolders`. A second call finds nothing.

### D7. The link refuses the inputs that change code

`serveLink(hub, channel, { refusedInputs })`, passed by `attachLinkServer` and `serveHub`. `startConstruct` names `<id>/set-files` of each code part. The check is in `handleSubmit`, before the port, and uses the type only: a link client can attach with any free ID, also one of the form `wish-<UUID>`. `startConstruct` attaches the storages before the link serves, so the IDs of the storages are in use.

### D8. `startConstruct` and the `start` script

`ConstructOptions.code`. `startConstruct` repairs the folders (D6) and reads them before it makes the hub, prints the lines of the files that are not state, adds the parts, gives each code storage the model folder of its target, and puts the code storages in `storages`, so `watch()` and `close()` follow the rules of the model storages. The lines of the product use `nameProduct`.

`start.ts` gives `store: { scripts?, views }` and `product: { scripts?, views? }` with absolute paths. `attachScriptHost` gets `codeDigest` (D9) only when `code` has a scripts folder. `WorkbenchOptions` gets `onCodeSync` and `holdCodeWrite` for tests. `command` and `product-build` do not change.

The lines, with absolute paths (`wishem: product: …` for the product):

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

**The line of the rewind.** `handTexts` holds, by path, the hash of each text that the storage sent and the hub took. At an `applied` event of `hub/rewind`, each path whose text before it is in `handTexts` and whose text changed goes into `rewound` with the `seq` of the rewind minus 1, when it has no entry. After a block, the storage prints one line for each `seq` of the paths that it wrote or removed, and drops their entries. An entry also goes when `D = S = P` at step 2, and when an edit of its path is sent.

### D9. A rewind runs no handler of the undone code

Today, after a rewind, the scripts port sends the last version of the process. With code in the state, that would run the handlers of `reload` of the undone code, and their writes would stay.

`attachScripts` gets `codeDigest?: () => string | undefined`, the digest of the scripts of the part now. The port keeps its value after each `applied` event.

1. **After a rewind.** When `codeDigest()` equals `part.digest`, or the rewind changed the value of `codeDigest()`, `{ version: part.version, digest: part.digest }` takes the place of `latestLoad()`. So `restore` sends nothing for an equal version, clears a `reloadError` of the position, and still sends `update/reload-failed` for a failed last load. Then the storage writes the files, the script process loads them as a new version, and the port sends `update/reload`. The digests of that version and of the part are equal, so no handler runs. At a position with a failed reload, `part.digest` is the one of the last good code. The value changed, so the port keeps the good version, and the load of the bad file gives `update/reload-failed`.
2. **When the value did not change** and the digests do not agree (a file of the folder is not state, the start read two versions, or a position between `set-files` and `update/reload`), the port sends the last version, as today. A last version that is undone (rule 4) is not sent: the version of the part takes its place.
3. **A file that does not go back** (a hand edit wins, D5). When the value of `codeDigest()` changes at an `applied` event, equals the digest of the last load, and differs from `part.digest`, the port sends `update/reload` with the last load.
4. **A load that was in progress at the rewind.** A rewind that changes the value of `codeDigest()` makes each earlier value of this run **undone**, except the new value. `reloaded` with an undone digest, while `codeDigest()` is not that digest, keeps `lastLoad`, sends nothing, and gives `ok`. Rule 3 sends it when the digest comes back.

Rule 4 compares the digest of a whole folder. So it does not find a load of a mix: code that the rewind removes, and a hand edit of a different file that the state did not have yet (less than about 50 ms old), or a folder with a file that is not state. The `reload` handlers of that load run one time, and then the restored code loads.

`start.ts` keeps the digest by the part object. The product constructs have no `codeDigest`. While the script process is down, the port sends nothing, and the storage still writes the files.

### D10. A replay in a different process

`recordedLibrary` in `construct-manager/src/recorded-library.ts` (entry `/node`):

1. `codeVersions(record, part)` walks a record of the workbench: the part of `record.start.state`, each `set-files` of the part, and each `hub/rewind` (the code of its target). It keeps one part for each sequence number, and gives each different part one time.
2. The wanted versions are `version` and `digest` of the part `update` of `record.start.state`, and each payload of `update/reload`.
3. For each wanted digest, the first code whose `codeDigests(...).digest` is equal. Its `scripts/` files go to a new temporary folder, `loadScriptSet` loads it, the digest of the set is compared again, and the folder is removed. A load that fails (an import of `./lib/x.ts` of a sub-folder, which no part holds, or of a package) gives no set for that version, and the function does not reject.
4. `createVersionLibrary` (`update`) makes the library. A version that was not found has no set, so the replay gives the error of today. Version 1 gets an empty set with the digest `""` when it is not found, because the first part of the update subsystem reads it; its digest differs, so it can never run in place of the version 1 of a record.

The function runs the code of the designer in its process. Its comment says: never call it in the workbench process. A version that only one of the two watches saw, or a file that is not state, gives the error of today.

## Interfaces

`core` (`src/code.ts`, root entry):

```ts
export type CodeRole = 'scripts' | 'views'
/** The text of each code file, by `scripts/<file>` or `views/<file>`. */
export type CodePart = Readonly<Record<string, string>>
export interface SetFilesPayload {
  /** `null`: the file is removed. */
  readonly files: Readonly<Record<string, string | null>>
}
export const CODE_LIMITS: { readonly fileBytes: 262144; readonly totalBytes: 4194304; readonly files: 1000 }
export const isCodeFileName: (role: CodeRole, name: string) => boolean
export const isCodePath: (path: string) => boolean
/** Throws a `ModelError` when a first file is not correct. */
export const createCode: (options: { id: string; files?: CodePart }) => ModelSubsystem<CodePart>
export interface CodeInputs {
  setFiles(files: SetFilesPayload['files']): Input
}
export const codeInputs: (id: string) => CodeInputs
/** For example `code/set-files`. */
export const setFilesType: (id: string) => string
```

`scripts` (`/node`):

```ts
/** The digests of files of one folder. A file name that is not a code file name has no effect. */
export const digestScriptFiles: (files: Readonly<Record<string, string | Uint8Array>>) => ScriptDigests
export const codeDigests: (part: CodePart) => ScriptDigests
```

`hub`:

```ts
export interface ServeLinkOptions {
  /** The input types that a client of the link cannot send. Default: none. */
  refusedInputs?: readonly string[]
}
export const serveLink: (hub: Hub, channel: Channel, options?: ServeLinkOptions) => void
```

`host-nodejs` (`ServeHubOptions.refusedInputs?` too; the internal functions are in `tasks.md`):

```ts
export const CODE_ID = 'code'
export const PRODUCT_CODE_ID = 'product-code'
export interface CodeFolders {
  /** Absolute paths. */
  readonly scripts?: string
  readonly views?: string
}
export interface CodeSync {
  readonly cause: 'change' | 'quiet'
  /** The paths that the job sent, wrote, removed, and did not write because of their file on the disk. */
  readonly taken: readonly string[]
  readonly written: readonly string[]
  readonly removed: readonly string[]
  readonly held: readonly string[]
}
export const repairCodeFolders: (options: {
  folders: CodeFolders
  modelFolder: string
  log: (line: string) => void
}) => Promise<void>
interface ConstructOptions {
  code?: { readonly store?: CodeFolders; readonly product?: CodeFolders }
  /** For tests: called when each job of a code storage ends. */
  onCodeSync?: (store: 'store' | 'product', sync: CodeSync) => void
  /** For tests: a job waits for it one time, after it prepared its writes and before the block of step 6. */
  holdCodeWrite?: (store: 'store' | 'product', paths: readonly string[]) => Promise<void>
}
```

`update` and `construct-manager`:

```ts
interface AttachScriptsOptions {
  /** The digest of the scripts of the code of the state. Default: none. */
  codeDigest?: () => string | undefined
}
export const createVersionLibrary: (sets: ReadonlyMap<number, ScriptSet>) => ScriptLibrary
interface AttachScriptHostOptions {
  codeDigest?: () => string | undefined
}
export const codeVersions: (record: HubRecord, part: string) => readonly CodePart[]
export interface RecordedLibraryOptions {
  /** The record to replay. */
  readonly record: HubRecord
  /** The record of the workbench that holds the code. Default: `record`. */
  readonly code?: HubRecord
  /** For example `product-code`. */
  readonly part: string
}
export const recordedLibrary: (options: RecordedLibraryOptions) => Promise<ScriptLibrary>
```

## Data Model

New: `CodePart`, `CodeFile`, and the replaced files. The other entities exist. No file format changes.

```mermaid
erDiagram
  JOINED_STATE ||--o| CODE_PART : "code, product-code"
  CODE_PART ||--o{ CODE_FILE : "by path"
  CODE_FILE ||--o| FILE : "agrees with"
  FILE ||--o{ REPLACED_FILE : "moved by a write"
  RECORD ||--o{ SET_FILES : holds
  SET_FILES ||--|{ CODE_CHANGE : "text or null"
  UPDATE_PART }o--o| CODE_PART : "digest of the scripts"
  CODE_FILE {
    string path PK
    string text
  }
```

```mermaid
stateDiagram-v2
  [*] --> Agree
  Agree --> Edited: the disk differs from the last sync
  Agree --> Changed: the part differs from the last sync
  Changed --> Agree: written
  Changed --> Edited: the compare, or the link of the new file, finds an edit
  Edited --> Agree: set-files accepted, or equal to the part
  Edited --> Refused: set-files refused
  Refused --> Edited: the file or the part changes
  Agree --> Held: not a regular text file
  Changed --> Held: not a regular text file
  Held --> Edited: a regular text file again
  Changed --> Foreign: a removal of a file that was on the disk and was not state
  Foreign --> Agree: the part has the file again
  Foreign --> Edited: the disk differs from the last sync
```

## Sequence

```mermaid
sequenceDiagram
  actor Person
  participant File
  participant Storage as Code storage
  participant Hub as Workbench hub
  participant Load as Script process, product construct, Vite
  Person->>File: saves Count.ts
  File-->>Load: watch event (50 ms): reload, as today
  File-->>Storage: watch event, 50 ms quiet
  Storage->>File: read
  Storage->>Hub: product-code/set-files (source product-code-files)
  Person->>Hub: hub/rewind (through the link)
  Hub-->>Storage: applied, the part has the first text
  Storage->>File: read, compare with the last sync
  alt equal
    Storage->>File: in one block: move aside, compare, link the new file
    alt a save in between
      Note over File: the save stays at the path, the next job takes it
    end
    Storage->>Storage: the moved file to .wishem/replaced, the lines
    File-->>Load: watch event: load, reload
  else a newer hand edit
    Storage->>Storage: 50 ms quiet
    Storage->>Hub: set-files with the edit, no write
  end
  Note over Hub: a link client that sends set-files gets not-permitted
```

## Container diagram

New: the store "Views folders". Changed: the relationships of the workbench process to the two scripts folders (today: reads the product scripts folder only). Nothing moves or goes. The whole level:

```mermaid
flowchart TB
  designer([Designer])
  enduser([End user])
  subgraph wishem [Wishem]
    page[Page]
    wbp[Workbench process]
    pcp[Product construct process]
    reaper[Reaper]
    check[Check process]
    wsp[Workbench script process]
    cmd[Wishem command process]
    model[(Model folder)]
    pmodel[(Product model folder)]
    blobs[(Hidden byte stores)]
    pscripts[(Product scripts folder)]
    wscripts[(Workbench scripts folder)]
    views[(Views folders: new)]
    reactpage[React page]
    reactserver[React page server]
    pixipage[PixiJS page]
    pixi[PixiJS process]
    sample[Sample construct process]
    grunner[Godot runner]
    gapp[Godot application]
    gexport[Godot export]
    build[(Product build)]
    ppage[Product page]
    cproc[Construct process]
    breaper[Reaper of a build]
    pproc[Product process]
    bgodot[Godot app of a build]
    writer[Archive writer]
    archive[(Workbench archive)]
  end
  designer -->|Starts| wbp & cmd & reactserver & pixi & sample & grunner
  designer -->|Looks at| page & reactpage & pixipage
  designer -->|Edits files| model & pmodel & pscripts & wscripts & views
  designer -->|Installs| archive
  page -->|Page code, bytes, links| wbp
  wbp -->|Reads, watches, and writes| model & pmodel
  wbp -->|"Reads, watches, and writes: new"| pscripts & wscripts & views
  wbp -->|Reads and writes| blobs
  wbp -->|Starts, reaches the hub, passes the links| pcp
  wbp -->|Starts| reaper & check
  wbp -->|Starts, calls the handlers| wsp
  wsp -->|Reads and watches| wscripts
  pcp -->|Reads and watches| pscripts
  check -->|Reads| pscripts
  reaper -->|Kills| pcp & check & wsp
  cmd -->|Reads, watches, and writes| model & pmodel
  cmd -->|Reads and writes| blobs
  cmd -->|Reads| pscripts
  cmd -->|"Reads (wishem build): new"| views
  cmd -->|Starts| pcp & check & reaper & gexport
  cmd -->|Writes| build
  reactpage -->|Page code, link| reactserver -->|Link and bytes| sample
  pixipage -->|Page code, link| pixi -->|Link and bytes| sample
  sample -->|Reads| pmodel
  gapp -->|Link| grunner -->|TCP| sample
  grunner -->|Starts| gapp
  enduser -->|Runs, looks at| pproc & ppage & bgodot
  pproc -->|Starts| cproc & breaper & bgodot
  breaper -->|Kills| cproc
  cproc -->|Reads| build
  ppage -->|Page code, link| cproc
  bgodot -->|Link| cproc
  writer -->|Writes| archive
  writer -->|Starts| cmd
```

Task 9 has the texts of the architecture document and the component diagram. No package dependency changes.

## Examples

A hand edit, a rewind, and a conflict in the terminal (after the change):

```text
wishem: construct play: the scripts are loaded again (version 2): Count
wishem: product: wrote /home/ana/game/product/scripts/Count.ts (the file before it: /home/ana/game/product/model/.wishem/replaced/2026-12-01T10-15-30-123Z-9f3a/scripts/Count.ts)
wishem: product: the rewind replaced hand edits of scripts/Count.ts. They are in /home/ana/game/product/model/.wishem/replaced/2026-12-01T10-15-30-123Z-9f3a. A rewind to 12 restores them.
wishem: construct play: the scripts are loaded again (version 3): Count
wishem: product: /home/ana/game/product/scripts/Count.ts was edited by hand at the same time, so the edit stays
```

The input of a hand edit, and the refusal of a link client:

```json
{
  "seq": 12,
  "source": "product-code-files",
  "type": "product-code/set-files",
  "payload": { "files": { "scripts/Count.ts": "import type …", "scripts/Old.ts": null } }
}
```

```json
{ "t": "submit", "request": 3, "subsystem": "page-input", "input": { "type": "product-code/set-files", "payload": { "files": { "scripts/Evil.ts": "…" } } } }
{ "t": "result", "request": 3, "result": { "ok": false, "reason": "not-permitted", "problems": [{ "message": "The link does not permit the input product-code/set-files." }] } }
```

## Security

- **Who can send `set-files`.** The code storages, and a wish session in the workbench process (#1015). Each WebSocket client is refused by type. The link of a product construct reaches a hub with no code part. The tool server has no tool for it. A handler of a script can only make `set-field` and `clear-field` writes (`StoreWrite`). `hub/rewind` through a link stays permitted: it can restore only code that this run had.
- **Paths.** A path is one role and one file name of the rule of D2, so no path leaves its folder, names a sub-folder, a hidden file, a generated file, or a test file, or is a stream of a Windows file system (`:`).
- **Links and special files.** The storage follows no link in the folder, also one that appears between two calls (D4: `O_NOFOLLOW`), and a FIFO does not block the process (`O_NONBLOCK`). A folder that a link replaces during the run has a different identity, also in the block of step 6. A write moves a directory entry and makes a new one, so it never writes through one. The compare reads the moved entry with the same flags, and a link goes back by a rename.
- **Data.** The part goes to each link client of the workbench. These clients can read the same files from the page server today. The script process does not get the part. `/bytes/<hash>` gives no replaced file.
- **Open risk, not changed here.** Written code runs with the limits of #843 and #845 (network until #911). A view runs in the page and can send a rewind.

## Failure Modes

| Failure                                         | Behavior                                       | Recovery                      |
| ----------------------------------------------- | ---------------------------------------------- | ----------------------------- |
| A write or a removal fails (`EACCES`, `ENOSPC`) | One line, no more writes, the old file is back | Next change of part or folder |
| The replaced folder cannot be made              | As a failed write: nothing changes             | Next change of part or folder |
| A moved file cannot go back                     | One line, the path is held, no input           | Each job tries it             |
| The process is killed in a commit               | The path can have no file (1)                  | The repair at the next start  |
| A hand edit before the move                     | The compare finds it, it goes back             | It becomes an input           |
| A hand edit between move and link               | It stays at the path (`EEXIST`)                | It becomes an input           |
| A save finds no file at the path                | An error in that program (Risks)               | Save again                    |
| A reload reads in that moment                   | It can see no file (a failed reload)           | The next event, 50 ms         |
| A write through an open handle                  | In the replaced file, one line                 | The person copies it          |
| The hub refuses an edit (limits)                | The problems, the path is held                 | A smaller file                |
| A link, a folder, or no text at a path          | One line, the path is held, no write           | A regular text file           |
| A folder is removed or replaced                 | One line, no input, no write, no watch         | Restart the workbench         |
| A rewind to where a file was no state           | One line, the file stays (`foreign`)           | The designer removes it       |
| `fs.watch` gives no event, or fails             | One line. Each job reads all files             | The next save or input        |
| The process ends between two writes             | Each file is old or new after the repair       | The disk is the truth         |
| The same input, job, or repair again            | Idempotent: no change, no write                | None                          |
| A rewind during a load of newer code            | No input for that load (D9, rule 4)            | The restored code loads       |
| The same, with a hand edit not in the state     | Its `reload` handlers run once (D9)            | A rewind again                |
| A rewind starts a construct                     | It can read the undone code and fail (2)       | A person presses Run          |
| Two processes keep one folder                   | Each takes the writes of the other             | None                          |
| The script process is down                      | The files are restored, no reload              | Restart the workbench         |

(1) `.tmp` or `.wishem-old` stays: no state, no reload. `wishem start` and `wishem build` do not repair. (2) The start comes before the files are written, and `reconcile` skips an entry with the status `failed`.

## Risks / Trade-offs

- [The path has no file for a moment] → Median 0.06 ms, at most 5 ms in probes. A program that opens, renames, or removes the file then gets an error, and must show it and keep its buffer. `rm -f` gives no error, and the new file stays. Each alternative loses saves (`design-record.md`).
- [A program keeps the file open] → Its text goes into the replaced file. After the second read, no line says it. A save of an old buffer by the path is a new hand edit, and it is taken.
- [Not proved: macOS, Windows, network folders, power loss, real editors] → The calls are the same. Windows: a file that a program opened with no delete sharing gives `EBUSY` or `EPERM`, a failed write.
- [The record of a run goes with the process] → As for the model. The replaced files stay.
- [`.wishem/replaced/` grows] → One file for each write over a file, at most 256 KiB each, with no limit of the number (D6).
- [The definition and the code of one wish come back in two steps] → A product construct can run the old code with the new definition for about 100 ms. A test checks the end state.

## Package Impact

Each name starts with `@thrashplay/wishem`.

| Package                              | Published | Bump  | Why                                                         |
| ------------------------------------ | --------- | ----- | ----------------------------------------------------------- |
| `-core`                              | private   | minor | The code part                                               |
| `-scripts`                           | private   | minor | `digestScriptFiles`, `codeDigests`; a helper is a code file |
| `-hub`                               | private   | minor | `refusedInputs` of `serveLink`                              |
| `-host-nodejs`                       | private   | minor | `code`, the code storage, `refusedInputs`                   |
| `-update`                            | private   | minor | `codeDigest`, `createVersionLibrary`                        |
| `-construct-manager`                 | private   | minor | `codeDigest`, `recordedLibrary`                             |
| `-workbench-app`                     | private   | minor | The code parts of the workbench                             |
| (none), `-command`, `-product-build` | private   | patch | Dependents: the digests; the archive holds the new code     |

No breaking change: each package is private. One changeset for each distinct change (tasks), and one combined patch for the dependents.

## The test guide

Run from the root after `pnpm exec turbo run build --filter @thrashplay/wishem-workbench-app...`. `T` is `nodejs/wishem/workbench-app/.e2e-code-guide`, with copies: `T/wb` and `T/wbs` (`workbench/model`, `workbench/scripts`), `T/wbv` (`AppBar.tsx` and `AppBar.view.json` of `workbench-app/src/views`), `T/model` and `T/scripts` (`sample-product`), `T/views` (`sample-product/views/react`, with no test file). Each result is the result after the change. `design-record.md` has the results of `main`.

`SEND <json>` is this command in `nodejs/wishem/workbench-app`, with the address of the line `wishem: link at`:

```bash
node --input-type=module -e "import { openLink, webSocketChannel } from '@thrashplay/wishem-hub'; const l = await openLink(await webSocketChannel(new WebSocket(process.argv[1])), [{ id: 'guide', kind: 'input' }]); console.log(Object.keys(l.ports.guide.read()).join(' ')); console.log(JSON.stringify(await l.ports.guide.submit(JSON.parse(process.argv[2])))); l.close()" ws://127.0.0.1:4747/link '<json>'
```

`MARK` is `SEND` of `{"type":"store/set-field","payload":{"component":"c_5d1f8a3e-2b7c-4d90-8e6a-9f4b3c2d1e05","field":"fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62","value":"Wishem"}}`. It changes nothing and gives a position.

1. `pnpm --filter @thrashplay/wishem-workbench-app start --model T/wb --scripts T/wbs --views T/wbv --product T/model --product-scripts T/scripts --product-views T/views` (absolute paths), and open the page. The page shows the app bar. The first line of `SEND '{"type":"constructs/start","payload":{"construct":"play"}}'` is `bytes update store product-bytes product code product-code constructs`. The stage counts. After the line `construct play runs`, let `P` be the `seq` of `MARK`.
2. `SEND '{"type":"product-code/set-files","payload":{"files":{"scripts/Evil.ts":"x"}}}'`: `not-permitted`, and no file `Evil.ts`.
3. Change `+ 1` to `+ 10` in `T/scripts/Count.ts`. `wishem: construct play: the scripts are loaded again (version 2): Count`, and the stage counts by 10. Change the text `Count` in `T/views/Count.tsx`: the page shows it. Change `+ 1` to `+ 10` in `T/wbs/AppBar.ts`: `wishem: the scripts are loaded again (version 2): AppBar`.
4. Save `T/wbs/AppBar.ts` 20 times in one second with a different number (the last one 30), and wait for the reload line of the last save. Then save it with the syntax error `}` at the end. The line `the scripts cannot be loaded again: AppBar.ts: …`. The file keeps the error. Let `Q` be the `seq` of a second `MARK`.
5. `SEND '{"type":"hub/rewind","payload":{"seq":P}}'`. `diff` of each folder with its source shows no difference. The lines `wishem: wrote … (the file before it: …)` and `wishem: product: wrote … (the file before it: …)`; each named file has the text of the edit (`cat`). For each target, one line `the rewind replaced hand edits of …`, with the `seq` before the rewind. The line `construct play: the scripts are loaded again (version 3): Count`. `play` still runs, its count does not go back and advances by 1, the page shows the first text, and a rename of the title adds 1 to `renames`.
6. `SEND` a rewind to `Q`: the edits of steps 3 and 4 are in the files again, and `play` counts by 10. A rename of the title adds 30 to `renames` (the last good code), and the line of the syntax error comes again. Then a rewind to `P` again.
7. Add the field `rate` (number) to the definition file of `Count` by hand, then use it in `Count.ts` and `Count.script.json`, and rewind to the position before both: the definition has no `rate`, both code files have their first bytes, and `play` has no fault.
8. `ln -s /etc/hostname T/scripts/Leak.ts`: one line `is not kept in the state: it is not a regular file`. Replace `Count.ts` with a link, and rewind to `Q`: the link stays, and the line `is not written`. Restore the file, and replace `Leak.ts` with a regular file with the text `export const leak = 1`: it is state. Rewind to `P`: `Leak.ts` stays, with the line `is not removed: it was not state at that position`. Remove `Leak.ts` before step 9.
9. Kill the process of the line `workbench scripts run in the process <pid>`. Edit `AppBar.ts`, rewind to before the edit: the file is restored, and no reload line comes. Stop with Ctrl+C, and `mv T/wbs/AppBar.ts T/wbs/.AppBar.ts.1a2b3c4d.wishem-old` (a write that a kill cut). Start again: the line `AppBar.ts was put back: a write of it did not end` comes before `workbench scripts run in the process`, and a rename of the title adds 1.
10. Rewind to a position with a different `Count.ts`, and press Ctrl+C at once: exit code 0, `Count.ts` is the restored text, no process is left, and no file `.*.tmp` or `.*.wishem-old` is in `T`.
11. By hand only (the page takes the workbench views only from `src/views`): run `start` with no `--views` and with `--model T/wb`, change a text in `workbench-app/src/views/AppBar.tsx`, see it on the page, and rewind to the position before. The page shows the first text with no reload by hand, and `git diff --stat` shows nothing.

Automated (Tasks 8 and 9): steps 1 to 6 with no browser in `start.code.guide.test.ts`, steps 7, 8, and 10 in `start.code-faults.guide.test.ts`, step 9 in `start.code-child.guide.test.ts`, and the page of steps 3, 5, and 7 in `code.guide.spec.ts`. The rules of `tasks.md` for hold points and restored values apply. Node.js 24 and Node.js 26.

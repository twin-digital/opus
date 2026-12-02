# Design

## Context

See `proposal.md` for the reason. `design-record.md` has the probes and the alternatives. These names are on `main` (4ac06c1a):

- `core`: `createByteIndex` (the pattern of a small model subsystem), `ModelError`. `hub`: `ModelSubsystem`, `InputRefusedError`, `isId`, `serveLink(hub, channel)` (`handleSubmit`), `hubInputs.rewind`. The hub gives a rewind no input: it applies the recorded inputs again, and it sends one `applied` event of `hub/rewind`.
- `host-nodejs`: `startConstruct` (`src/start-construct.ts`: the list of subsystems, `storages`, `closeStorages`, `onStart`), `attachModelFolderStorage` (its `SETTLE_MS`, the lines with `nameProduct`), `serveHub`, `attachLinkServer`.
- `scripts`: `readScriptDigests` (`src/digests.ts`), `watchScripts`, `readScriptSources`, `loadScriptSet`, `src/suffixes.ts`. Each other file of the folder is a helper file (#914).
- `update`: `attachScripts` (`restore` after a rewind, the states `loaded` and `accepted`, `bring`, `reloaded`), `createScriptLibrary`, `changedScripts` (`scripts`). An `update/reload` to a set with equal digests runs no handler.
- `construct-manager`: `attachScriptHost`, `startScriptHost` (the script process has its own library and watch), `watchProductScripts`, `launchers.ts`. The workbench never starts the script process again (#845).
- `workbench-app`: `startWorkbench` (`scripts/start.ts`), `keepViewTypesCurrent` (writes the prop map of a sidecar with no `props`), `productViewsPlugin`, `scripts/e2e-server.ts`.

Today four folders hold code: the scripts and the views of the workbench, and the scripts and the React views of the product. This change adds no reload message: the storage writes the files, and the watches reload (#844, #845, Vite).

## Goals / Non-Goals

Goals:

- One undo path for the model and the code (question 1 of #870). #1015 can use both with no change.
- A rewind restores each file, also over a hand edit (D1; D8 has one exception). Each file that the storage overwrites or removes stays on the disk, with its name (D6).
- A write loses no version that a save put on the disk, also in the middle of the write (D6). Risks has the limits.

Non-goals:

- A check of code, a tool that writes code, and an input of a person in the page that changes code.
- The generated files. They are derived: the generators write them after a change, as for a hand edit.
- The state of a product construct. A rewind of the workbench changes its code by the normal reload and keeps its live state (#844, D1).

## Decisions

### D1. The code is state, and a rewind restores the files (question 1 of #870)

Yes. The text of each script, view, sidecar, and text helper file is a part of the workbench construct. The files follow it. The record holds each version of the code, because the payload of `set-files` is the text. A rewind restores the part, and the storage writes the files. A hand edit is a step of the same history, as a hand edit of `state.json` is.

R12 (Agreed) permits hand edits, and the system warns before a reapply destroys one. A rewind is not a reapply, but it can take a hand edit from the disk. So the replaced file stays in `.wishem/replaced/` (D6), and one line names the hand edits, the folder, and the `seq` to go back to (D8). The record holds the undone positions, so a rewind to that `seq` is the redo. No undo reads a replaced file, so it is not a second history. `design-record.md` has the other options.

### D2. The code part

`createCode({ id, files })` in `core/src/code.ts`. The part is a frozen flat map `scripts/<file>` or `views/<file>` to the text. The spec `wishem/core/code` gives the rule of the names and the limits.

- No change gives the same part object, so the link sends nothing and the storage has no job. Task 1 has more rules of the code.
- `isCodeFileName(role, name)` is the one rule of the repository. `scripts`, `host-nodejs`, and the part use it. Only `.script.gen.ts` and `.view.gen.ts` are generated: a helper with a different `.gen.ts` name is code, as on `main`.

The IDs are `code` (target `workbench`, store `store`) and `product-code` (target `product`). The parts come after the stores in the list of the hub.

### D3. The digests use the rule of the part

`readScriptDigests` reads only regular files with a code file name for `scripts`, `readScriptSources` skips a sidecar with a different name, and `watchScripts` ignores an event of a different name. So a digest of the texts of the part can equal a digest of the folder, and an editor file or a file of the storage (`.Color.ts.1a2b3c4d.tmp`, `.Color.ts.1a2b3c4d.wishem-old`) gives no reload. This decides #914.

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

**The limits.** A read takes at most 4 MiB. An extra file is held, so it is not an edit, and a file that grows does not hold a different file. Task 3a has the order of the count.

**The folder.** It can be a link: the storage resolves it one time, at the start, with `realpath`. The storage opens the folder (no handle on Windows) and keeps the handle until `close()`. The identity of the folder is `dev:ino` of that handle (each `dev:ino` of this change is from a `stat` with `bigint: true`). While the handle is open, no other folder gets its inode number (probe 3). When a `statSync` of the path gives a different identity, no folder, or `ENOENT`, the role is **unreadable for the rest of the run**, and its watch ends. Each other failure to list the folder makes the role unreadable for that job only. A folder that does not exist at the start, or that cannot be opened, gets its identity at the first job that can open it.

### D5. The code storage

`attachCodeStorage` in `host-nodejs/src/code-storage.ts` keeps one part and its folders. It attaches an input subsystem and an output subsystem to the hub: `code-files` and `code-files-writer`, or `product-code-files` and `product-code-files-writer`.

State: `synced` (path to text, the last content on which the disk and the part agreed), `refused` (path to the text that the hub refused), `warned` (path to the reason that was printed), `foreign` (the paths whose file was on the disk while it was not state), `blocked` (path to the `D` and `P` of a write that its name prevents, step 6), `aside` (the moved files that are not back, D6), `kept` (the replaced files before their second read, D6), `handTexts` and `rewound` (D8).

One job runs at a time. A request during a job starts one more job. Two causes:

- **`change`**: an `applied` event after which the part object differs. The job starts at once.
- **`quiet`**: 50 ms with no event of `fs.watch` for a code file name (a `null` name counts). `watch()` starts the watch of each folder and requests one `quiet` job, for a change during the start.

A job:

1. Check the identity of each folder, put back each file of `aside` (its path is held until then; a moved file that is gone ends the hold), and read the disk (D4). For each path of `synced`, the disk, and the part, find the disk text `D`, the synced text `S`, and the part text `P` (absent is a value). A path with a reason is **held**: print the reason one time (again when it changes), and skip it. A held path with no `P` goes into `foreign`, except a path of `aside`. A role that was unreadable at the start for a reason that is not `ENOENT` is foreign as a whole.
2. `D = S`: no edit. `D ≠ S` and `D = P`: `S := D`, no edit. A `D` that is equal to `refused` is no edit, and the path is held as in step 1. Each other path is an **edit**. In a folder that is only read (D8), each `D ≠ P` that is not held is an edit, also with `D = S`. So step 5 has no path of it.
3. With an edit in a job that is not `quiet`: end the job with no write, and (re)start the quiet timer.
4. With edits in a `quiet` job: send one `set-files` with them. `ok`: `S := D` for each one, and print `… was edited by hand at the same time, so the edit stays` for each one with `P ≠ S` before (`D = S` in a folder that is only read: one line for the folder). `invalid` for more than one path: send the removals as one input, and then each other path alone, in order. `invalid` for one path: put it in `refused`, and print each problem (one time, as in step 1). `not-running`: end the job.
5. The **writes** are the paths with `P ≠ S` that are not held (a held path with `P ≠ S` gets the line "is not written" one time). A removal of a path of `foreign` is held for the run, with the line "is not removed" (one time, again after `P` was present). Order: writes of files that are not sidecars; writes of sidecars; removals of sidecars; the other removals. A removal of a path that differs only in case from a write comes directly before that write (a file system with no case). With no write, end.
6. Prepare each change (D6). A failure: one line, discard each prepared change, end the job with no write. Wait one time for `holdWrite` (tests). Then, in one synchronous block with no `await`:
   - Pass 1: for each path, check that the part still has `P` and compare the identity of the folder (`statSync`). For each path with `S`, also read the file again as in D4. A difference: discard each change, write nothing, and start at step 1 as a job that is not `quiet`.
   - Pass 2: for each path in order, the identity again, and the commit of D6. `done`: `S := P`. `edit`: discard the other changes, and start at step 1 as above. `failed`: one line, discard the other changes, end the job. A new file whose commit gives `edit` and whose path has no file at step 1 after it, two times in one job (a name that differs only in case), and a path whose prepare or move gives `ENAMETOOLONG`, go into `blocked` with one line, `cannot write`. Such a path and the removal of its pair are held until its `D` or its `P` changes. The job starts at step 1, so the other files are written.
   - In each case (`done`, `edit`, `failed`), before the job goes on or ends: move each moved file into the replaced folder (D6). Print the lines after the block.

7. After the last write, start at step 1 one more time as a job that is not `quiet`, so a change during the writes is found. A commit also restarts the quiet timer, for the second read of `kept` (D6).

`refused` of a path is cleared when its `D` changes, and all of it when the part object changes.

`close()` stops the watches and the timer, waits for the running job, and runs one last job, which sends nothing (the hub stops): it skips each path with an edit, writes the others, does the second read of `kept`, and prints the line of the stop for each path with `P ≠ S` at its end. Then the handles of the folders and the ports close.

### D6. A write moves the old file aside

`prepareChange` in `src/replace-file.ts` prepares one write or removal, and its `commit` is synchronous. The path has no file for about 0.06 ms of a write (maximum 5 ms in a probe). The model folder storage does not change (#1065).

**Prepare.** Write the temporary file `.<name>.<8 hex>.tmp` (`wx`) with the mode of the file that exists. A hex number that a `.tmp` or a `.wishem-old` of the name has is not used. With `S`, make a replaced folder for this run of step 6 (step 7 and each restart make a new one), `.wishem/replaced/<time>-<4 hex>/<role>` in the model folder of the target (`code`: the workbench; `product-code`: the product). `<time>` is the UTC time as `2026-12-01T10-15-30-123Z`. The folder `<time>-<4 hex>` is made with a `mkdir` that is not recursive; `EEXIST` takes a different hex number. A failure is a failed write. A folder that stays empty is removed (not while a moved file waits for its copy), and no write makes a code folder.

**Commit with `S`.** A removal has no step 3 and 4.

1. `renameSync` the file to `.<name>.<8 hex>.wishem-old`. `ENOENT` is `edit` (the person removed it). Each other error is `failed`, and nothing changed.
2. Read the moved file as in D4. When it is not `S`, put it back, and give `edit`.
3. `linkSync` the temporary file to the path. `EEXIST` is `edit`: a later save is there and stays. Each other error: put the moved file back, `failed`.
4. Unlink the temporary file.

**Commit of a new file.** Steps 3 and 4 only. `EEXIST` is the compare. When the write of a pair that differs only in case is `failed`, put the removed file back, and its `S` stays.

**Put back.** `linkSync` the moved file to the path, and unlink the moved name. `EEXIST`: a later save is there, so the moved file goes into the replaced folder, with a line. For an entry that is not a regular file (a link, a FIFO, a folder), or a different error of `linkSync`: `renameSync`, when `lstat` of the path gives `ENOENT`. When each way fails, the file stays aside with one line, and its path goes into `aside`. So its missing file is no removal by the person. When the moved name does not exist (`lstat` gives `ENOENT`), a person or a different program took it: the result is `gone`, the path leaves `aside` with no line, and the next read of the disk decides. A put back at step 1 of D5, and the repair, make one new replaced folder for each moved file that a later save follows.

**The replaced file.** A moved file that is the same file as its path (a different program linked it back) loses only the moved name. Else `renameSync` of it to `<replaced folder>/<name>`, the same inode, so a write through an open handle goes there. A file at that name is never overwritten: `lstat` first, in the same synchronous block, and the moved file then goes to a new replaced folder (`design-record.md`, "The ways to a replaced folder", has the reason for no `link`). Each text is kept, also one that a wish made. `EXDEV` (a different file system): the moved file stays in the code folder until the second read (the repair does not wait), and is then copied (`COPYFILE_EXCL`; `EEXIST`: a new replaced folder) and unlinked. Only a regular file is copied; each other entry stays next to its path, and the line names it. A different failure: it stays there, and the line names it. When the moved file does not exist, the line names no file before it. The second read: the first `quiet` job after the commit, and `close()`, read each kept file one time. A text that is not `S` gives one line, and is not taken as an edit.

**No removal.** Wishem removes no replaced file: it can be the text of a person. The person removes the folders by hand; a missing one is no error. #902 removes files of `.wishem/blobs/` only. No watch and no program reads `.wishem/replaced/`. Git ignores `.wishem/` in a project of `wishem new`. Task 4c adds `nodejs/wishem/.gitignore` and ESLint ignores for this repository. The workbench archive and `wishem new` copy no `.wishem/` and no file of the storage (`.*.wishem-old`, `.*.tmp`).

**No hard links.** Before the first prepared change of a folder in a run, and never at the start, `hasHardLinks(folder)` makes an empty file `.wishem.<8 hex>.tmp`, links it, and unlinks both. A file that cannot be made: not known, so `link`, and the next job asks again. A link that fails: one line, and for this folder step 3 and "Put back" use `renameSync` after an `lstat` with `ENOENT`. This can lose a save between the two calls, and never `S`.

**The repair.** `repairCodeFolders` handles each `.<code file name>.<8 hex>.wishem-old` of a code folder, the newest `ctime` first. The same file as its path (`dev:ino` as `bigint`): unlink it. Else put it back, as above, with a line. Then it unlinks each `.<code file name>.<8 hex>.tmp` that is the same file as its path. It does not touch a folder that is only read (D8). A folder that cannot be listed gives no line (`readCodeFolders` prints it). Each other failure is one line for each call, so the workbench can print it two times. `start.ts` calls it before `checkScripts` and `startScriptHost`, because a script with no code file stops the start. `startConstruct` calls it before `readCodeFolders`. A second call finds nothing.

### D7. The link refuses the inputs that change code

`serveLink(hub, channel, { refusedInputs })`, passed by `attachLinkServer` and `serveHub`. `startConstruct` names `<id>/set-files` of each code part. The check is in `handleSubmit`, before the port, and uses the type only: a link client can attach with any free ID, also one of the form `wish-<UUID>`. `startConstruct` attaches the storages before the link serves, so the IDs of the storages are in use.

### D8. `startConstruct` and the `start` script

`ConstructOptions.code`. `startConstruct` repairs the folders (D6) and reads them before it makes the hub, prints the lines of the files that are not state, adds the parts, gives each code storage the model folder of its target, and puts the code storages in `storages`, so `watch()` and `close()` follow the rules of the model storages. The lines of the product use `nameProduct`.

`start.ts` gives `store: { scripts?, views, readOnly? }` and `product: { scripts?, views? }` with absolute paths. `attachScriptHost` gets `codeDigest` (D9) only when `code` has a scripts folder. `WorkbenchOptions` gets `writeViews` (default `true`), and `onCodeSync` and `holdCodeWrite` for tests. `command` and `product-build` do not change.

**A folder that is only read.** `wishem workbench` uses the views of the installed workbench, and must write nothing there (`wishem/distribution/project`). So `workbenchOptions` of the launcher gives `writeViews: false`, and `start.ts` then gives `readOnly: ['views']`. The storage reads and watches such a folder, and changes nothing in it: no write, no repair, no check of hard links. The disk is the truth. After a rewind, or a `set-files` of a different subsystem, the next `quiet` job sends the texts of the disk (D5, steps 2 and 4). So a hand edit stays, the part agrees with the disk after about 50 ms, no path is held with no line, and a reload of the page or a restart gives the same text. A rewind does not restore such a view.

`tasks.md` has the text of each line ("The lines of the code storage").

**The line of the rewind.** `handTexts` holds, by path, the hash of each text that the storage sent and the hub took. At an `applied` event of `hub/rewind`, each path whose text before it is in `handTexts` and whose text changed goes into `rewound` with the `seq` of the rewind minus 1, when it has no entry. After a block, the storage prints one line for each `seq` of the paths that it wrote or removed, and drops their entries. An entry also goes when `D = S = P` at step 2, and when an edit of its path is sent.

### D9. A rewind runs no handler of the undone code

Today, after a rewind, the scripts port sends the accepted load and then the last load: `restore(part)` is `bring(bring(shown, accepted), loaded)`. `loaded` is the last load that the port sent. `accepted` is the last load that the hub applied. `bring(shown, code)` sends the inputs that bring the shown code of the part to the code. With code in the state, that would run the handlers of `reload` of the undone code, and their writes would stay.

`attachScripts` gets `codeDigest?: () => string | undefined`, the digest of the scripts of the part now. The port keeps its value after each `applied` event.

1. **After a rewind.** When `codeDigest()` equals `part.digest`, or the rewind changed the value of `codeDigest()`, `{ version: part.version, digest: part.digest }` takes the place of the `load` of `accepted` and of `loaded`. Their `failure` stays. So `restore` sends nothing for an equal version, clears a `reloadError` of the position (`bring` sends `update/reload` for a load with no failure), and still sends `update/reload-failed` for a failed `loaded`. Then the storage writes the files, the script process loads them as a new version, and the port sends `update/reload`. The digests of that version and of the part are equal, so no handler runs. Task 6 has the case of a failed reload.
2. **When the value did not change** and the digests do not agree (a file of the folder is not state, the start read two versions, or a position between `set-files` and `update/reload`), `restore` sends `accepted` and then `loaded`, as today. A load that is undone (rule 4) is not sent: the load of the part takes its place.
3. **A file that does not go back** (a hand edit wins, D5). When the value of `codeDigest()` changes at an `applied` event, equals the digest of the last load, and differs from `part.digest`, the port sends `update/reload` with `loaded` (`bring(shown, loaded)`). It does not send `accepted`.
4. **A load that was in progress at the rewind.** A rewind that changes the value of `codeDigest()` makes each earlier value of this run **undone**, except the new value. `reloaded` with an undone digest, while `codeDigest()` is not that digest, sets `loaded`, sends nothing, and gives `ok`. Rule 3 sends it when the digest comes back.

Rule 4 compares the digest of a whole folder, so it does not find a load of a mix (Task 6). The `reload` handlers of that load run one time, and then the restored code loads.

`start.ts` keeps the digest by the part object. The product constructs have no `codeDigest`. While the script process is down, the port sends nothing, and the storage still writes the files.

### D10. A replay in a different process

`recordedLibrary` in `construct-manager/src/recorded-library.ts` (entry `/node`):

`codeVersions(record, part)` gives each different code part of a record of the workbench. For each version of the record, the first code with its digest is loaded from a temporary folder, and `createVersionLibrary` (`update`) makes the library. A version with no set gives the error of today. Task 7 has the rules of each step. The function runs the code of the designer in its process, so never call it in the workbench process.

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
  /** The folders that the storage reads and never changes. Default: none. */
  readonly readOnly?: readonly CodeRole[]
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
  REPLACED_FILE {
    string path PK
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
  Changed --> Held: not a regular text file, or a name that the write cannot take
  Changed --> Edited: the folder is only read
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

| Failure                                 | Behavior                                 | Recovery                   |
| --------------------------------------- | ---------------------------------------- | -------------------------- |
| A write or a removal fails (`ENOSPC`)   | One line, the old file is back, job ends | A change of part or folder |
| The replaced folder cannot be made      | As a failed write: nothing changes       | A change of part or folder |
| A moved file cannot go back             | One line, the path is held, no input     | Each job tries it          |
| A moved file is gone                    | The hold ends, the disk decides          | None                       |
| A name is too long or taken (case)      | One line, held, other files are written  | A change of file or part   |
| A rewind, an edited installed view      | One line, and the state follows the disk | A person changes the view  |
| The process is killed in a commit       | The path can have no file (1)            | The repair at a start      |
| A hand edit before the move             | The compare finds it, it goes back       | It becomes an input        |
| A hand edit between move and link       | It stays at the path (`EEXIST`)          | It becomes an input        |
| A save finds no file at the path        | An error in that program (Risks)         | Save again                 |
| A reload reads in that moment           | It can see no file (a failed reload)     | The next event, 50 ms      |
| A write through an open handle          | In the replaced file, one line           | The person copies it       |
| The hub refuses an edit (limits)        | The problems, the path is held           | A smaller file             |
| A link, a folder, or no text at a path  | One line, the path is held, no write     | A regular text file        |
| A folder is removed or replaced         | One line, no input, no write, no watch   | Restart the workbench      |
| A rewind to where a file was no state   | One line, the file stays (`foreign`)     | The designer removes it    |
| `fs.watch` gives no event, or fails     | One line. Each job reads all files       | The next save or input     |
| The process ends between two writes     | Each file is old or new after the repair | The disk is the truth      |
| The same input, job, or repair again    | Idempotent: no change, no write          | None                       |
| A rewind during a load of newer code    | No input for that load (D9, rule 4)      | The restored code loads    |
| The same, with an edit not in the state | Its `reload` handlers run once (D9)      | A rewind again             |
| A rewind starts a construct             | It can read the undone code and fail (2) | A person presses Run       |
| Two processes keep one folder           | Each takes the writes of the other       | None                       |
| The script process is down              | The files are restored, no reload        | Restart the workbench      |

(1) `.tmp` or `.wishem-old` stays: no state, no reload. `wishem start` and `wishem build` do not repair. (2) The start comes before the files are written, and `reconcile` skips an entry with the status `failed`.

## Risks / Trade-offs

- [The path has no file for a moment] → Median 0.06 ms, at most 5 ms in probes. A program that opens, renames, or removes the file then gets an error, and must show it and keep its buffer. `rm -f` gives no error, and the new file stays. Each alternative loses saves (`design-record.md`).
- [A program keeps the file open] → Its text goes into the replaced file. After the second read, no line says it. With a model folder on a different file system, a text that it writes after the copy of the moved file is lost. A save of an old buffer by the path is a new hand edit, and it is taken.
- [Not proved: macOS, Windows, network folders, power loss, real editors] → The calls are the same. Windows: a file that a program opened with no delete sharing gives `EBUSY` or `EPERM`, a failed write.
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
| (none), `-command`, `-product-build` | private   | patch | Dependents; the archive copies no `.wishem/`; `writeViews`  |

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
12. `wishem workbench` in a project of an installed workbench: take a `MARK`, change a text in `src/views/AppBar.tsx` of the install, and rewind to the `MARK`. The line `the folder … is only read, so the state follows its files`, the part `code` and the file have the edit (also after a restart), and nothing else of the install changed.

Tasks 8 and 9 have the automated form of each step.

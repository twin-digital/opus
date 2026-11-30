# Design

## Context

See `proposal.md` for the reason. `design-record.md` has the probes, the alternatives, and the work that is open next to this change. These names are on `main` (4ac06c1a):

- `core`: `createByteIndex` (the pattern of a small model subsystem), `ModelError`. `hub`: `ModelSubsystem`, `InputRefusedError`, `isId`, `serveLink(hub, channel)` (`handleSubmit`), `hubInputs.rewind`. The hub gives a rewind no input: it applies the recorded inputs again, and it sends one `applied` event of `hub/rewind`.
- `host-nodejs`: `startConstruct` (`src/start-construct.ts`: the list of subsystems, `storages`, `closeStorages`, `onStart`), `attachModelFolderStorage` (its `writeAtomic`, `SETTLE_MS`, the lines with `nameProduct`), `serveHub`, `attachLinkServer`.
- `scripts`: `readScriptDigests` (`src/digests.ts`), `watchScripts`, `readScriptSources`, `loadScriptSet`, `src/suffixes.ts`. A helper file is each other file of the folder, so a swap file changes each digest (#914).
- `update`: `attachScripts` (`restore` after a rewind, `lastLoad`, `reloaded`), `createScriptLibrary`, `changedScripts` (`scripts`). An `update/reload` to a set with equal digests runs no handler.
- `construct-manager`: `attachScriptHost`, `startScriptHost` (the script process has its own library and watch), `watchProductScripts`, `launchers.ts`. The workbench never starts the script process again (#845).
- `workbench-app`: `startWorkbench` (`scripts/start.ts`), `keepViewTypesCurrent` (writes the prop map of a sidecar with no `props`), `productViewsPlugin`, `scripts/e2e-server.ts`, `tests/workbench-scripts.guide.spec.ts` (exact sequence numbers), `tests/workbench.spec.ts` (edits the real `src/views/`).

Today four folders hold code: the scripts and the views of the workbench, and the scripts and the React views of the product. The reload is the watch of #844 and #845 (scripts) and of Vite (views). This change adds no reload message: the storage writes the files, and the watches reload.

## Goals / Non-Goals

Goals:

- One undo path for the model and the code (question 1 of #870). The part and the file writes are usable by #1015 with no change.
- No hand edit is lost, with one known window (Risks).

Non-goals:

- A check of code, a tool that writes code, and an input of a person in the page that changes code.
- The generated files. They are derived: the generators write them after a change, as for a hand edit. The types of the scripts have no generator that runs by itself (#733).
- The state of a product construct. A rewind of the workbench changes its code by the normal reload and keeps its live state (#844, D1).

## Decisions

### D1. The code is state, and a rewind restores the files (question 1 of #870)

Yes. The text of each script, view, sidecar, and text helper file is a part of the workbench construct. The files follow it. The record holds each version of the code, because the payload of `set-files` is the text. A rewind restores the part, and the storage writes the files. A hand edit is a step of the same history, as a hand edit of `state.json` is.

Rejected: git, or a folder of backups. It is a second history, and one undo would have two parts that can disagree.

### D2. The code part

`createCode({ id, files })` in `core/src/code.ts`. The part is a frozen flat map `scripts/<file>` or `views/<file>` to the text. The spec `wishem/core/code` gives the rule of the names and the limits.

- Check the path with a regular expression on the whole path. `Object.hasOwn` reads an entry. The first files get the same checks, and a problem is a `ModelError`.
- The UTF-8 length of a text comes from a loop over its code units (no `TextEncoder`, `core` has no Node.js types). The total of a part is kept in a `WeakMap` by the part object, so an input costs only its own files.
- No change gives the same part object, so the link sends nothing and the storage has no job.
- `isCodeFileName(role, name)` is the one rule of the repository. `scripts`, `host-nodejs`, and the part use it.

The IDs are `code` (target `workbench`, store `store`) and `product-code` (target `product`). The parts come after the stores in the list of the hub. No other subsystem declares `set-files`, so the update proxy makes no call for it.

### D3. The digests use the rule of the part

`readScriptDigests` reads only regular files with a code file name for `scripts`, `readScriptSources` skips a sidecar with a different name, and `watchScripts` ignores an event of a different name. So a digest of the texts of the part can equal a digest of the folder, and an editor file or a temporary file of the storage (`.Color.ts.1a2b3c4d.tmp`) gives no reload. This decides #914. A file that is not code and that a script reads in a different way is no longer a helper file. The contract of a script permits only imports.

`digestScriptFiles(files)` is the pure part of `readScriptDigests`. `codeDigests(part)` calls it for the `scripts/` entries.

### D4. Reading the folders

`readCodeFolders(folders)` in `host-nodejs/src/code-folders.ts` reads each role with `readdir({ withFileTypes: true })`, only names that pass the rule, in the order of the names. An entry gives a text or a reason:

| On the disk                                            | Result                                                             |
| ------------------------------------------------------ | ------------------------------------------------------------------ |
| regular file, strict UTF-8, no U+0000, at most 256 KiB | the text (a byte order mark and `\r\n` stay)                       |
| symbolic link, folder, socket, device                  | `it is not a regular file`                                         |
| more than 256 KiB (`stat` before the read)             | `it has more than 262144 bytes`                                    |
| not UTF-8, or U+0000                                   | `it is not UTF-8 text`                                             |
| `EACCES` and each other error of the file              | the message of the error                                           |
| `ENOENT` between `readdir` and the read                | the file does not exist                                            |
| at the start, above the total or the number of files   | `the code has more than 4194304 bytes` (or `1000 files`), in order |
| the folder cannot be listed                            | the role is `unreadable`: no edit and no write of this role        |

Open each file with `O_RDONLY | O_NOFOLLOW` (0 on Windows, after an `lstat`) and `fstat` the handle, so a link that replaces the file between the two calls is not followed. The folder itself can be a link: the storage resolves it one time, at the start, with `realpath`.

### D5. The code storage

`attachCodeStorage` in `host-nodejs/src/code-storage.ts` keeps one part and its folders. It attaches an input subsystem and an output subsystem to the hub: `code-files` and `code-files-writer`, or `product-code-files` and `product-code-files-writer`.

State: `synced` (path to text, the last content on which the disk and the part agreed), `refused` (path to the text that the hub refused), `warned` (path to the reason that was printed).

One job runs at a time. A request during a job starts one more job. Two causes:

- **`change`**: an `applied` event after which the part object differs. The job starts at once.
- **`quiet`**: 50 ms with no event of `fs.watch` for a code file name (a `null` name counts). `watch()` starts the watch of each folder and requests one `quiet` job, for a change during the start.

A job:

1. Read the disk (D4). For each path of `synced`, the disk, and the part, find the disk text `D`, the synced text `S`, and the part text `P` (absent is a value). A path with a reason is **held**: print the reason one time (again when it changes), and skip it.
2. `D = S`: no edit. `D ≠ S` and `D = P`: `S := D`, no edit. A `D` that is equal to `refused` is no edit, and the path is held. Each other path is an **edit**.
3. With an edit in a job that is not `quiet`: end the job with no write, and (re)start the quiet timer. A person who writes in place in two steps has 50 ms.
4. With edits in a `quiet` job: send one `set-files` with them. `ok`: `S := D` for each one, and print `… was edited by hand at the same time, so the edit stays` for each one with `P ≠ S` before. `invalid`: put each one in `refused` and print each problem. `not-running`: end the job.
5. The **writes** are the paths with `P ≠ S` that are not held (a held path with `P ≠ S` gets the line "is not written" one time). Order: a removal whose path equals a write without case; writes of files that are not sidecars; writes of sidecars; removals of sidecars; the other removals. With no write, end.
6. For each write: make the temporary file; wait for `holdWrite` (tests); then, in one synchronous block with no `await`: check that the part still has the text `P`, read the file again as in D4 (synchronous), compare it with `S`, and rename (or remove). A difference: remove the temporary file, and start at step 1 as a job that is not `quiet`. Else `S := P` and print the line.
7. After the last write, start at step 1 one more time as a job that is not `quiet`, so a change during the writes is found.

`refused` of a path is cleared when its `D` changes, or when an input changes its `P`.

`close()` stops the watches and the timer, waits for the running job, and runs one last job. The hub stops at that time, so the last job sends nothing: it skips each path with an edit, writes the other paths, and prints the line of the stop for each path with `P ≠ D`. Then the ports close.

Why this is enough: a write happens only when the disk was equal to the last sync directly before it, and each other content becomes an input first. So an unread edit never goes, and each content that the storage overwrote is in the record. An edit never causes a write of the same path, so two storages, a formatter, and the generator of the view types end: the generator adds a prop map, the storage takes it as an edit, and nothing is written.

### D6. Atomic writes

`writeAtomic` moves from `model-folder-storage.ts` to `src/write-atomic.ts` and gets two steps: `prepare(target, data, mode?)` gives `{ commit(), discard() }`, with a synchronous `commit` (`renameSync`). `writeAtomic` stays as `prepare` and `commit`, with no change of behavior for the model folder. The code storage passes the `mode` of the file that exists. A removal is `rmSync`. No write makes a folder.

### D7. The link refuses the inputs that change code

`serveLink(hub, channel, { refusedInputs })`, passed by `attachLinkServer` and `serveHub`. `startConstruct` names `<id>/set-files` of each code part. The check is in `handleSubmit`, before the port, and uses the type only: a link client can attach with any free ID, also one of the form `wish-<UUID>`. `startConstruct` attaches the storages before the link serves, so the IDs of the storages are in use.

### D8. `startConstruct` and the `start` script

`ConstructOptions.code`. `startConstruct` reads the folders before it makes the hub, prints the lines of the files that are not state, adds the parts, and puts the code storages in `storages`, so `watch()` and `close()` follow the rules of the model storages. The lines of the product use `nameProduct`.

`start.ts` gives `store: { scripts?, views }` and `product: { scripts?, views? }` with absolute paths. `attachScriptHost` gets `codeDigest` (D9) only when `code` has a scripts folder. `WorkbenchOptions` gets `onCodeSync` and `holdCodeWrite` for tests. `command` and `product-build` do not change.

The lines, with absolute paths (`wishem: product: …` for the product):

```text
wishem: wrote <path>
wishem: removed <path>
wishem: <path> was edited by hand at the same time, so the edit stays
wishem: <path> is not kept in the state: it is not a regular file
wishem: <path> is not written: it is not a regular file
wishem: cannot write <path>: EACCES: permission denied, rename …
wishem: the folder <path> cannot be read, so its code is not kept: ENOENT: …
wishem: the process stops, and <path> does not hold the last change of the code
```

### D9. A rewind runs no handler of the code that it removed

Today, after a rewind, the scripts port sends the last version of the process, because the files do not go back. With code in the state, that would run the handlers of `reload` of the code that the rewind removed, and their writes would stay after the undo.

`attachScripts` gets `codeDigest?: () => string | undefined`, the digest of the scripts of the part now. In `restore`, when it equals `part.digest`, `{ version: part.version, digest: part.digest }` takes the place of `latestLoad()`. So `restore` sends nothing for an equal version, clears a `reloadError` of the position, and still sends `update/reload-failed` for a failed last load. Then the storage writes the files, the script process loads them as a new version, and the port sends `update/reload`. The digests of that version and of the part are equal, so no handler runs.

One more rule, for a file that does not go back (a hand edit wins, D5): when the value of `codeDigest()` changes at an `applied` event, equals the digest of the last load, and differs from `part.digest`, the port sends `update/reload` with the last load.

When the digests do not agree (a file of the folder is not state, or the start read two versions), the port sends the last version, as today. `start.ts` keeps the digest by the part object, so an input that changes no code costs no hash. The product constructs have no `codeDigest`: their hub has no code part.

While the script process is down, the port is closed and sends nothing. The storage still writes the files. The next start of the workbench loads them.

### D10. A replay in a different process

`recordedLibrary` in `construct-manager/src/recorded-library.ts` (entry `/node`):

1. `codeVersions(record, part)` walks a record of the workbench: the part of `record.start.state`, each `set-files` of the part, and each `hub/rewind` (the code of its target). It keeps one part for each sequence number, and gives each different part one time.
2. The wanted versions are `version` and `digest` of the part `update` of `record.start.state`, and each payload of `update/reload`.
3. For each wanted digest, the first code whose `codeDigests(...).digest` is equal. Its `scripts/` files go to a new temporary folder, `loadScriptSet` loads it, the digest of the set is compared again, and the folder is removed.
4. `createVersionLibrary` (`update`) makes the library. A version that was not found has no set, so the replay gives the error of today. Version 1 gets an empty set with the digest `""` when it is not found, because the first part of the update subsystem reads it; its digest differs, so it can never run in place of the version 1 of a record.

The function runs the code of the designer in its process. Its comment says: never call it in the workbench process. No program calls it yet. A value import of a package does not load from the temporary folder (a script imports only files of its folder).

A version that only one of the two watches saw (two saves in 50 ms), or a file that is not state, gives the error of today, never a different result.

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

`host-nodejs` (`ServeHubOptions.refusedInputs?` too):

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
interface ConstructOptions {
  code?: { readonly store?: CodeFolders; readonly product?: CodeFolders }
  /** For tests: called when each job of a code storage ends. */
  onCodeSync?: (store: 'store' | 'product', sync: CodeSync) => void
  /** For tests: each write and removal waits for it before the compare. */
  holdCodeWrite?: (store: 'store' | 'product', path: string) => Promise<void>
}
// internal
interface CodeRead {
  readonly files: CodePart
  readonly held: ReadonlyMap<string, string>
  readonly unreadable: ReadonlyMap<CodeRole, string>
}
const readCodeFolders: (folders: CodeFolders) => Promise<CodeRead>
interface CodeStorage {
  watch(): void
  close(): Promise<void>
}
const attachCodeStorage: (options: {
  hub: Hub
  id: string
  folders: CodeFolders
  first: CodeRead
  log: (line: string) => void
  onSync?: (sync: CodeSync) => void
  holdWrite?: (path: string) => Promise<void>
  quietMs?: number
}) => CodeStorage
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

New: `CodePart`, `CodeFile`. The other entities exist. No file format changes.

```mermaid
erDiagram
  JOINED_STATE ||--o| CODE_PART : "code, product-code"
  CODE_PART ||--o{ CODE_FILE : "by path"
  CODE_FILE ||--o| FILE : "agrees with"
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
  Changed --> Edited: the compare before the write finds an edit
  Edited --> Agree: set-files accepted, or equal to the part
  Edited --> Refused: set-files refused
  Refused --> Edited: the file or the part changes
  Agree --> Held: not a regular text file
  Changed --> Held: not a regular text file
  Held --> Edited: a regular text file again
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
    Storage->>File: rename the temporary file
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

`docs/architecture/README.md`: the paragraphs of the workbench process and of the start script, a new row "Views folders", the rows of the workbench process and of the two scripts folders, the component diagram of the workbench process ("Code storages", `host-nodejs`, `attachCodeStorage`; the store of the tool server "Views, scripts, and guide" is also the store of the code storages), and the list of specifications. No package dependency changes, so the package view stays.

## Examples

A hand edit, a rewind, and a conflict in the terminal (after the change):

```text
wishem: construct play: the scripts are loaded again (version 2): Count
wishem: product: wrote /home/ana/game/product/scripts/Count.ts
wishem: construct play: the scripts are loaded again (version 3): Count
wishem: product: /home/ana/game/product/scripts/Count.ts was edited by hand at the same time, so the edit stays
```

The input of a hand edit, and the refusal of a link client:

```json
{
  "seq": 12,
  "source": "product-code-files",
  "type": "product-code/set-files",
  "payload": { "files": { "scripts/Count.ts": "import type { Script } from …", "scripts/Old.ts": null } }
}
```

```json
{ "t": "submit", "request": 3, "subsystem": "page-input",
  "input": { "type": "product-code/set-files", "payload": { "files": { "scripts/Evil.ts": "…" } } } }
{ "t": "result", "request": 3, "result": { "ok": false, "reason": "not-permitted",
  "problems": [{ "message": "The link does not permit the input product-code/set-files." }] } }
```

## Security

- **Who can send `set-files`.** The code storages, and a wish session in the workbench process (#1015). Each WebSocket client (the page with its views, a renderer, each local program) is refused by type. The link of a product construct reaches a hub with no code part. The tool server has no tool for it in this change. A handler of a workbench script or a product script can only make `set-field` and `clear-field` writes (`StoreWrite`). The HTTP routes of the page server write no file. `hub/rewind` through a link stays permitted: it can restore only code that this run had.
- **Paths.** A path is one role and one file name of the rule of D2, so no path leaves its folder, names a sub-folder, a hidden file, a generated file, or a test file, or is a stream of a Windows file system (`:`).
- **Links.** The storage follows no link in the folder, also one that appears between two calls (D4: `O_NOFOLLOW`). A write is a rename in the folder: it replaces a directory entry and never writes through one, and the compare before it finds a link and holds the path.
- **Data.** The part goes to each link client of the workbench. These clients can read the same files from the page server today. The script process does not get the part. The limits bound the part, and the record holds each text that a person or a wish saved.
- **Open risk, not changed here.** Written code runs with the limits of #843 and #845 (the permission model; the network until #911), and a written view runs in the page. A view in the page can send a rewind.

## Failure Modes

| Failure                                                       | Behavior                                                                                    | Recovery                                        |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| A write or a removal fails (`EACCES`, `ENOSPC`)               | One line, the job stops, the temporary file is removed, the part stays                      | The next change of the part or the folder       |
| A hand edit between the last read and the write               | The compare finds it, nothing is written, the edit becomes an input                         | None                                            |
| A hand edit between the compare and the rename (about 0.1 ms) | The edit is overwritten (Risks)                                                             | The history of the editor                       |
| The hub refuses an edit (limits)                              | The problems, the file stays, the path is held                                              | A smaller file                                  |
| A link, a folder, or a file that is not text at a path        | One line, the path is held, no write                                                        | A regular text file                             |
| A folder is removed or replaced                               | One line, no input, no write, the watch ends                                                | Restart the workbench (as for the script watch) |
| `fs.watch` gives no event, or fails                           | One line for a failure. Each job reads all files, so the next change finds an edit          | The next save or input                          |
| The process ends between two writes of one input              | Each file is the old or the new text. The next start reads the files: the disk is the truth | None                                            |
| The same `set-files` two times, or a job two times            | Idempotent: no change, no write                                                             | None                                            |
| A rewind during a load of the newer code                      | The newer code can load one time, and then the restored code                                | None                                            |
| Two processes keep one folder                                 | Each one takes the writes of the other as hand edits. An edit causes no write               | None                                            |
| The script process is down                                    | The files are restored, no reload                                                           | Restart the workbench                           |

## Risks / Trade-offs

- [A hand edit in the 0.1 ms between the compare and the rename is overwritten] → Node.js has no exchange of two files and no lock that editors use. The compare and the rename are one synchronous block. The probe measured 0.09 ms (median) with a loaded disk. A backup link would leave about 0.02 ms and make a second file for each write; the gain does not pay for it.
- [The record of a run goes with the process] → As for the model. A hand edit that a rewind removed is in the record until the workbench stops.
- [The definition and the code of one wish come back in two steps] → A product construct can run the old code with the new definition for about 100 ms. A test checks the end state.
- [One more input for a hand edit] → Tests with exact sequence numbers change (Task 8, Task 9). `e2e-server.ts` gives each server its own copy of the views, so an edit of `src/views/` by one spec reaches no other server.
- [The part is sent whole at each change] → At most 4 MiB, over the loopback.

## Package Impact

| Package                                            | Published | Bump  | Why                                                                         |
| -------------------------------------------------- | --------- | ----- | --------------------------------------------------------------------------- |
| `@thrashplay/wishem-core`                          | private   | minor | The code part                                                               |
| `@thrashplay/wishem-scripts`                       | private   | minor | `digestScriptFiles`, `codeDigests`; a helper file is a code file            |
| `@thrashplay/wishem-hub`                           | private   | minor | `refusedInputs` of `serveLink`                                              |
| `@thrashplay/wishem-host-nodejs`                   | private   | minor | `code`, the code storage, `refusedInputs` of `serveHub`                     |
| `@thrashplay/wishem-update`                        | private   | minor | `codeDigest`, `createVersionLibrary`                                        |
| `@thrashplay/wishem-construct-manager`             | private   | minor | `codeDigest` of `attachScriptHost`, `recordedLibrary`                       |
| `@thrashplay/wishem-workbench-app`                 | private   | minor | The code parts of the workbench                                             |
| `@thrashplay/wishem`, `-command`, `-product-build` | private   | patch | Dependents: the helper files of the digests; the archive holds the new code |

No breaking change of a published package: each package is private. One changeset for each distinct change (tasks), and one combined patch for the dependents.

## The test guide

Run from the root after `pnpm exec turbo run build --filter @thrashplay/wishem-workbench-app...`. `T` is `nodejs/wishem/workbench-app/.e2e-code-guide` (the views need its `node_modules`), with copies: `T/wb` and `T/wbs` (`workbench/model`, `workbench/scripts`), `T/wbv` (`AppBar.tsx` and `AppBar.view.json` of `workbench-app/src/views`), `T/model` and `T/scripts` (`sample-product`), `T/views` (`sample-product/views/react`, with no test file). "`main`:" is the result of a real run on `main` (`design-record.md`). Each other result is the result after the change.

`SEND <json>` is this command in `nodejs/wishem/workbench-app`, with the address of the line `wishem: link at`:

```bash
node --input-type=module -e "import { openLink, webSocketChannel } from '@thrashplay/wishem-hub'; const l = await openLink(await webSocketChannel(new WebSocket(process.argv[1])), [{ id: 'guide', kind: 'input' }]); console.log(Object.keys(l.ports.guide.read()).join(' ')); console.log(JSON.stringify(await l.ports.guide.submit(JSON.parse(process.argv[2])))); l.close()" ws://127.0.0.1:4747/link '<json>'
```

`MARK` is `SEND` of `{"type":"store/set-field","payload":{"component":"c_5d1f8a3e-2b7c-4d90-8e6a-9f4b3c2d1e05","field":"fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62","value":"Wishem"}}`. It sets the title to its own value, changes nothing, and gives a position.

1. `pnpm --filter @thrashplay/wishem-workbench-app start --model T/wb --scripts T/wbs --views T/wbv --product T/model --product-scripts T/scripts --product-views T/views` (absolute paths), and open the page. The page shows the app bar. The first line of `SEND '{"type":"constructs/start","payload":{"construct":"play"}}'` is `bytes update store product-bytes product code product-code constructs`. `main`: no `code` and no `product-code`. The stage counts. After the line `construct play runs`, let `P` be the `seq` of `MARK`.
2. `SEND '{"type":"product-code/set-files","payload":{"files":{"scripts/Evil.ts":"x"}}}'`: `not-permitted`, and no file `Evil.ts`. `main`: `unknown-type`.
3. Change `+ 1` to `+ 10` in `T/scripts/Count.ts`. `wishem: construct play: the scripts are loaded again (version 2): Count`, and the stage counts by 10. Change the text `Count` in `T/views/Count.tsx`: the page shows it. Change `+ 1` to `+ 10` in `T/wbs/AppBar.ts`: `wishem: the scripts are loaded again (version 2): AppBar` (`main`: the same line).
4. Save `T/wbs/AppBar.ts` 20 times in one second with a different number, and then with the syntax error `}` at the end. The line `the scripts cannot be loaded again: AppBar.ts: …`. The file keeps the error. Let `Q` be the `seq` of a second `MARK`.
5. `SEND '{"type":"hub/rewind","payload":{"seq":P}}'`. `diff` of each folder with its source shows no difference. The lines `wishem: wrote …` and `wishem: product: wrote …`, and `construct play: the scripts are loaded again (version 3): Count`. `play` still runs, its count does not go back and advances by 1, the page shows the first text, and a rename of the title adds 1 to `renames`. `main`: `ok`, and each file keeps the edit.
6. `SEND` a rewind to `Q`: the edits of steps 3 and 4 are in the files again, and `play` counts by 10. Then a rewind to `P` again. A position that a rewind passed stays a target, because the record holds the rewind too.
7. Add the field `rate` (number) to the definition file of `Count` by hand, then use it in `Count.ts` and `Count.script.json`, and rewind to the position before both: the definition has no `rate`, both code files have their first bytes, and `play` has no fault.
8. `ln -s /etc/hostname T/scripts/Leak.ts`: one line `is not kept in the state: it is not a regular file`. Replace `Count.ts` with a link, and rewind to `Q`: the link stays, and the line `is not written`. Restore the file.
9. Kill the process of the line `workbench scripts run in the process <pid>`. Edit `AppBar.ts`, rewind to before the edit: the file is restored, and no reload line comes. Stop with Ctrl+C, start again: a rename of the title adds 1.
10. Rewind to a position with a different `Count.ts`, and press Ctrl+C at once: exit code 0, `Count.ts` is the restored text, no process is left, and no file `.*.tmp` is in `T`.

Automated: steps 1 to 6 (no browser) in `src/start.code.guide.test.ts`, steps 7, 8, and 10 in `src/start.code-faults.guide.test.ts`, step 9 in `src/start.code-child.guide.test.ts` (the `start` script as a child process), and the page of steps 3, 5, and 7 in `tests/code.guide.spec.ts`. The hold points are events: `holdCodeWrite` (a promise of the test) and `onCodeSync`, an `applied` event, or a line of the output. The edits are from a different text each time, so each restored value differs from the current value. Node.js 24 and Node.js 26.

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

# Design

## Context

See `proposal.md` for the reason. These names are on `main` (10e34cc1):

- `agent`: `startToolServer` and `TargetFolders` (`src/tool-server.ts`, `src/tools/types.ts`), `createMcpServer` and `TOOL_NAMES` (`src/mcp.ts`), `readCodeFile`, `isCodeName`, `readTargetFolders`, `FolderError` (`src/tools/folders.ts`), `resolveTarget` and `NO_PRODUCT` (`src/tools/target.ts`), the test `system-prompt.test.ts` (the prompt names each tool), `guide-examples.test.ts`.
- `scripts`: `parseScriptSidecar`, `isCustomEventName`, `SCRIPT_EVENTS`, `checkScripts` (the texts of the load), `generateScriptTypes` (`src/script-types.ts`; its `renderScriptTypes` and `describeProblem` are not exported).
- `renderer-react`: `parseSidecar`, `mappedProps`, `newPropMap`, `renderViewTypes`, `generateViewTypes` (`src/view-types.ts`), `collectViews` (the texts of the page).
- `workbench-app`: `startWorkbench` (`scripts/start.ts`) gives the tool server `workbench: { views }` and no scripts folder of the workbench. `scripts/call-tools.ts` sends the calls of a file.
- `workbench-archive`: `resolveDependencies` reads the `dependencies` of each package of the archive. `tests/project.guide.test.ts` is the test with an npm install.

Node.js 26 runs the workbench and CI. A product build does not hold `agent`, so it keeps Node.js 24.

## Goals / Non-Goals

**Goals:**

- A check with no false problem: each script and view of the sample product, of the base workbench, and of the guide passes.
- No text of a check can stop the workbench, and no code of the designer runs.
- `checkCode` is usable by #1015 with no change, before and after #1013.

**Non-Goals:**

- A check of the other files of the folder. The check reports only problems of the checked code and its sidecar.
- A boundary against an agent that avoids the check. `any`, a cast, and `@ts-ignore` stay permitted.
- `Math.random` and `Date.now`. They are type-correct. The guide forbids them.

## Decisions

### D1. The check runs in a child process

`createCodeChecker` starts the code check process at the first check with `fork`:

- File: `new URL('../../dist/check/process.js', import.meta.url)` from `src/check/` and from `dist/check/` (the pattern of `call-sync.ts`). So the tests of `agent` need its build.
- `execArgv`: `--permission`, `--allow-fs-read=*`, `--allow-worker`, `--max-old-space-size=512`. No write, no child process, no network. `--allow-worker` is for the watchdog.
- `env: {}` (on Windows only `SystemRoot`), `cwd` the folder of the package `agent`, `stdio: ['ignore', 'ignore', 'ignore', 'ipc']`, `serialization: 'advanced'`.

A worker thread is not safe: a probe with a thread and `resourceLimits` ended the **whole** process with `FATAL ERROR: Reached heap limit` (see `design-record.md`). "A worker" of #1014 is this process.

The process stays for the next check: a first check takes about 0.5 s and a later one about 0.05 s. It ends after 60 s with no check (`idleMs`), because it holds 150 to 400 MB.

`--allow-fs-read=*` is permitted because the process runs no code of the designer. D4 limits what the checker reads because of the code.

**Watchdog.** A thread in the process (`src/check/watchdog.ts`, with `env: {}`) checks each 500 ms. It kills the process with `SIGKILL` when `process.ppid` changes, or when one check takes more than 3 times the limit (Windows has no change of `ppid`). The main thread posts the start and the end of each check to it before it blocks. An idle process ends on `disconnect`. The reaper of `construct-manager` is not used: `agent` would depend on `construct-manager`.

### D2. The protocol: the parent reads the files

The process never reads the folder of the designer. It asks for files:

1. The parent checks the sizes, the name, and the queue. It lists the sidecars of the folder (for "a second script"), with `texts` over them, and sends `check`.
2. The process posts `started`. It makes the types (D3), parses the code, and collects the relative imports with `ts.preProcessFile` (it gives `import`, `export from`, dynamic `import()`, `import()` types, and `declare module`). It sends `need` with the candidate paths of D4 that it did not ask for. It repeats this for each new file, until no file is missing.
3. The parent answers each `need` with a text, `true` (an asset file that exists, no text), or `null` (no file). A text of `texts` comes first. Else `readCodeFile(root, path)` reads the file: a link out of `root` gives `FolderError`.
4. The process makes the program, and sends `result` or `failed`.

Paths in messages are relative to `root` with `/`. The parent refuses an absolute path and a path with `..` in an answer to `need` (`null`).

The time limit starts when the parent sends `check` and includes the start of the process. At the limit the parent kills the process with `SIGKILL`, waits for its exit, and rejects with the reason `time`. An exit with `SIGABRT` (or the code 134) that the parent did not cause gives `memory`. Each other exit gives `failed`. The next check starts a new process.

Queue: one check runs, at most 4 wait, in their order. 5 times 10 s is less than the 60 s limit of an MCP client. A waiting check of a closed session is removed before its start (`isWanted`).

`close()` rejects the running check and each waiting check with `closed`, kills the process, waits for its exit, and gives the same promise on each call. A `checkCode` after it rejects with `closed`. `ToolServer.close()` closes the checker after `sessions.closeAll()` and before `handler.close()`.

### D3. The types in memory

`scripts` exports `scriptSidecarTypes`, and `renderer-react` exports `viewSidecarTypes` (Interfaces). Each one is the part of the generator for one sidecar: parse, find the definition, make the prop map when `props` is absent, the texts of the problems and warnings, and the text of the file. `generateScriptTypes` and `generateViewTypes` call it, so the texts are equal. A correct refactoring changes no test of the two generators.

The process puts the text at the path of the generated file. The file of that name on the disk is never read. A generated file of a different name is a normal file.

A problem of the sidecar (not JSON, no component type, a reserved name, no definition, a wrong `kind`) is a problem of the result with the file of the sidecar. Then the process gives also the syntax problems of the code, and no type problem. "No definition" is a warning of the generators; the check makes it a problem: `<file>: the component type <ID> has no definition in the <target>`. `checkCode` has no target, so its text ends with `has no definition`.

For a view, an own text: `<name>.view.json: the kind "pixi" is not "react". The check takes React views only.`

### D4. The program and what it can read

Compiler options of both kinds: `target` and `lib` `esnext`, `module: preserve`, `moduleResolution: bundler`, `strict`, `noEmit`, `skipLibCheck`, `types: []`, `verbatimModuleSyntax`, `isolatedModules`, `moduleDetection: force`, `allowImportingTsExtensions`, `resolveJsonModule`, `allowJs` (a helper file can be `.js`). A script adds `erasableSyntaxOnly` and `exactOptionalPropertyTypes` (it finds `through: undefined`, which is a fault). A view adds `jsx: react-jsx` and the libraries `dom` and `dom.iterable`. `nodenext` is not used: in a project with no `package.json`, it takes a `.ts` file as CommonJS.

A script gets one ambient file with `console` (`log`, `info`, `warn`, `error`, `debug`), because the workbench prints the lines of a script. It gets no other global of Node.js or the browser.

The paths are real: `root` is `files.importRoot ?? files.folder`, and the code is at `<folder>/<Name>.ts` or `.tsx`, in memory. The host gives:

- a file of the answers of the parent, the code, the generated file, the probe (D5), and the ambient files;
- a file of the `lib` folder of TypeScript;
- a file below the real folder of a package that the resolution of a **trusted** file reached.

Each other path does not exist for the host. A **checked file** is a file of `folder`. A **trusted file** is each other file (a package, or a file of `importRoot` out of `folder`).

Resolution (`resolveModuleNameLiterals`):

| From         | Specifier                           | Result                                                                                                          |
| ------------ | ----------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| checked file | relative, below `root`              | the first candidate that exists, see below                                                                      |
| checked file | relative out of `root`, or absolute | not resolved, and a problem (D6)                                                                                |
| checked file | a permitted package of the kind     | `ts.resolveModuleName` as if from the package `agent`, so a project with no `node_modules` works                |
| checked file | each other text                     | not resolved, and a problem (D6)                                                                                |
| `importRoot` | relative                            | as for a checked file                                                                                           |
| trusted file | a package                           | `ts.resolveModuleName` from the real file. A package that is not found gives `any` in code that is not reported |

Candidates of `./x.js`: `x.ts`, `x.tsx`, `x.js`. Of `./x.jsx`: `x.tsx`. Of `./x.ts`, `./x.tsx`, `./x.json`: the file. Of `./x` with no extension: `x.ts`, `x.tsx`, `x/index.ts`, `x/index.tsx`. Of `.css`, `.svg`, `.png`, `.jpg`, `.jpeg`, `.gif`, `.webp`, `.avif`, `.woff`, `.woff2` (views only): an asset. An ambient file gives each of these endings a module with a default export `string` (`Readonly<Record<string, string>>` for `.module.css`), and an asset that the parent does not find is a problem (`TS2307` text of its own: `The file "./a.css" does not exist.`).

Permitted packages: a script `@thrashplay/wishem-scripts`; a view `react`, `react/jsx-runtime`, `react-dom`, `@thrashplay/wishem-renderer-react`.

`importRoot` is for the views of the workbench page: `AppBar.tsx` imports `../components/AppBar.js`. `start.ts` sets it only for the default views folder (`src/views` with `src`). The other folders have none.

The process keeps the source files of `lib` and of the packages, and the last program of each kind as `oldProgram`.

### D5. The default export

A probe file in memory next to the code checks the default export. Its problem counts only when the code file has no problem. The problem gets the position of the `export default` statement.

Script (`Known` is the union of `SCRIPT_EVENTS`):

```ts
import code from './Color.ts'
import type { Handlers, Props } from './Color.script.gen.ts'
import type { Script } from '@thrashplay/wishem-scripts'
type Custom = Exclude<keyof typeof code & string, Known>
type Accepted = typeof code extends Script<Props, Custom> ? Script<Props, Custom> : Handlers<Custom>
export const check = code satisfies Accepted
```

`Script<Props, Custom>` is accepted because the guide teaches `Script<Props>`, whose third parameter differs from `Handlers`.

View:

```ts
type Same<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false
type Declared =
  typeof View extends ComponentType<infer P> ?
    P extends { readonly wishem: infer W } ?
      W
    : never
  : never
type Wishem =
  Same<Declared, ViewTools> extends true ? ViewTools
  : Same<Declared, ViewTools<Record<string, never>>> extends true ? Declared
  : Props['wishem']
export const check: ComponentType<Omit<Props, 'wishem'> & { readonly wishem: Wishem }> = View
```

The plain form `ComponentType<Props>` refuses each view of the sample product, because `ViewTools<Values>` does not go into `ViewTools`. The probe of this form passes them and the guide, and refuses a wrong `Values` (`design-record.md`).

Rules on the type of the default export, with the checker, before the probe. Each one stops the probe:

- Script: no default export; a type with a call signature; an array; not an object: `<Name>.ts: the default export is not an object of handlers`. A property whose type has no call signature: `<Name>.ts: the handler "start" is not a function`. A name that is not an event and not a custom name: the text of `checkScripts`. An own property (`SymbolFlags.Property`, not a method) of an object in the result type of a handler that is not in the prop map and is not `through`: `The handler "start" returns the prop "colour", which the prop map of <Name>.script.json does not hold.` A result type with an index signature is not checked.
- View: no default export, or a type with `$$typeof` (`memo`, `forwardRef`): `<name>.tsx: the default export is not a function. memo and forwardRef give an object.`

### D6. The rules on imports and directives

The process finds these in the checked code only. Each one is a problem with a position and no `code`:

- A package that is not permitted. Script: `The module "node:fs" cannot be imported. A script imports only files of its folder and types of @thrashplay/wishem-scripts.` View: `... A view imports only react, react-dom, files of its folder, and types of @thrashplay/wishem-renderer-react.` The diagnostics `TS2307`, `TS2591`, and `TS2882` of the same specifier are dropped.
- A value import or a value re-export of `@thrashplay/wishem-scripts` or `@thrashplay/wishem-renderer-react`: `Import only types of "<package>": use import type.`
- A relative path out of `root`, or an absolute path: `The file "<path>" is out of the folder.`
- Script, a value import (also `export ... from` and a dynamic `import()`) of a file of the folder: the path must name the file that Node.js loads. `./colors.js` or `./colors` where `colors.ts` exists and the named file does not: `Node.js does not load "./colors.js". Use the path "./colors.ts".` A `.tsx` file: `Node.js does not load "./x.tsx".` A `.json` file with no `with { type: 'json' }`: `Node.js loads "./table.json" only with { type: 'json' }.`
- `/// <reference path>`, `types`, or `lib`: `A reference directive is not permitted.` The program is made with no resolution of it: the host does not know the path.
- `// @ts-nocheck`: `@ts-nocheck is not permitted.`
- A second script or React view of one component type: `A.script.json and B.script.json have the same component type <ID>`, with the names in their order, and the file of the checked sidecar.

A dynamic `import()` with an argument that is not a text has the type `Promise<any>`. It loads nothing in a check.

### D7. The problems of the result

The order: the sidecar, the rules of D6, the syntax, the types, the default export. Syntax problems stop the types and the default export. Two problems with the same position and message are one. A message is `flattenDiagnosticMessageText` with `\n`, cut at 1000 characters. The text of `root` with a separator is removed from a message, and each other absolute path of a file is cut to the part after the last `node_modules/`, or to its base name. `problems` holds the first 50. `more` is the number of the others.

### D8. The tools

`src/tools/check-code.ts` gives `checkScript` and `checkView`. The order of the checks: the name, `NO_PRODUCT`, the folder (`The workbench has no scripts folder.`), the sizes, the sidecar. The argument `sidecar` is an object `{ componentType, props? }`; the tool adds `kind: 'react'` for a view and gives its JSON to `checkCode`. With no argument, the tool reads the sidecar file with `readCodeFile`. `definitions` come from the model of the target at the time of the call. The tools are `readOnlyHint: true`.

A `CodeCheckError` becomes an error result with its message. After the check, a closed session gives `The wish session is closed.`

### D9. The scripts of the workbench

`start.ts` gives `workbench: { views, scripts?, viewsImportRoot? }`. Today the tool server has no scripts folder of the workbench, so `checkScript` of that target could not work. `readScript`, `query`, and the warnings of a removal then also see the workbench scripts. This is a read of one more folder by the workbench process. The process still loads no script.

### D10. The dependencies

`agent` gets in `dependencies`: `typescript` (`catalog:`, 6.0.3), `@types/react` (`^19.2.6`), `@types/react-dom` (`^19.2.4`), and `@thrashplay/wishem-renderer-react`. The same entries leave its `devDependencies`. `react-dom` is in because the page and the product build give it to a view (`dedupe`).

repo-kit writes `typescript` into the `devDependencies` of each package (feature `typescript`). The entry `'@thrashplay/wishem-agent': rules: typescript: false` of `.repo-kit.yml` stops that, with the reason in a comment. The tsconfig files and the other entries stay as they are.

Size and license of an install: `typescript` 24 MB, Apache-2.0; `csstype` (of `@types/react`) 1.3 MB, MIT; `@types/react` and `@types/react-dom` 0.5 MB, MIT. The archive holds no third-party package, so npm installs them with their licenses. There is no problem with size or license. The main thread of the workbench never imports `typescript`.

## Interfaces

`@thrashplay/wishem-agent` (`src/check/checker.ts`, exported by the index):

```ts
export type CodeKind = 'script' | 'view'

export interface CodeFiles {
  /** The absolute path of the scripts folder or the views folder. */
  readonly folder: string
  /** A folder around `folder` whose files a view can import. Default: `folder`. */
  readonly importRoot?: string
  /** Texts that replace files, by the path in `folder` with `/`. `null`: the file does not exist. */
  readonly texts?: Readonly<Record<string, string | null>>
}

export interface CodeProblem {
  /** For example `Color.ts` or `Color.script.json`. */
  readonly file: string
  readonly message: string
  /** From 1. */
  readonly line?: number
  readonly column?: number
  /** For example `TS2322`. */
  readonly code?: string
}

export interface CodeCheck {
  /** Empty: the code passes. At most 50. */
  readonly problems: readonly CodeProblem[]
  /** The number of the problems that `problems` does not hold. */
  readonly more: number
  /** The warnings of the generator. */
  readonly warnings: readonly string[]
  /** The prop map. No value: the sidecar gives no types. */
  readonly props?: PropMap
  /** The text of the generated file. */
  readonly types?: string
}

export type CodeCheckReason = 'time' | 'memory' | 'size' | 'files' | 'busy' | 'closed' | 'failed'
export class CodeCheckError extends Error {
  readonly reason: CodeCheckReason
}

export interface CodeChecker {
  /** `sidecar` is the text of the sidecar file. Rejects with a `CodeCheckError`. */
  checkCode(
    kind: CodeKind,
    name: string,
    code: string,
    sidecar: string,
    definitions: readonly ComponentTypeDefinition[],
    files: CodeFiles,
    /** Called before a waiting check starts. `false`: the check rejects with `closed`. */
    options?: { readonly isWanted?: () => boolean },
  ): Promise<CodeCheck>
  close(): Promise<void>
}

export interface CodeCheckerOptions {
  /** Default 10000. */
  timeoutMs?: number
  /** Default 512. */
  memoryMb?: number
  /** Default 60000. */
  idleMs?: number
  /** For tests: called with the process ID when the process starts a check. */
  onStarted?: (pid: number) => void
}

export const createCodeChecker: (options?: CodeCheckerOptions) => CodeChecker
```

`ToolContext.checker: CodeChecker`, and `ToolServerOptions.checker?: CodeCheckerOptions` (for tests). `TargetFolders.viewsImportRoot?: string`. #1015 calls `context.checker.checkCode(...)` and writes only when `problems` is empty. It gives `texts` from the state of #1013. The `name` must match `isCodeName`: else `failed`.

`scripts` (`./script-types`) and `renderer-react` (`./view-types`):

```ts
export interface SidecarTypes {
  /** No value: an error, or no definition. */
  readonly text?: string
  readonly props?: PropMap
  /** True: the sidecar had no `props`, and `props` comes from the labels. */
  readonly isNewMap: boolean
  readonly componentType?: Id
  readonly errors: readonly string[]
  readonly warnings: readonly string[]
}
export const scriptSidecarTypes: (
  file: string,
  text: string,
  definitions: readonly ComponentTypeDefinition[],
  command: string,
) => SidecarTypes
export const viewSidecarTypes: (
  file: string,
  text: string,
  definitions: readonly ComponentTypeDefinition[],
  command: string,
) => SidecarTypes & { readonly kind?: string }
```

The header of `types` names the command `checkScript` or `checkView`. No file holds it.

Messages of the process:

```ts
type ToProcess =
  | { kind: 'check'; id: number; request: CodeRequest }
  | { kind: 'files'; id: number; files: Record<string, string | true | null> }
type FromProcess =
  | { kind: 'started'; id: number }
  | { kind: 'need'; id: number; paths: string[] }
  | { kind: 'result'; id: number; check: CodeCheck }
  | { kind: 'failed'; id: number; message: string }
interface CodeRequest {
  kind: CodeKind
  name: string
  code: string
  sidecar: string
  definitions: readonly ComponentTypeDefinition[]
  folder: string
  root: string
  others: readonly { name: string; componentType: Id }[]
}
```

```mermaid
classDiagram
  CodeChecker --> CodeCheck : gives
  CodeChecker --> CodeFiles : reads
  CodeCheck "1" --> "0..50" CodeProblem
  CodeChecker --> CodeCheckError : rejects with
  ToolContext --> CodeChecker
```

`CodeChecker`, `CodeCheck`, `CodeProblem`, `CodeFiles`, and `CodeCheckError` are new. `ToolContext` is changed. No entity has a lifecycle that changes, and no persisted data changes.

## The flow

```mermaid
sequenceDiagram
  participant A as MCP client
  participant T as Tool server
  participant P as Code check process
  participant F as Scripts folder
  A->>T: checkScript
  T->>F: the sidecar file, the list of sidecars
  T->>P: fork at the first check, then check
  P-->>T: started
  P-->>T: need colors.ts
  T->>F: colors.ts, only in the folder
  T->>P: files
  alt it ends
    P-->>T: result
    T-->>A: passes, problems, props, types
  else 10 seconds
    T->>P: SIGKILL
    T-->>A: error result (time)
  else out of memory
    P-->>T: exit SIGABRT
    T-->>A: error result (memory)
  end
```

## Failure Modes

Each operation is a read. It is idempotent, so a second call is safe.

| Failure                                                    | Behavior and recovery                                                                                                                                                                               |
| ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The types do not end                                       | `SIGKILL` at 10 s, reason `time`: `The check did not end in 10 seconds, so it was stopped. Nothing changed. Make the types of the code simpler, and check again.` The next check starts a process   |
| Out of memory                                              | `SIGABRT`, reason `memory`: `The check needed more than 512 MB of memory, so it was stopped. Nothing changed. Make the code or its types smaller, and check again.` The next check starts a process |
| A fault of TypeScript, such as a stack overflow            | `failed`: `The check failed: <message>`. The process stays                                                                                                                                          |
| The process ends for a different reason, or does not start | `failed`: `The check process ended (<code or signal>). Check again.` or `The check process cannot start: <message>`                                                                                 |
| Code or sidecar too large                                  | `size`: `The code has 262145 bytes. The limit is 262144 bytes.` (`The sidecar …`)                                                                                                                   |
| Too many or too large files                                | `files`: `The code imports more than 200 files.`, `The file x.ts has more than 262144 bytes.`, `The files that the code imports have more than 4194304 bytes.`                                      |
| A link out of the folder, a file that cannot be read       | `files`: the text of `FolderError`                                                                                                                                                                  |
| More than 5 checks                                         | `busy`: `5 checks run or wait. Wait for their results, and check again.`                                                                                                                            |
| The session closes during a check                          | The check continues to its end. The call gives `The wish session is closed.` A waiting check does not start                                                                                         |
| The tool server closes                                     | `closed`: `The tool server is closing.` The process is gone before the close ends                                                                                                                   |
| `SIGKILL` of the workbench                                 | An idle process ends on `disconnect`. A busy one ends by the watchdog                                                                                                                               |
| A file or the definitions change during a check            | The check has the text of one read and the definitions of the call. Check again                                                                                                                     |

## Security

- The check compiles, and it never evaluates, imports, or transforms code of the designer. It reads no `tsconfig.json` and no plugin.
- A diagnostic can show text of a file that TypeScript reads. So code reaches only `root` and the type packages: the parent reads the files with the link check of `readCodeFile`, the resolver refuses each other specifier, the host gives no other path, and messages hold no absolute path.
- The process has no write, no child process, no network, and no environment. The token of a session is not in it. `--allow-worker` weakens the permission model (Node.js prints a warning). It is accepted: only code of Wishem and TypeScript runs.
- The limits of D1 and D2 bound the time, the memory, and the number of processes to one.
- The check itself sends no input, so the link and a page cannot reach it. Only a client with a token calls it.

## The container diagram

New: the code check process (package `agent`, `src/check/process.ts`), the relationship "Starts, stops, and sends code [child process, IPC]" from the workbench process to it, and "Reads [file system]" from the workbench process to the workbench scripts folder. Nothing moves or goes. The table rows of the workbench process, the workbench scripts folder, and the new process change, also the count of containers in the texts (twenty-eight becomes twenty-nine).

```mermaid
flowchart LR
  designer((Designer))
  enduser((End user))
  subgraph wishem[Wishem]
    page[Page]
    wbp[Workbench process]
    ccp[Code check process]
    pcp[Product construct process]
    reaper[Reaper]
    check[Check process]
    wsp[Workbench script process]
    cmd[Wishem command process]
    model[(Model folder)]
    product[(Product model folder)]
    bytes[(Hidden byte stores)]
    scripts[(Product scripts folder)]
    wscripts[(Workbench scripts folder)]
    rpage[React page]
    rserver[React page server]
    sample[Sample construct process]
    pixip[PixiJS process]
    pixipage[PixiJS page]
    godotapp[Godot application]
    runner[Godot runner]
    export[Godot export]
    build[(Product build)]
    ppage[Product page]
    cproc[Construct process]
    breaper[Reaper of a build]
    pproc[Product process]
    bgodot[Godot app of a build]
    writer[Archive writer]
    archive[(Workbench archive)]
  end
  designer -->|Looks at| page & rpage & pixipage
  designer -->|Starts and stops| wbp & cmd & rserver & sample & pixip & runner
  designer -->|Edits files| model & product & scripts & wscripts
  designer -->|Installs| archive
  page -->|Code and bytes, links| wbp
  wbp -->|Starts, stops, and sends code - child process, IPC| ccp
  wbp -->|Reads - file system| wscripts
  wbp -->|Reads - file system| scripts
  wbp -->|Starts, stops, reaches the hub, gives bytes, passes links| pcp
  wbp & cmd -->|Reads, watches, and writes| model & product
  wbp & cmd -->|Reads and writes| bytes
  wbp & cmd -->|Starts| check & reaper
  wbp -->|Starts, stops, and calls the handlers| wsp
  reaper -->|Kills| pcp & check & wsp
  pcp -->|Reads and watches| scripts
  check & cmd -->|Reads| scripts
  wsp -->|Reads and watches| wscripts
  cmd -->|Starts, stops, reaches the hub, gives bytes| pcp
  cmd -->|Writes| build
  cmd -->|Starts| export
  rpage -->|Code, bytes, link| rserver
  rserver & pixip -->|Passes the link and bytes| sample
  pixipage -->|Code, bytes, link| pixip
  sample -->|Reads| product
  runner -->|Starts, copies screenshots| godotapp
  godotapp -->|Link| runner
  runner -->|Carries the link| sample
  enduser -->|Runs| pproc
  enduser -->|Looks at| ppage & bgodot
  pproc -->|Starts| cproc & bgodot & breaper
  breaper -->|Kills| cproc
  cproc -->|Reads| build
  ppage -->|Code, bytes, link| cproc
  bgodot -->|Link| cproc
  writer -->|Writes| archive
  writer -->|Starts| cmd
```

The component diagram of the workbench process gets the code check process outside the boundary and the relationship from the tool server. `render.mjs` also writes the package view: `agent` to `renderer-react` (both in layer 3, no cycle).

## Examples

Success:

```json
{
  "target": "product",
  "name": "Color",
  "code": "import type { Handlers } from './Color.script.gen.js'\n\nexport default {\n  'time/advance': (_props, { event }) => ({ color: event.ticks % 2 === 0 ? '#1d4ed8' : '#b91c1c' }),\n} satisfies Handlers\n"
}
```

```json
{
  "passes": true,
  "problems": [],
  "more": 0,
  "warnings": [],
  "props": { "color": "fld_694d6cb2-97e8-444e-961e-aa76744837fb" },
  "types": "// Generated from Color.script.json …"
}
```

Problems, with `isError` false (the code of the handler is `() => ({ color: 1 })`):

```json
{
  "passes": false,
  "problems": [
    {
      "file": "Color.ts",
      "line": 4,
      "column": 3,
      "code": "TS2322",
      "message": "Type '() => { color: number; }' is not assignable to type 'Handler<Props, …>'.\n  Type '{ color: number; }' is not assignable to type 'void | (Partial<Props> & …"
    }
  ],
  "more": 0,
  "warnings": [],
  "props": { "color": "fld_694d6cb2-97e8-444e-961e-aa76744837fb" },
  "types": "…"
}
```

Error result: `isError: true`, text `The check did not end in 10 seconds, so it was stopped. Nothing changed. Make the types of the code simpler, and check again.`

## The test guide

On `main`, a real run gave for `readScript` of the target `workbench`: `error: The workbench has no scripts folder.`, and for `checkScript`: `error: Tool checkScript not found`. The results below are the results after the change. Run each step from the root, after `pnpm exec turbo run build --filter @thrashplay/wishem-workbench-app...`. `T` is a new folder with copies: `cp -r nodejs/wishem/sample-product/{model,scripts,views} T/`, `cp -r nodejs/wishem/workbench/model T/wb`, `cp -r nodejs/wishem/workbench/scripts T/wbs`.

1. `node nodejs/wishem/workbench-app/scripts/call-tools.ts --model T/wb --scripts T/wbs --product T/model --product-scripts T/scripts --product-views T/views/react --no-view-types --port 0 --hub-port 0 --calls nodejs/wishem/workbench-app/tests/fixtures/check-calls.json`. The file holds the calls of the next steps. Result: the lines `wishem: call <n> <tool>: …` in order, and `wishem: the calls are done`.
2. `readScript` `workbench` `AppBar`: `ok`, with the code. `checkScript` `workbench` `AppBar` with that code (`$<n>.code`): `"passes":true`.
3. `readView` and `checkView` `workbench` `AppBar`, and `product` `ClearColor`, `Count`, `Sprite`: each `"passes":true`.
4. `checkScript` `product` `Color` with `() => ({ color: 1 })`: `"passes":false`, `Color.ts`, `TS2322`.
5. `addField` `rate` (number) to `Color`, then `checkScript` `Color` with a sidecar that maps `rate` to `$<n>.field` and code that uses it: `"passes":true`. The same code with no `sidecar`: `"passes":false` and a problem for `rate`.
6. `checkScript` with `import '../../secret.ts'`: a problem, `"passes":false`. `checkScript` with a top level that writes `T/ran.txt` with `process.getBuiltinModule('node:fs')`: a problem, and `T/ran.txt` does not exist.
7. `checkScript` with the types that do not end (`design-record.md`, case `union`): after about 10 s `error: The check did not end in 10 seconds…`. Then step 4 again: its result. `ps` shows one process `dist/check/process.js`.
8. `git diff --no-index` of `T/scripts`, `T/views` and the sample: no difference. `state.json` and the definitions of `T/model` differ only by `rate`.
9. While the command runs, edit `T/scripts/Color.ts` by hand to code with a type error. Start again with a calls file of `readScript` and `checkScript` with `$1.code`: the problem of the hand edit.
10. Send `SIGINT`: the command ends with exit code 0, and no process `dist/check/process.js` remains. Start it again with step 7 as the only call, and send `SIGKILL` during the check: at most 2 s later no process remains.
11. Installed: write the archive, install it outside the repository, `wishem new my-game`, and run the check of the installed `@thrashplay/wishem-agent` for `my-game/product/views/react` and `my-game/product/scripts`: a correct view and script pass; a wrong one gives `TS2322`. `du -sh` of the install before and after: about 26 MB more.

Automated: steps 1 to 10 in `start.check.guide.test.ts` and `checker.process.test.ts`, step 11 in `project.guide.test.ts`. Real processes, Node.js 26. The hold point of step 10 is the event `started` (`onStarted`), in a child script that prints the process ID when it arrives. No test uses a delay as a hold point.

## Package Impact

All packages are private. No published package changes.

| Package                             | Bump  | Why                                                                                      |
| ----------------------------------- | ----- | ---------------------------------------------------------------------------------------- |
| `@thrashplay/wishem-agent`          | minor | `createCodeChecker`, `checkScript`, `checkView`, the guide, the prompt, the dependencies |
| `@thrashplay/wishem-scripts`        | minor | `scriptSidecarTypes`                                                                     |
| `@thrashplay/wishem-renderer-react` | minor | `viewSidecarTypes`                                                                       |
| `@thrashplay/wishem-workbench-app`  | minor | The tool server gets the scripts folder of the workbench and the import root             |
| `@thrashplay/wishem`                | minor | The installed workbench can check code                                                   |

## Issues of the same files

- #900 (branch `900-import-images`): changes `start.ts`, `render.mjs`, the images, and the requirements of the container diagram and the component diagram. This change modifies a different requirement and adds one. The second one to merge runs `render.mjs` again and adds its texts by hand.
- #1037 (PR #1055, a Bug): changes the guide `script-api`, `scripts/src/types.ts` (a comment), and `read-sources.ts`. The check does not load a script, so no behavior meets. Keep both texts of the guide.
- #1013: no interface is needed. It adds the part of the code. `files.texts` takes it. #1013 also changes `start.ts` and the README of `workbench-app`.
- #1015: uses `checkCode` and changes the tools, the guide, and the prompt after this change.
- Bugs: #979 (a message of the load; the check has a text of its own for that fault, and #979 stays), #943 (the same container diagram; not corrected; the new arrow crosses no label), #941 and #1044 (a rewind; not touched), #1039, #1032, #1034, #1007 (not touched).

## Risks / Trade-offs

- [The check is stricter than a hand edit: `exactOptionalPropertyTypes`, the import rules] → Each rule is a fault of the load or a documented rule of the guide. The sample, the base workbench, and the guide pass, with a test.
- [`@types/react` has a wide range, and the workbench can have a newer React] → The archive has exact versions, and CI has the lock file.
- [A check of views takes 150 to 400 MB] → One process, 60 s idle.
- [The dist types of a package change while the workbench of a checkout runs] → The process keeps the old ones until it ends (60 s idle).
- [A second copy of a rule of Node.js in D6] → The tests load each accepted and refused form with `loadScripts` and compare.

## Migration Plan

No data and no option changes. A rollback removes the two tools and the dependencies.

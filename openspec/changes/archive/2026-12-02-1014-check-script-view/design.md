# Design

## Context

See `proposal.md` for the reason. These names are on `main` (6e04b523):

- `agent`: `startToolServer` and `TargetFolders` (`src/tool-server.ts`, `src/tools/types.ts`), `createMcpServer` and `TOOL_NAMES` (`src/mcp.ts`), `readCodeFile`, `isCodeName`, `readTargetFolders`, `FolderError` (`src/tools/folders.ts`), `resolveTarget` and `NO_PRODUCT` (`src/tools/target.ts`), the test `system-prompt.test.ts` (the prompt names each tool), `guide-examples.test.ts`.
- `scripts`: `parseScriptSidecar`, `isCustomEventName`, `SCRIPT_EVENTS`, `checkScripts` (the texts of the load. Its text `the default export cannot be read` is for a read that throws at run time; the check runs no code, so it has no such problem), `generateScriptTypes` (`src/script-types.ts`; its `renderScriptTypes` and `describeProblem` are not exported).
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

### D1. The check runs in a worker thread of a child process

`createCodeChecker` starts the code check process at the first check with `fork`. The process has two threads:

- **The main thread** (`src/check/process.ts`) owns the IPC, the worker, and the time limit. It never imports `typescript` and never blocks.
- **The worker thread** (`src/check/worker.ts`) runs the check. It starts at the first check, and at a check when no worker exists.

The start of the process:

- File: `new URL('../../dist/check/process.js', import.meta.url)` from `src/check/` and from `dist/check/` (the pattern of `call-sync.ts`). So the tests of `agent` need its build. Its arguments are `memoryMb` and `timeoutMs`. It starts `./worker.js` next to it.
- `execArgv`: `--permission`, `--allow-fs-read=*`, `--allow-worker`. The permissions are also those of the worker: no write, no child process, and, on Node.js 25 and later, no network. The workbench needs Node.js 26. On Node.js 24 the process can use the network.
- `env: {}` (on Windows only `SystemRoot`), `stdio: ['ignore', 'ignore', 'ignore', 'ipc']`, `serialization: 'advanced'`.
- `cwd`: `parse(process.execPath).root`, the root of the file system. A core file of a process goes to its `cwd`, and a normal user cannot write there. It is never a folder of a package or of a project.

The worker: `new Worker(url, { env: {}, resourceLimits: { maxOldGenerationSizeMb: memoryMb } })`. The limit is a limit of the JavaScript heap, not of the process.

The main thread:

- Adds the listener of `disconnect`, and then reads `process.connected`. At `disconnect`, or when it is not connected, it sends `SIGKILL` to its own process. So a death of the parent ends an idle and a busy process on each system, and also a process that starts at that time.
- Passes `check` and `files` to the worker, and the messages of the worker to the parent.
- At the event `error` of the worker with `ERR_WORKER_OUT_OF_MEMORY` sends `limit` with `memory`. Each other `error` or `exit` of the worker gives `failed`, and the next check starts a new worker.
- Starts a timer of `timeoutMs` at each `check`. At its end it sends `limit` with `time`, and calls `terminate()`. So a parent that is busy or stopped leaves no check that runs.

The parent ends the process with `SIGKILL` at the message `limit`, and at its own timer (D2). Node.js can abort the whole process near the limit of a worker (`FATAL ERROR: Reached heap limit`, `design-record.md`). That is the reason for the child process: the abort ends only the process of the check. The parent takes `SIGABRT` as `memory`. "A worker" of #1014 is this process with its thread.

The process stays for the next check: a first check takes about 0.5 s and a later one about 0.05 s. It ends after 60 s with no check (`idleMs`), because it holds 150 to 400 MB. The parent has this timer. At its end the parent first sets its process to none, and then sends `SIGKILL`. A check that arrives then starts a new process.

`--allow-fs-read=*` is permitted because the process runs no code of the designer. D4 limits what the checker reads because of the code.

### D2. The protocol: the parent reads the files

The process never reads the folder of the designer. It asks for files:

1. The parent checks the sizes, the name, and the queue. It lists the sidecars of the folder (for "a second script", D6), with `texts` over them, and sends `check`.
2. The worker sends `started`. It makes the types (D3), parses the code, and collects the relative imports with `ts.preProcessFile` (it gives `import`, `export from`, dynamic `import()`, `import()` types, and `declare module`). It sends `need` with the candidate paths of D4 that it did not ask for. It repeats this for each new file, until no file is missing.
3. The parent answers each `need` with a text, `true` (an asset file that exists, no text), or `null` (no file). A text of `texts` comes first. Else `readCodeFile(root, path, limit)` reads the file: a link out of `root` gives `FolderError`.
4. The worker makes the program, and sends `result` or `failed`.

The order of the sources: the arguments `code` and `sidecar`, then `texts`, then the disk. An entry of `texts` for the code file or for the sidecar of `name` has no effect. An entry for the generated file of `name` has no effect (D3). A `folder` that does not exist is an empty folder: each file of it is absent, and it has no sidecar. A folder that exists and cannot be read gives `files`. An error `files` after the send of `check` kills the process, as a limit does.

`readCodeFile` gets the optional `limit` (bytes). With it, it calls `stat` for the real path before the read: a path that is not a regular file gives `FolderError` (`The file x.ts is not a regular file.`), and a larger file gives a `FileLimitError` with no read. The files have the limit of 256 KiB, and the sidecars (the list, and the own sidecar of a tool) 64 KiB.

Paths in messages are relative to `root` with `/`. The parent refuses an absolute path and a path with `..` in an answer to `need` (`null`).

The time limit of the parent starts when the parent sends `check` and includes the start of the process. At the limit, and at a message `limit`, the parent kills the process with `SIGKILL`, waits for its exit, and rejects with the reason. An exit with `SIGABRT` (or the code 134) that the parent did not cause gives `memory`. Each other exit gives `failed`. The next check starts a new process.

Queue: one check runs, at most 4 wait, in their order. 5 times 10 s is less than the 60 s limit of an MCP client. A waiting check of a closed session is removed before its start (`isWanted`).

`close()` rejects the running check and each waiting check with `closed`, kills the process, waits for the exit of each process that it started, and gives the same promise on each call. A `checkCode` after it rejects with `closed`. `ToolServer.close()` closes the checker after `sessions.closeAll()` and before `handler.close()`, with `try` and `finally`, so a rejection leaves no open port.

### D3. The types in memory

`scripts` exports `scriptSidecarTypes`, and `renderer-react` exports `viewSidecarTypes` (Interfaces). Each one is the part of the generator for one sidecar: parse, find the definition, make the prop map when `props` is absent, the texts of the problems and warnings, and the text of the file. `generateScriptTypes` and `generateViewTypes` call it, so the texts are equal. A correct refactoring changes no test of the two generators.

The process puts the text at the path of the generated file. The file of that name on the disk is never read. A generated file of a different name is a normal file.

A problem of the sidecar (not JSON, no component type, a reserved name, no definition, a wrong `kind`) is a problem of the result with the file of the sidecar. Then the process gives also the syntax problems of the code, and no type problem. With no definition, `hasDefinition` is false, `props` has no value, and the two functions give no warning for it: each generator adds its own warning of today. `viewSidecarTypes` then gives the text of the file that the generator writes, and `scriptSidecarTypes` gives no text. The check tests `hasDefinition` and gives the problem `<file>: the component type <ID> has no definition`, and no text.

For a view, an own text: `<name>.view.json: the kind "pixi" is not "react". The check takes React views only.`

### D4. The program and what it can read

Compiler options of both kinds: `target` and `lib` `esnext`, `module: preserve`, `moduleResolution: bundler`, `strict`, `noEmit`, `skipLibCheck`, `types: []`, `verbatimModuleSyntax`, `isolatedModules`, `moduleDetection: force`, `allowImportingTsExtensions`, `resolveJsonModule`, `allowJs` (a helper file can be `.js`). A script adds `erasableSyntaxOnly` and `exactOptionalPropertyTypes` (it finds `through: undefined`, which is a fault). A view adds `jsx: react-jsx` and the libraries `dom` and `dom.iterable`. `nodenext` is not used: in a project with no `package.json`, it takes a `.ts` file as CommonJS.

A script gets one ambient file with `console` (`log`, `info`, `warn`, `error`, `debug`), because the workbench prints the lines of a script. It gets no other global of Node.js or the browser.

The paths are real: `root` is `files.importRoot ?? files.folder`, and the code is at `<folder>/<Name>.ts` or `.tsx`, in memory. The host gives:

- a file of the answers of the parent, the code, the generated file, the probe (D5), and the ambient files;
- a file of the `lib` folder of TypeScript;
- a file below the real folder of a package that the resolution of a **trusted** file reached.

Each other path does not exist for the host. A **checked file** is a file of `folder`. A **trusted file** is each other file (a package, or a file of `importRoot` out of `folder`).

`ts.resolveModuleName` for a package gets a host of its own with the real file system, because it reads the `package.json` files and the `node_modules` folders of the parents. It is never called for a specifier of a checked file that is not permitted.

Resolution (`resolveModuleNameLiterals`). A problem of D6 is for the checked code. In a different checked file the specifier is only not resolved:

| From         | Specifier                           | Result                                                                                                          |
| ------------ | ----------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| checked file | relative, below `root`              | the first candidate that exists, see below                                                                      |
| checked file | relative out of `root`, or absolute | not resolved, and a problem (D6)                                                                                |
| checked file | a permitted package of the kind     | `ts.resolveModuleName` as if from the package `agent`, so a project with no `node_modules` works                |
| checked file | each other text                     | not resolved, and a problem (D6)                                                                                |
| `importRoot` | relative                            | as for a checked file                                                                                           |
| trusted file | relative, of a package              | `ts.resolveModuleName`, below the real folder of its package. Also its reference directives                     |
| trusted file | a package                           | `ts.resolveModuleName` from the real file. A package that is not found gives `any` in code that is not reported |

Candidates of `./x.js`: `x.ts`, `x.tsx`, `x.js`. Of `./x.jsx`: `x.tsx`. Of `./x.ts`, `./x.tsx`, `./x.mts`, `./x.mjs`, `./x.json`: the file. Of `./x` with no extension, or with an extension that this list does not have (`./Color.script.gen`): `x.ts`, `x.tsx`, `x/index.ts`, `x/index.tsx`. Of `.css`, `.svg`, `.png`, `.jpg`, `.jpeg`, `.gif`, `.webp`, `.avif`, `.woff`, `.woff2` (views only): an asset. An ambient file gives each of these endings a module with a default export `string` (`Readonly<Record<string, string>>` for `.module.css`), and an asset that the parent does not find is a problem (`TS2307` text of its own: `The file "./a.css" does not exist.`).

Permitted packages: a script `@thrashplay/wishem-scripts`; a view `react`, `react/jsx-runtime`, `react-dom`, `@thrashplay/wishem-renderer-react`.

`importRoot` is for the views of the workbench page: `AppBar.tsx` imports `../components/AppBar.js`. `start.ts` sets it only for the default views folder (`src/views` with `src`). The other folders have none.

The worker keeps the source files of `lib` and of the packages, and the last program of each kind as `oldProgram`. `hasInvalidatedResolutions` gives `true`, so a helper file that appears or goes between two checks is found.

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
type Adapted =
  typeof View extends abstract new (props: infer P) => { render(): infer N } ? (props: P) => N : typeof View
declare const adapted: Adapted
export const check: ComponentType<Omit<Props, 'wishem'> & { readonly wishem: Wishem }> = adapted
```

The plain form `ComponentType<Props>` refuses each view of the sample product, because `ViewTools<Values>` does not go into `ViewTools`. The probe of this form passes them and the guide, and refuses a wrong `Values`. A class component counts as the function of its props. An optional prop `wishem` is refused, for a class and for a function.

Rules on the type of the default export, with the checker, before the probe. Each one stops the probe:

- Script: no default export; a type with a call signature; an array; not an object: `<Name>.ts: the default export is not an object of handlers`. A property whose type has no call signature: `<Name>.ts: the handler "start" is not a function`. A name that is not an event and not a custom name: the text of `checkScripts`. An own property (`SymbolFlags.Property`, not a method) of an object in the result type of a handler that is not in the prop map and is not `through`: `The handler "start" returns the prop "colour", which the prop map of <Name>.script.json does not hold.` A result type with an index signature is not checked.
- View: no default export, or a type with `$$typeof` (`memo`, `forwardRef`): `<name>.tsx: the default export is not a function. memo and forwardRef give an object.`

### D6. The rules on imports and directives

The process finds these in the checked code only. Each one is a problem with a position and no `code`:

- A package that is not permitted. Script: `The module "node:fs" cannot be imported. A script imports only files of its folder and types of @thrashplay/wishem-scripts.` View: `... A view imports only react, react-dom, files of its folder, and types of @thrashplay/wishem-renderer-react.` The diagnostics `TS2307`, `TS2591`, and `TS2882` of the same specifier are dropped.
- A value import, an `import x = require()`, or a value re-export of `@thrashplay/wishem-scripts` or `@thrashplay/wishem-renderer-react`: `Import only types of "<package>": use import type.`
- A relative path out of `root`, or an absolute path: `The file "<path>" is out of the folder.`
- Script, a value import (also `export ... from` and a dynamic `import()`) of a file of the folder: the path must name the file that Node.js loads. `./colors.js` or `./colors` where `colors.ts` exists and the named file does not: `Node.js does not load "./colors.js". Use the path "./colors.ts".` A `.tsx` file: `Node.js does not load "./x.tsx".` A `.json` file with no `with { type: 'json' }`: `Node.js loads "./table.json" only with { type: 'json' }.`
- `/// <reference path>`, `types`, or `lib`: `A reference directive is not permitted.` The program is made with no resolution of it: the host does not know the path.
- `// @ts-nocheck`: `@ts-nocheck is not permitted.`
- A second script or React view of one component type, with the names in their order, and the file of the checked sidecar. Script: `A.script.json and B.script.json have the same component type <ID>`. View: `the sidecars A.view.json and B.view.json name the same component type <ID>. No view is drawn.` (the text of the page). `others` holds no sidecar of the checked name, no sidecar that does not parse, no script sidecar with no `props` (`parseScriptSidecar` refuses it), and only view sidecars of the kind `react`.

A dynamic `import()` with an argument that is not a text has the type `Promise<any>`. It loads nothing in a check.

### D7. The problems of the result

The order: the sidecar, the rules of D6, the syntax, the types, the default export. Syntax problems stop the types and the default export. Two problems with the same position and message are one. A message is `flattenDiagnosticMessageText` with `\n`, cut at 1000 characters. The text of `root` with a separator is removed from a message, and each other absolute path of a file is cut to the part after the last `node_modules/`, or to its base name. `problems` holds the first 50. `more` is the number of the others.

### D8. The tools

`src/tools/check-code.ts` gives `checkScript` and `checkView`. The order of the checks: the name, `NO_PRODUCT`, the folder (`The workbench has no scripts folder.`), the sizes, the sidecar. The argument `sidecar` is an object `{ componentType, props? }`; the tool adds `kind: 'react'` for a view and gives its JSON to `checkCode`. With no argument, the tool reads the sidecar file with `readCodeFile` and the limit of a sidecar. `definitions` come from the model of the target at the time of the call. The tools are `readOnlyHint: true`.

A `CodeCheckError` becomes an error result with its message. After the check, a closed session gives `The wish session is closed.`

### D9. The scripts of the workbench

`start.ts` gives `workbench: { views, scripts?, viewsImportRoot? }`. Today the tool server has no scripts folder of the workbench, so `checkScript` of that target could not work. `readScript`, `query`, and the warnings of a removal then also see the workbench scripts. This is a read of one more folder by the workbench process. The process still loads no script.

`WorkbenchOptions.checker?: CodeCheckerOptions` goes to `ToolServerOptions.checker`. Only a test sets it. It is the hold point of the tests of the command: `src/test/start-check.child.ts` of `workbench-app` calls `runWorkbench` with `onStarted` and `onExit`, prints `started <pid>` and `exit <pid> <signal>`, and sends the calls of a file.

### D10. The dependencies

`agent` gets in `dependencies`: `typescript` (`catalog:`, 6.0.3) and `@thrashplay/wishem-renderer-react`. These entries leave its `devDependencies`. `@types/react` (`^19.2.6`) and `@types/react-dom` (`^19.2.4`) are in its `devDependencies`, because `pnpm lint:deps` refuses `@types/*` in `dependencies` of a private package. `workbench-archive` holds a constant `TYPE_PACKAGES` in `packages.ts`: the owner `@thrashplay/wishem-agent` and the two names. `resolveDependencies` adds the exact version of each one, as the folder of the owner resolves it, with the same conflict check. `@types/react-dom` is in because the page and the product build give it to a view (`dedupe`).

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
  /** The limit of the JavaScript heap of a check. Default 512. */
  memoryMb?: number
  /** Default 60000. */
  idleMs?: number
  /** For tests: called with the process ID when the process starts a check. */
  onStarted?: (pid: number) => void
  /** For tests: called after the exit of a process. */
  onExit?: (pid: number, code: number | null, signal: string | null) => void
}

export const createCodeChecker: (options?: CodeCheckerOptions) => CodeChecker
```

`ToolContext.checker: CodeChecker`, and `ToolServerOptions.checker?: CodeCheckerOptions` and `WorkbenchOptions.checker?: CodeCheckerOptions` (for tests). `TargetFolders.viewsImportRoot?: string`. #1015 calls `context.checker.checkCode(...)` and writes only when `problems` is empty. It gives `texts` from the state of #1013. The `name` must match `isCodeName`: else `failed`.

`scripts` (`./script-types`) and `renderer-react` (`./view-types`):

```ts
export interface SidecarTypes {
  /** The text of the generated file. No value: the generator writes no file. */
  readonly text?: string
  readonly props?: PropMap
  /** True: the sidecar had no `props`, and `props` comes from the labels. */
  readonly isNewMap: boolean
  readonly componentType?: Id
  /** False: an error in the sidecar, or no definition of the component type. */
  readonly hasDefinition: boolean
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

Messages between the parent and the process. The main thread and the worker use the same types, with no `limit`:

```ts
type ToProcess =
  | { kind: 'check'; id: number; request: CodeRequest }
  | { kind: 'files'; id: number; files: Record<string, string | true | null> }
type FromProcess =
  | { kind: 'started'; id: number }
  | { kind: 'need'; id: number; paths: string[] }
  | { kind: 'result'; id: number; check: CodeCheck }
  | { kind: 'failed'; id: number; message: string }
  | { kind: 'limit'; id: number; reason: 'time' | 'memory' }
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
  participant P as Main thread of the code check process
  participant W as Worker thread
  participant F as Scripts folder
  A->>T: checkScript
  T->>F: the sidecar file, the list of sidecars
  T->>P: fork at the first check, then check
  P->>W: start at the first check, then check
  W-->>T: started (through P)
  W-->>T: need colors.ts (through P)
  T->>F: colors.ts, only in the folder
  T->>W: files (through P)
  alt it ends
    W-->>T: result (through P)
    T-->>A: passes, problems, props, types
  else 10 seconds
    T->>P: SIGKILL
    T-->>A: error result (time)
  else out of memory
    W-->>P: error ERR_WORKER_OUT_OF_MEMORY
    P-->>T: limit (memory)
    T->>P: SIGKILL
    T-->>A: error result (memory)
  end
```

## Failure Modes

Each operation is a read. It is idempotent, so a second call is safe.

| Failure                                                    | Behavior and recovery                                                                                                                                                                                                                 |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The types do not end                                       | `SIGKILL` at 10 s, reason `time`: `The check did not end in 10 seconds, so it was stopped. Nothing changed. Make the types of the code simpler, and check again.` The next check starts a process                                     |
| Out of memory                                              | The message `limit` (or `SIGABRT`), reason `memory`: `The check needed more than 512 MB of JavaScript heap, so it was stopped. Nothing changed. Make the code or its types smaller, and check again.` The next check starts a process |
| A fault of TypeScript, such as a stack overflow            | `failed`: `The check failed: <message>`. The process stays. A worker that ended starts again at the next check                                                                                                                        |
| The process ends for a different reason, or does not start | `failed`: `The check process ended (<code or signal>). Check again.` or `The check process cannot start: <message>`                                                                                                                   |
| Code or sidecar too large                                  | `size`: `The code has 262145 bytes. The limit is 262144 bytes.` (`The sidecar …`)                                                                                                                                                     |
| Too many or too large files                                | `files`: `The code imports more than 200 files.`, `The file x.ts has more than 262144 bytes.`, `The files that the code imports have more than 4194304 bytes.`                                                                        |
| A link out of the folder, not a regular file, not readable | `files`: the text of `FolderError`                                                                                                                                                                                                    |
| More than 5 checks                                         | `busy`: `5 checks run or wait. Wait for their results, and check again.`                                                                                                                                                              |
| The session closes during a check                          | The check continues to its end. The call gives `The wish session is closed.` A waiting check does not start                                                                                                                           |
| The tool server closes                                     | `closed`: `The tool server is closing.` The process is gone before the close ends                                                                                                                                                     |
| `SIGKILL` of the workbench                                 | The main thread gets `disconnect` and ends the process, idle or busy                                                                                                                                                                  |
| A file or the definitions change during a check            | The check has the text of one read and the definitions of the call. Check again                                                                                                                                                       |

## Security

- The check compiles, and it never evaluates, imports, or transforms code of the designer. It reads no `tsconfig.json` and no plugin.
- A diagnostic can show text of a file that TypeScript reads. So code reaches only `root` and the type packages: the parent reads the files with the link check of `readCodeFile`, the resolver refuses each other specifier, the host gives no other path, and messages hold no absolute path.
- The process and its worker have no write, no child process, and no environment. They have no network on Node.js 26, which the workbench needs. On Node.js 24 the permission model does not limit the network; each other line of this section holds. The token of a session is not in the process. `--allow-worker` weakens the permission model (Node.js prints a warning). It is accepted: only code of Wishem and TypeScript runs.
- The limits of D1 and D2 bound the time, the JavaScript heap, and the number of processes to one. No limit bounds the memory of the process out of the heap.
- The memory limit ends with no abort, so it writes no core file. An abort near it writes none in a folder of a package or a project (`cwd`, D1).
- The check itself sends no input, so the link and a page cannot reach it. Only a client with a token calls it.

## The container diagram

New: the code check process (package `agent`, `src/check/process.ts`), the relationship "Starts, stops, and sends code [child process, IPC]" from the workbench process to it, and "Reads [file system]" from the workbench process to the workbench scripts folder. Nothing moves or goes. The row of the new process says that its main thread starts and stops a worker thread for the check, that it runs no code of the designer, writes no file, and has no network. The table rows of the workbench process, the workbench scripts folder, and the new process change, also the count of containers in the texts (twenty-eight becomes twenty-nine).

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
  designer -->|Imports files| page
  designer -->|Starts and stops| wbp & cmd & rserver & sample & pixip & runner
  designer -->|Edits files| model & product & scripts & wscripts
  designer -->|Installs| archive
  page -->|Code and bytes, imported files, links| wbp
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

The component diagram of the workbench process gets the code check process outside the boundary and the relationship from the tool server. The lane of "Keeps imported bytes" (x 850) is at the right of the boundary, and the tool server is in the left column. The new relationship does not use that lane. `render.mjs` also writes the package view: `agent` to `renderer-react` (both in layer 3, no cycle).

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
7. `checkScript` with the types that do not end (case `union`): after about 10 s `error: The check did not end in 10 seconds…`. Then step 4 again: its result. `ps` shows one process `dist/check/process.js`.
8. `git diff --no-index` of `T/scripts`, `T/views` and the sample: no difference. `state.json` and the definitions of `T/model` differ only by `rate`.
9. While the command runs, edit `T/scripts/Color.ts` by hand to code with a type error. Start again with a calls file of `readScript` and `checkScript` with `$1.code`: the problem of the hand edit.
10. Send `SIGINT`: the command ends with exit code 0, and no process `dist/check/process.js` remains. Start it again with step 7 as the only call, and send `SIGKILL` during the check: at most 2 s later no process remains.
11. Installed: write the archive, install it outside the repository, `wishem new my-game`, and run the check of the installed `@thrashplay/wishem-agent` for `my-game/product/views/react` and `my-game/product/scripts`: a correct view and script pass; a wrong one gives `TS2322`. `du -sh` of the install before and after: about 26 MB more.

Automated: steps 1 to 6, 8, and 9 in `start.check.guide.test.ts`, steps 7 and 10 in `start.check-stop.guide.test.ts` with `start-check.child.ts`, step 11 in `project.guide.test.ts`. `checker.process.test.ts` of `agent` tests the limits and the ends with no workbench. Real processes, Node.js 26. The hold point of steps 7 and 10 is the event `started` (`onStarted`), in the child script. The automated steps use the process IDs of `onStarted` in place of `ps`. No test uses a delay as a hold point.

Cases of the tests (types that reach a limit). `union` has no end:

```ts
type D = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9
type T = { [K in `${D}${D}${D}${D}`]: { k: K } }
// 60 times, with the number for 0:
type M0 = { [K in keyof T as `x0${K & string}`]: T[K & keyof T] }
export declare const m0: M0
export const z0: string = m0
```

`time2` needs more memory than the limit:

```ts
type U = 'a' | 'b' | 'c' | 'd' | 'e' | 'f' | 'g' | 'h' | 'i' | 'j'
type P<T extends string, S extends string = T> =
  S extends S ?
    `${S}${Exclude<T, S> extends infer R extends string ?
      [R] extends [never] ?
        ''
      : P<R>
    : ''}`
  : never
export const a: P<U> = 'abc'
```

`nested` is a fault of TypeScript: `export const a = ` with 20000 times `[` and 20000 times `]`.

The forms of a view of `Count` (D5), with `count: number | undefined`. Good: no `wishem`, `wishem: ViewTools`, `wishem: ViewTools<Record<string, never>>`, `wishem: ViewTools<Values>`. Wrong: `wishem: ViewTools<{ count: string }>`, `wishem: ViewTools<{ total: number }>`.

## Package Impact

All packages are private. No published package changes.

| Package                             | Bump  | Why                                                                                      |
| ----------------------------------- | ----- | ---------------------------------------------------------------------------------------- |
| `@thrashplay/wishem-agent`          | minor | `createCodeChecker`, `checkScript`, `checkView`, the guide, the prompt, the dependencies |
| `@thrashplay/wishem-scripts`        | minor | `scriptSidecarTypes`                                                                     |
| `@thrashplay/wishem-renderer-react` | minor | `viewSidecarTypes`                                                                       |
| `@thrashplay/wishem-workbench-app`  | minor | The tool server gets the scripts folder of the workbench and the import root             |
| `@thrashplay/wishem`                | minor | The installed workbench can check code                                                   |
| `@thrashplay/wishem-docs-check`     | patch | The architecture test lists the code check process                                       |

## Issues of the same files

- #900 (on `main`): `importPlugin` of `start.ts`, the elements and labels of the import in the diagrams. This change modifies a different requirement and adds one. Keep these texts and labels.
- #1037 (PR #1055, on `main`): the guide `script-api`, `scripts/src/types.ts`, `check.ts`, and `read-sources.ts` (the scope of a script for its asynchronous errors). The check does not load a script, so no behavior meets. Task 6 keeps the text of the guide about asynchronous work and about a `toStringTag`.
- #1013 (PR #1059, not merged): no interface is needed. It adds the part of the code. `files.texts` takes it. #1013 also changes `start.ts` and the README of `workbench-app`. The second one to merge adapts the diagrams ("Workflow follow-up" of `tasks.md`).
- #1015: uses `checkCode` and changes the tools, the guide, and the prompt after this change.
- Bugs: #979 (a message of the load; the check has a text of its own for that fault, and #979 stays), #943 (the same container diagram; not corrected; the new arrow crosses no label), #1064 (the component diagram of the workbench process, the same image; not corrected; the new arrow adds no crossing), #1063 and #1039 (the servers of `test:ui` of `workbench-app`; this change does not change them), #941 (a rewind), #1058 (a result at run time; the check runs no handler), #1034, #1007, #1062, #1065, #1085 (other files; not touched).

## Risks / Trade-offs

- [The check is stricter than a hand edit: `exactOptionalPropertyTypes`, the import rules] → Each rule is a fault of the load or a documented rule of the guide. The sample, the base workbench, and the guide pass, with a test.
- [`@types/react` has a wide range, and the workbench can have a newer React] → The archive has exact versions, and CI has the lock file.
- [A check takes 150 to 400 MB, and the limit is of the JavaScript heap only] → One process, 60 s idle.
- [The dist types of a package change while the workbench of a checkout runs] → The process keeps the old ones until it ends (60 s idle).
- [A second copy of a rule of Node.js in D6] → The tests load each accepted and refused form with `loadScripts` in a Node.js 26 process, with no vitest, and compare. In vitest, Vite loads the files and accepts forms that Node.js refuses.

## Migration Plan

No data and no option changes. A rollback removes the two tools and the dependencies.

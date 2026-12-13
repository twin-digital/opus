# Design

## Context

See proposal.md "Why". The facts that shape the design:

- The read tools of the agent read the state of the hub, not the disk. `readScript` reads the code part (`agent/src/tools/read-code.ts`). No tool reads a file that is not in the model.
- `agent/src/tools/folders.ts` already has the link rule for a code folder: `realpath` of the file must start with `realpath` of the folder plus `sep`, else `FolderError`. `readCodeFile` has an optional size limit (`FileLimitError`).
- In an installed workbench, the project folder is `ProjectPaths.root` (`workbench-archive/src/launcher/project-paths.ts`). `start.ts` already gives it to the tool server as `packages.root` (`workbench-app/scripts/start.ts`, the call of `startToolServer`). The workbench of the repository has no `packages`, and so no project folder.
- The secret store is a file outside the project by default (`host-nodejs/src/secret-store.ts`, `secretStoreFile`). `WISHEM_SECRETS_FILE` can name a file in the project folder. `start.ts` knows the file (`secretsFileOf`).
- `wishem new` writes `.gitignore` in the project with `node_modules/` (`workbench-archive/src/launcher/workspace.ts`). The person may have no git program.
- The package `ignore@7.0.6` is in the lockfile as a dependency of other packages. It reads `.gitignore` rules as git does, with no git program.
- The tool list test is `names the tools, with their annotations` in `agent/src/tool-server.test.ts`.

## Goals / Non-Goals

**Goals:**

- The agent lists and reads the text files of the project folder, with the current text on the disk.
- No path leads outside the project folder, to a secret, or to an ignored file.

**Non-Goals:**

- A tool that writes, moves, or removes a project file.
- A read of a part of a large file (for example, by lines). A data file of a wish is small.
- A list of the project files for the person in the workbench (#1661).
- A read of a file outside the project folder, also with an approval of the person.

## Decisions

### D1: The option project of the tool server

`ToolServerOptions` gets `project?: ProjectFolder` (`{ root, hidden }`). `ToolContext` gets the same field. `start.ts` gives `project` when it has `projectPackages`: `root` is `projectPackages.root`, and `hidden` has the absolute path of the secret store file. With no `project`, each tool of D3 gives `The workbench has no project folder.`

Alternative: use `packages.root`. Rejected: the packages and the project folder are two concepts, and the secret file must come from the workbench in any case.

### D2: The path rules

A new module `agent/src/tools/project-paths.ts` has the rules. `resolveProjectPath(project, path)` gives `{ ok: true, real, relative }` or `{ ok: false, text }`. It applies the checks in this order, and the first refusal wins:

1. The form: not empty, not absolute (`isAbsolute` of POSIX and of win32), no `\`, no NUL, no `..` segment. A `.` segment and a final `/` are removed. Text: `The path <path> is not in the project folder.`
2. The given path: each segment against the hidden folders and the secret names (below), and the path against the ignore rules.
3. `realpath` of the root and of the path. `ENOENT` gives `The file <path> does not exist.` `ELOOP` and other errors give `The file <path> cannot be read: <message>`. A real path that is not the real root and does not start with the real root plus `sep` gives `The file <path> is a link to a file outside the project folder.`
4. The real path, relative to the real root: the same checks as step 2. So a link in the project to `.env` is refused.
5. The real path against each path of `hidden` (compared after `realpath`; a hidden file that does not exist keeps its resolved path, with the real path of its folder). A real path is refused when it equals a hidden path, or when it is in the same folder as a hidden file and its name starts with the name of the hidden file plus `.`. This covers the temporary file `<file>.<pid>.<hex>.tmp` of the secret store.

The texts of the refusals: `The file <path> can hold a secret. The tool does not read it.` (secret names and `hidden`), and `Git ignores the file <path>. The tool does not read it.` (hidden folders and ignore rules).

The hidden folders are `.git`, `node_modules`, and `.wishem`. The secret names are the names of the scenario "The secret names" of the spec, compared in lower case.

The ignore rules: one `ignore()` matcher for each `.gitignore` file of the root and of each folder on the path, each applied to the path relative to its own folder, as git does. The module reads each `.gitignore` at each call, so a hand edit of `.gitignore` applies at once. A folder path is tested with a final `/`, so the rule `build/` ignores the folder.

Alternative: run `git check-ignore`. Rejected: the person may have no git, and each call would start a process.

### D3: The tools

A new module `agent/src/tools/project-files.ts` has `listProjectFiles` and `readProjectFile`.

- `listProjectFiles({ folder? })`: resolves `folder` with D2 (no `folder`: the root). Walks the folder with `readdir` (`withFileTypes`), in the order of the names (`localeCompare` is not used: plain code-unit order). For each entry it applies D2 (by its relative path), and leaves out each refused entry with no error. It walks into a folder only when the folder passes D2, and walks no link to a folder (it lists the link as a file when the target is a file that passes D2). It stops at 1000 entries and sets `truncated: true`. Result: `{ folder, entries: { path, bytes? }[], truncated }`. A folder path ends with `/` and has no `bytes`.
- `readProjectFile({ path })`: resolves `path` with D2. `stat` of the real path: not a regular file gives `The file <path> is not a regular file.` Above 262144 bytes it gives `The file <path> has more than 262144 bytes.` with no read. It reads the bytes, and decodes them with `new TextDecoder('utf-8', { fatal: true })`. A decode error or a NUL byte gives `The file <path> is not a text file.` Result: `{ path, text, bytes }`.

Both tools are registered in `mcp.ts` with `readOnly: true`, after `readGame` and before `reply`. The descriptions name the refusals in one sentence.

### D4: The guide and the prompt

The system prompt (`agent/prompt/system.md`) gets two lines in "Your tools", after `readGame`. The sentence at line 51 ("Each tool except `guide`, ... needs the argument `target`") also names `listProjectFiles` and `readProjectFile`, because neither tool has `target`. The prompt also gets one rule: "When the wish names a file of the project, read it with `readProjectFile` before you use its content. Do not guess the content. Use `listProjectFiles` to find the file." The topic `workbench-and-product` gets the section `## The files of the project` with the two tools, the rule, that the tools write nothing, the refusals, and that the model is read with `query`, not from its files. The topic also says which tool reads which file: a script with `readScript`, a view with `readView`, and a data file of the project with `readProjectFile`. The change of #2147 adds `readHelper` to this list. `readProjectFile` is not the tool for code of the model.

## Interfaces

Owned by `@thrashplay/wishem-agent`:

```ts
// tools/types.ts
export interface ProjectFolder {
  /** The absolute path of the project folder. */
  readonly root: string
  /** The absolute paths of files that the tools never read, for example the secret store. */
  readonly hidden: readonly string[]
}
// ToolServerOptions and ToolContext
project?: ProjectFolder

// tools/project-paths.ts
export type ProjectPathResult =
  | { readonly ok: true; readonly real: string; readonly relative: string }
  | { readonly ok: false; readonly text: string }
export const resolveProjectPath: (project: ProjectFolder, path: string) => Promise<ProjectPathResult>
export const isSecretName: (name: string) => boolean

// tools/schemas.ts
export const listProjectFilesSchema: z.ZodObject<{ folder: z.ZodOptional<z.ZodString> }>
export const readProjectFileSchema: z.ZodObject<{ path: z.ZodString }>

// tools/project-files.ts
export const listProjectFiles: Tool<ListProjectFilesArgs>
export const readProjectFile: Tool<ReadProjectFileArgs>
export const PROJECT_FILE_LIMIT = 262144
export const PROJECT_LIST_LIMIT = 1000
```

## Examples

A wish names the manifest of the trial:

```json
{ "tool": "readProjectFile", "arguments": { "path": "asset-slots.json" } }
```

```json
{
  "path": "asset-slots.json",
  "bytes": 512,
  "text": "{\n  \"player-ship\": { \"width\": 48, \"height\": 48 }, ...\n}\n"
}
```

A refusal:

```json
{ "tool": "readProjectFile", "arguments": { "path": ".env" } }
```

```text
isError: true
The file .env can hold a secret. The tool does not read it.
```

A list:

```json
{
  "folder": "",
  "entries": [
    { "path": ".gitignore", "bytes": 14 },
    { "path": "README.txt", "bytes": 870 },
    { "path": "asset-slots.json", "bytes": 512 },
    { "path": "product/" },
    { "path": "product/model/" }
  ],
  "truncated": false
}
```

## Failure Modes

| Failure                                           | Behavior                                                               | Recovery                          |
| ------------------------------------------------- | ---------------------------------------------------------------------- | --------------------------------- |
| The file is removed between the list and the read | `The file <path> does not exist.`                                      | The agent lists again.            |
| The person writes the file during the read        | The text can be a part of the file. The next read gives the full text. | Read again.                       |
| No permission, a link loop                        | `The file <path> cannot be read: <message>`                            | The person corrects the file.     |
| `.gitignore` that does not parse                  | `ignore` skips a line that is not a rule.                              | None needed.                      |
| A folder with very many entries                   | The walk stops at 1000 entries, `truncated: true`.                     | The agent lists a smaller folder. |

Both tools are idempotent and write nothing.

## Package Impact

| Package                            | Published | Bump  | Why                                                                                                      |
| ---------------------------------- | --------- | ----- | -------------------------------------------------------------------------------------------------------- |
| `@thrashplay/wishem-agent`         | private   | minor | New tools `listProjectFiles` and `readProjectFile`, the option `project`, the guide and the prompt text. |
| `@thrashplay/wishem-workbench-app` | private   | minor | `start.ts` gives the option `project` to the tool server.                                                |

The documents of the change: `agent/README.md`, `workbench-app/README.md`, `docs/architecture/README.md`, and `docs/designer-guide.md`. `render.mjs` has the store `Project files`, with an arrow from the workbench process in the container diagram and from the tool server in the component diagram of the workbench process.

## Rules of the tests

- Write each test first and show its failing run in the report, before the code.
- A path test makes its own project folder with `mkdtemp` under `os.tmpdir()`, and removes it in `afterEach`. A link test makes the link with `symlink`. A test that needs a file outside the project makes it in a second `mkdtemp` folder.
- `project-paths.test.ts` tests `resolveProjectPath` with no tool server. `project-files.test.ts` calls the tools with `toolContext` of `test-support.ts` and a `project` field.
- The tool list test is `names the tools, with their annotations` of `agent/src/tool-server.test.ts`: add the two names, and add both to the list of reads.
- Run each new test file (`project-paths.test.ts`, `project-files.test.ts`, `tool-server.test.ts`) five times before the review. Each test removes its `mkdtemp` folders in `afterEach`, also on a failure, and holds no process after the test.
- The start test is in `workbench-app/src/start.packages.test.ts`, next to `gives the root and the view of the packages to the tool server`.

## The test guide

The expected results are the results after the change. Each step uses the repository root as the working folder and Node.js 26. Run each command in a slot (`node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>`).

Before step 2, build the packages that the tool server tests start as processes: `pnpm --filter '@thrashplay/wishem-workbench-app...' build`. With no `dist` folder, two tests of `tool-server.test.ts` and some tests of `start.packages.test.ts` fail.

1. Run `pnpm --filter @thrashplay/wishem-agent exec vitest run src/tools/project-paths.test.ts`. Result: each test passes.
2. Run `pnpm --filter @thrashplay/wishem-agent exec vitest run src/tools/project-files.test.ts src/tool-server.test.ts`. Result: each test passes, and the tool list has `listProjectFiles` and `readProjectFile` after `readGame`.
3. Run `pnpm --filter @thrashplay/wishem-workbench-app exec vitest run src/start.packages.test.ts`. Result: each test passes, with the test of the option `project`.
4. Run `pnpm --filter @thrashplay/wishem-agent exec vitest run src/guide-topics.test.ts src/system-prompt.test.ts`. Result: each test passes, with the tests of the section `The files of the project` and of the prompt rule.

## Risks / Trade-offs

- [A secret file with a name that is not in the list] → The tool reads it. The list has the common names, and the person keeps secrets in the secret store of the workbench, which the tool refuses.
- [The ignore rules of git have more sources (`.git/info/exclude`, the global file)] → The tools use only the `.gitignore` files of the project and the always-hidden folders. A file that only the global rules ignore can be read.
- [#2147 (PR 2193) changes the same lines of `mcp.ts`, `schemas.ts`, `system.md`, the READMEs, and the tool list test] → #2235 can merge before PR 2193. The branch that merges second keeps both sets of tools in `mcp.ts`, `schemas.ts`, `system.md`, the READMEs, and the tool list test.

## Migration Plan

No migration. The tools are new, and no state changes.

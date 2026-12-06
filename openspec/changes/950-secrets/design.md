# Design

## Context

See proposal.md for the reason and the split with #1272. Issue #948 is the brief; its **Agreed** items bind this design. design-record.md gives the state of `main` that shapes the design, and the full text of D7 and D8. A value in an input, a part, or a file of the project breaks the rule of #948, so the page gets and sets a secret over HTTP routes, not over the link.

## Goals / Non-Goals

**Goals:** Tasks 1 to 3 of the outline: the declared secrets, the secret store and its routes, the panel `Settings`, and `Needs a key`. The record of question 2 and of the place of the guard.

**Non-Goals:** each item that moved to #1272 (see proposal.md). The keychain of the operating system (#948, not in scope). A route or a tool that gives a value to the page or to the agent.

## Decisions

### D1. The rule of a secret name is in `core`

`secretNameProblem(name: unknown): string | undefined` is in the root entry of `@thrashplay/wishem-core`, next to `packageNameProblem`. `scripts`, `host-nodejs`, and `workbench-app` use it, so the three places give one text. Reason: `host-nodejs` does not depend on `scripts`. Lowercase names with `-` are the form of the brief (`retro-diffusion`) and are safe as a path segment of a route.

### D2. The sidecar key `secrets`

`parseSecretNames(file, sidecar)` of the root entry of `scripts` gives `{ names, problem? }`. `parseScriptSidecar` throws a `ScriptError` with the problem, and `script-status.ts` of the page shows it. The check order: not a list of 1 to 16 strings, then each name (`secretNameProblem`), then a name two times. `ScriptSidecar.secrets` and `LoadedScript.secrets` are `readonly string[]` (empty when the key is absent). `checkScripts` copies them. Nothing in this change reads `LoadedScript.secrets`; #1272 puts it into `TaskMark`.

### D3. The generated type `Secrets`

`renderScriptTypes` adds, after `Handlers`, one block only when the sidecar declares secrets:

```ts
/** The secrets that the sidecar declares. */
export type Secrets = 'fake-image' | 'retro-diffusion'
```

A sidecar with no secrets gives the same text as on `main`, so `generate --check` of each current file stays current. `Handlers` does not change here: #1272 adds the generic `S` of #949 and passes `Secrets`.

### D4. The secret store

`host-nodejs/src/secret-store.ts` (subpath `@thrashplay/wishem-host-nodejs/secret-store`). Reason for `host-nodejs`: it is the package of the files of Wishem in Node.js, and the parents of the task processes of #1272 (`construct-manager`, `product-build`) already depend on it. The subpath `task-process` of #949 is not used.

- `secretStoreFile(env, home, platform)` gives the place of the spec. It reads no file.
- Read: `ENOENT` gives an empty store. Each other read error, a text that is not JSON, or a wrong form gives `SecretStoreError` with a fixed reason. The code never puts `error.message` of `JSON.parse` or the text in an error, because the message of `JSON.parse` can quote the text.
- Change (`set`, `remove`): a queue of one promise runs one change at a time. The change reads the file, changes one entry, makes the folder with `mkdir({ recursive: true, mode: 0o700 })`, opens `<file>.<pid>.<8 hex>.tmp` with the flag `wx` and the mode `0o600`, writes, calls `fsync`, closes, and renames it over the file. On an error it removes the temporary file and throws. On Windows it gives no mode.
- `beforeRename` is an option for tests only: a hold point between the write and the rename.
- The value check: `secretValueProblem(value)` (8 to 4096 characters, no U+0000 to U+001F, no U+007F). Reason for 8: a short value would make the guard of #1272 refuse common text.

Alternatives: design-record.md.

### D5. The routes

`workbench-app/scripts/secret-routes.ts` holds `createSecretRoutes(store, options?)`, a handler that gives `false` for a different path, as `createImportHandler` does. `secretsPlugin` of `start.ts` mounts it. The base path `/@wishem/secrets` follows `/@wishem/product-views.json`, so no source file of the page can have the path. The order of the checks: path and name, method (405 with `Allow`), origin, content type, length (`Content-Length` and the count of the bytes read, limit 16384), JSON, value, store. A `GET` with no `Origin` is accepted, because a browser sends no `Origin` for a `GET` of the same origin. A `PUT` and a `DELETE` need a local `Origin`. Each answer has `Cache-Control: no-store` and `Connection: close` on an error. The handler logs no line.

### D6. The page

- `src/tools/use-secrets.ts` (`useSecrets()`): one shared store of the page with `{ status: 'loading' | 'ready' | 'error', file, names, error }`. It reads `GET` at the first use, on the `focus` event of the window, and after each `PUT` and `DELETE`. `save(name, value)` and `remove(name)` give `{ ok: true } | { ok: false, error }`. It keeps no value after the request.
- `SettingsTool` (`src/tools/`) reads `useSecrets()` and draws `SettingsPanel` (`src/components/`), with the rows of `SecretList`, the form `SecretKeyForm`, and the check `RemoveSecretCheck`.
- `ComponentTypeTool` gives `ComponentTypePanel` the declared names (`scriptStatus` gets `secrets` and `secretsProblem` from `parseSecretNames`), the stored names, and `onSaveKey`. `ComponentTypePanel` draws the row `Secrets`, the badge, and one `SecretKeyForm` for each missing name.
- `Page.tsx` puts `SettingsTool` after `PackagesTool` in both layouts.

### D7. The place of the secret guard (record for #1272; ruling O2)

#948 puts the secret guard in the update subsystem. #1272 puts it in the parent of the task process (the script host, the launcher, `run.mjs`), before the result is an input: a refused result goes to the hub as `tasks/result` with the error and no writes. Reason: else the value goes in an input through the hub to the workbench script process. The guard finds the exact text of a value, not an encoded copy. Full text: design-record.md.

### D8. Question 2 of #948: a task of a distributed product (record)

A product build reads the secret store of the user who runs it (#1272 builds it). On the computer of an end user, a task that declares a secret thus fails with `The secret "<name>" is not in the secret store.`, and the build holds no value. A product that calls a paid service for an end user needs a later design. Full text: design-record.md.

## Interfaces

`@thrashplay/wishem-core` (root, no Node.js API):

```ts
export const SECRET_NAME_PATTERN: RegExp // /^[a-z0-9][a-z0-9-]{0,63}$/
export const secretNameProblem: (name: unknown) => string | undefined
// 'The secret name "<name>" is not correct. Use 1 to 64 characters: a to z, 0 to 9, and "-", with no "-" first.'
```

`@thrashplay/wishem-scripts` (root, no Node.js API):

```ts
export const MAX_SECRETS = 16
export const parseSecretNames: (file: string, sidecar: unknown) => { names: readonly string[]; problem?: string }
export interface ScriptSidecar {
  readonly componentType: Id
  readonly props: PropMap
  readonly secrets: readonly string[]
}
export interface LoadedScript {
  /* ... */ readonly secrets: readonly string[]
}
```

`@thrashplay/wishem-host-nodejs/secret-store` (Node.js):

```ts
export class SecretStoreError extends Error {}
export const secretStoreFile: (env?: NodeJS.ProcessEnv, home?: string, platform?: NodeJS.Platform) => string
export const secretValueProblem: (value: unknown) => string | undefined
export interface SecretStoreOptions {
  file: string
  beforeRename?: () => Promise<void> // tests only
}
export interface SecretStore {
  readonly file: string
  names(): Promise<readonly string[]>
  get(names: readonly string[]): Promise<Readonly<Record<string, string>>> // for #1272
  set(name: string, value: string): Promise<void>
  remove(name: string): Promise<boolean> // false: no such secret
}
export const createSecretStore: (options: SecretStoreOptions) => SecretStore
```

`workbench-app` (scripts, not exported):

```ts
export const SECRETS_PATH = '/@wishem/secrets'
export const createSecretRoutes: (
  store: SecretStore,
  options?: { maxBodyBytes?: number },
) => (request: IncomingMessage, response: ServerResponse) => Promise<boolean>
// StartOptions gets: secretsFile?: string
```

HTTP (JSON bodies): `GET` → `{ file: string, names: string[] }`; `PUT` body `{ value: string }` → `{ names: string[] }`; `DELETE` → `{ names: string[] }`; an error → `{ error: string }`.

## Data Model

New store of persisted data: the secret store. New domain types: `SecretStore`. Modified: `ScriptSidecar`, `LoadedScript`.

```mermaid
erDiagram
  SECRET_STORE_FILE ||--o{ SECRET : holds
  SECRET_STORE_FILE { int version }
  SECRET { string name PK "secret name rule" string value "8..4096 characters" }
```

```mermaid
classDiagram
  class ScriptSidecar { componentType; props; secrets: string[] }
  class LoadedScript { name; componentType; props; handlers; secrets: string[] }
  class SecretStore { file; names(); get(names); set(name, value); remove(name) }
  ScriptSidecar ..> LoadedScript : checkScripts copies secrets
  LoadedScript ..> SecretStore : #1272 reads the declared names
```

## Sequence

```mermaid
sequenceDiagram
  participant P as Page
  participant V as Vite server (workbench process)
  participant S as Secret store (file of the user)
  P->>V: GET /@wishem/secrets
  V->>S: read
  S-->>V: names
  V-->>P: 200 { file, names }
  P->>V: PUT /@wishem/secrets/fake-image { value } (Origin of the page)
  V->>S: read, write .tmp (0600), fsync, rename
  V-->>P: 200 { names }
  alt foreign origin, bad value, or store not correct
    V-->>P: 403, 400, or 500 { error } (no value)
  end
  Note over P: on window focus: GET again
```

## C4 diagrams

Container level, the changed part. New: the container "Secret store [file]", and the relationships below. Each other container and relationship stays as in `docs/architecture/README.md`. #1272 adds the relationship from the product process of a build.

```mermaid
flowchart TB
  designer["Designer [Person]"]
  subgraph boundary["Wishem"]
    page["Page [React, web browser]"]
    wp["Workbench process [Node.js]"]
    ss["Secret store [file of the user, outside each project]"]
  end
  page -->|"Gets page code and bytes, sends imported files and secrets [HTTP]"| wp
  wp -->|"Reads and writes the secrets [file system]"| ss
  designer -->|"Edits [text editor]"| ss
```

Component diagram of the workbench process: new relationship from the Vite development server to the secret store (outside the boundary) "Reads and writes the secrets [file system]". The row of the Vite development server names `/@wishem/secrets`. The row of the start script names the secret store.

## Examples

```text
$ WISHEM_SECRETS_FILE=/tmp/w950/secrets.json node nodejs/wishem/workbench-app/scripts/start.ts --model /tmp/w950/project/workbench/model --scripts /tmp/w950/project/workbench/scripts
wishem: link at ws://127.0.0.1:4747/link
wishem: tool server at http://127.0.0.1:41377/mcp
wishem: secret store at /tmp/w950/secrets.json
wishem: workbench at http://127.0.0.1:5173/
```

```text
PUT /@wishem/secrets/fake-image   Origin: http://127.0.0.1:5173   Content-Type: application/json
{"value":"fake-key-5f2c"}
→ 200 {"names":["fake-image"]}

PUT /@wishem/secrets/Fake_Image   {"value":"fake-key-5f2c"}
→ 400 {"error":"The secret name \"Fake_Image\" is not correct. Use 1 to 64 characters: a to z, 0 to 9, and \"-\", with no \"-\" first."}

GET /@wishem/secrets   (the file holds "not json fake-key-7a91")
→ 500 {"error":"The secret store /tmp/w950/secrets.json is not correct: the text is not valid JSON."}
```

The file after the first `PUT`:

```json
{
  "version": 1,
  "secrets": {
    "fake-image": "fake-key-5f2c"
  }
}
```

## UI

The look follows the Packages panel: the same `Panel`, rows, check, and roles. No new token. The brainstorm was alone (brief of the lead): the panel title `Settings` with the group `Secrets` leaves room for the configuration of a user later (#948).

```text
┌ Settings ─────────────────────────────────────────────┐
│ Secrets                                                │
│ Stored in /home/ada/.config/wishem/secrets.json.       │
│ The workbench never shows a value.                     │
│ fake-image                         [Replace] [Remove]  │
│ retro-diffusion                    [Replace] [Remove]  │
│   New value of retro-diffusion [••••••••] [Save key] [Cancel] │
│ ✓ The key of fake-image is saved.   (role=status)      │
└────────────────────────────────────────────────────────┘

┌ Generator  [Component type] [Needs a key] ──────────────┐
│ Fields   prompt · string                                │
│ Script   scripts/Generator.ts [Hand-written]            │
│ Secrets  fake-image [Needs a key]                       │
│          Key of fake-image [••••••••] [Save key]        │
│ Views    GeneratorView · react                          │
│ Used by  1 entity                                       │
└─────────────────────────────────────────────────────────┘
```

New components (each added to the style guide in the same task, specimen file `SecretsSpecimens.tsx`, screenshots `components-secrets-{light,dark}.png`): `SecretKeyForm` (a `Field` with a `TextInput type="password"`, the maker `Button` `Save key`, an optional `Cancel`), `RemoveSecretCheck` (a `Callout` as `RemovePackageCheck`), `SecretList`, `SettingsPanel`. Changed: `ComponentTypePanel` (the row and the badge). The badge `Needs a key` uses `Badge variant='warning'`, and `Stored` uses `success`.

States: loading (`Spinner` and `Reading the secret store`), empty (the text of the spec), error (danger `Callout` with the error text), saving (`Save key` and the field disabled, `Spinner` in the button), refused (the error under the field, `aria-invalid`, `role="alert"`), removing (both buttons of the check disabled), light and dark. With no link (`port` undefined), the panel still works, because it uses HTTP.

Narrow (below 640 pixels): each row wraps; the buttons go under the name; the form takes the full width; no horizontal scroll.

Keyboard and focus: the spec gives the order and the focus moves. Escape closes an open form or check. The focus ring is the ring of the catalog.

## Security

- No route gives a value. Only `SecretStore.get` gives values, and no route calls it.
- `PUT` and `DELETE` need a local `Origin`, so a foreign web page cannot change the store. A foreign page cannot read the answer of a `GET`, because the server sends no CORS header for it.
- The file has the mode 0600 and the folder 0700. The process of the workbench runs as the user, so a script of a project can still read the file if it runs with no permission model. The workbench script process and the product construct process run with the permission model and have no read path to the store.
- The agent has no file tool (`--tools ''`) and no tool that reads the store.
- A value is never in an input, a part, a file of the project, a line of the terminal, or an error text. The test of each route and the test of the record check it.

## Failure Modes

| Failure                                           | Behavior                                               | Recovery                           |
| ------------------------------------------------- | ------------------------------------------------------ | ---------------------------------- |
| The file is not JSON or has a wrong form          | each route gives 500 with the fixed reason; no write   | the person corrects the file       |
| The folder cannot be made or written              | `PUT` and `DELETE` give 500 with the code of the error | the person corrects the folder     |
| The process ends between the write and the rename | the file keeps the earlier text; a `.tmp` file stays   | the next change works; remove .tmp |
| Two workbench processes change the store together | each change reads, then renames; the last rename wins  | set the lost key again             |
| A hand edit while the page is open                | the page reads the names again on window focus         | none needed                        |
| A `PUT` of the same value two times               | idempotent: the file holds the same value              | none needed                        |
| A `DELETE` of a name that is gone                 | 404 with the error text                                | none needed                        |

## Migration Plan

No migration. The store starts as no file. A sidecar with no `secrets` loads as on `main`, and its generated file does not change.

## Package Impact

| Package                            | Published or private | Bump  | Why                                                       |
| ---------------------------------- | -------------------- | ----- | --------------------------------------------------------- |
| `@thrashplay/wishem-core`          | private              | minor | `secretNameProblem`, `SECRET_NAME_PATTERN`                |
| `@thrashplay/wishem-scripts`       | private              | minor | the key `secrets`, `parseSecretNames`, the type `Secrets` |
| `@thrashplay/wishem-host-nodejs`   | private              | minor | the subpath `secret-store`                                |
| `@thrashplay/wishem-workbench-app` | private              | minor | the routes, the start line, the panels, the style guide   |
| `@thrashplay/wishem`               | private              | patch | the installed workbench ships the panel `Settings`        |
| `@thrashplay/wishem-docs-check`    | private              | patch | the architecture document                                 |

No published package changes.

## The test guide

The expected results are the results after the change. The fixture `workbench-app/tests/fixtures/secrets/` holds a workbench model with the component type `Generator` (one string field `prompt`) and one entity, and the workbench script `Generator` (a pure handler of `start`) whose sidecar holds `"secrets": ["fake-image"]`.

1. Run `mkdir -p /tmp/w950 && cp -r nodejs/wishem/workbench-app/tests/fixtures/secrets /tmp/w950/project`. Run `WISHEM_SECRETS_FILE=/tmp/w950/store/secrets.json node nodejs/wishem/workbench-app/scripts/start.ts --model /tmp/w950/project/workbench/model --scripts /tmp/w950/project/workbench/scripts`. The terminal shows `wishem: secret store at /tmp/w950/store/secrets.json`. `ls /tmp/w950/store` fails.
2. Open the page. The panel `Settings` shows `No secrets yet. …`. In the product panel, select the model `Workbench`, select the entity, and open the type `Generator`. The header shows `Needs a key`, and the row `Secrets` shows `fake-image` with `Needs a key`.
3. Type `abc` in `Key of fake-image` and press `Save key`. The field shows the rule of a value. Type `fake-key-5f2c` and press `Save key`. The line `The key of fake-image is saved.` shows, the header has no `Needs a key`, the row shows `Stored`, and the panel `Settings` lists `fake-image`.
4. Run `stat -c %a /tmp/w950/store /tmp/w950/store/secrets.json`. It prints `700` and `600`. `cat` of the file shows the JSON of the Examples. `grep -r fake-key-5f2c /tmp/w950/project` prints nothing.
5. In `Settings`, press `Replace` of `fake-image`, type `fake-key-7a91`, and press `Save key`. The file holds `fake-key-7a91`. Search the page for `fake-key` (Ctrl+F): no match.
6. Press `Remove` of `fake-image`, then `Remove` in the check. The list shows the empty text, the focus is on `Secrets`, and the panel of `Generator` shows `Needs a key` again.
7. Write `{"version":1,"secrets":{"fake-image":"fake-key-9b03"}}` to the file in a text editor. Click into the page. The panel of `Generator` shows `Stored`, and `Settings` lists `fake-image`.
8. Write `not json fake-key-9b03` to the file. Click into the page. `Settings` shows the danger callout `The secret store /tmp/w950/store/secrets.json is not correct: the text is not valid JSON.` The page text holds no `fake-key`.
9. Stop the workbench with Ctrl+C. `grep -r fake-key /tmp/w950/project` prints nothing, and the terminal output holds no `fake-key`.

Automated tests:

- `workbench-app/tests/secrets.guide.spec.ts` (Playwright, e2e mode `--secrets`, port 4206, `WISHEM_SECRETS_FILE` in `.e2e-secrets/`) does steps 2 to 8 with the axe check of both panels. The hand edits of steps 7 and 8 write the file from the test and then send the `focus` event. Limits: the load of the page 30 s (expected 5 s), each of the twelve waits for a state 10 s (expected under 1 s); the sum is 150 s; the test timeout is 240 s.
- `workbench-app/src/start.secrets.test.ts` (real start in the test process, Node.js 24 and 26) does steps 1, 3 to 5, and 9 through the routes: the start line, no file after the start, the answers, the modes, and no value in the answers, the logged lines, `hub.record()`, `hub.read()`, and each file under a temporary project. Limits: the start 30 s (expected 8 s), each request 5 s (expected under 0.2 s); the test timeout is 90 s. The test closes the workbench also on a failure.

## Other work and open bugs

Shared files (design-record.md has the merge order of each):

- #949 (apply): `scripts/src/types.ts`, `src/index.ts`, `src/script-types.ts`, `scripts/README.md`, `workbench-app/scripts/start.ts`, `docs/architecture/` (`render.mjs`, `README.md`, SVG files), `docs/concepts.md`, `docs/glossary.md`, `nodejs/wishem/CLAUDE.md`.
- #1264 (plan final; `TaskMark` gets `path`): `docs/concepts.md`, `docs/glossary.md`.
- #951 (planned now) and #1221 (Bug, open): `ComponentTypePanel.tsx`, `ComponentTypeTool.tsx`, `ComponentTypePanelSpecimens.tsx`. This change puts its specimens in the new `SecretsSpecimens.tsx` and does not fix #1221.
- #971 (apply, port 4204) and #973 (plan, port 4205): `scripts/e2e-server.ts`, `playwright.config.ts`, `src/e2e-server.modes.test.ts`, `tests/style-guide.spec.ts`, `docs/architecture/render.mjs`; #973 also `docs/flow/ports.md`, `.gitignore`, `docs/designer-guide.md`. This change uses port 4206.
- Open bugs: #1222 and #1224 can make the UI runs of Task 3 fail at random; #1063 and #1039 (servers left after a cut run) apply to the new e2e mode; #943: Task 2 keeps that label. The change fixes none of them.

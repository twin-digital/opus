# Design

## Context

See proposal.md for the reason and the split with #1272. Issue #948 is the brief; its **Agreed** items bind this design. design-record.md has the state of `main`, D7, D8, and the other work. The page gets and sets a secret over HTTP routes, not over the link, because a value in an input, a part, or a file breaks the rule of #948.

## Goals / Non-Goals

**Goals:** Tasks 1 to 3 of the outline: the declared secrets, the secret store and its routes, the panel `Settings`, and `Needs a key`. **Non-Goals:** each item that moved to #1272; the keychain of the operating system; a route or tool that gives a value.

## Decisions

### D1. The rule of a secret name is in `core`

`secretNameProblem(name: unknown): string | undefined` is in the root entry of `@thrashplay/wishem-core`, next to `packageNameProblem`. `scripts`, `host-nodejs`, and `workbench-app` use it, so the three places give one text. Reason: `host-nodejs` does not depend on `scripts`.

### D2. The sidecar key `secrets`

`parseSecretNames(file, sidecar)` of the root entry of `scripts` gives `{ names, problem? }`. `parseScriptSidecar` throws a `ScriptError` with the problem, and `script-status.ts` of the page shows it. The check order: not a list of 1 to 16 entries, then each name (`secretNameProblem`), then a name two times. The problem text is the text of `secretNameProblem` with the prefix `<file>: ` and a lowercase first letter. An entry that is not a string gives `a secret name is text. Use 1 to 64 characters: …` (the spec has the full text), and no text holds the entry. `ScriptSidecar.secrets` and `LoadedScript.secrets` are optional (absent means none), so the 38 test files that build a `LoadedScript` stay as they are. `parseScriptSidecar` sets `secrets` only when declared, and `checkScripts` copies it. #1272 puts it into `TaskMark`.

### D3. The generated type `Secrets`

`renderScriptTypes` adds, after `Handlers`, one block only when the sidecar declares secrets:

```ts
/** The secrets that the sidecar declares. */
export type Secrets = 'fake-image' | 'retro-diffusion'
```

A sidecar with no secrets gives the same text as on `main`, so `generate --check` of each current file stays current. `scriptSidecarTypes` calls `parseSecretNames` on both paths, with and without `props`, and passes the names to `renderScriptTypes`. So the first generation of a new sidecar with `secrets` and no `props` writes `Secrets` and reports a bad name. `Handlers` does not change: #1272 passes `Secrets` as the generic `S` of #949.

### D4. The secret store

`host-nodejs/src/secret-store.ts` (subpath `@thrashplay/wishem-host-nodejs/secret-store`). Reason for `host-nodejs`: it holds the files of Wishem in Node.js, and the parents of the task processes of #1272 already depend on it.

- `secretStoreFile(env, home, platform)` gives the place of the spec and reads no file. An empty `WISHEM_SECRETS_FILE` counts as not set. A relative one throws `SecretStoreError`, so the start stops with its text. With no `APPDATA` on Windows, the place is under `~/AppData/Roaming`.
- Read: `ENOENT` gives an empty store. Each other read error, a text that is not JSON, or a wrong form (also a name key or a value that breaks its rule) gives `SecretStoreError` with a fixed reason. No error holds `error.message` of `JSON.parse`, which can quote the text.
- Change (`set`, `remove`): a queue of one promise runs one change at a time. The change reads the file, changes one entry, makes the folder (`mkdir`, recursive, mode 0700), writes `<file>.<pid>.<8 hex>.tmp` (flag `wx`, mode 0600), calls `fsync`, and renames it over the file. On an error it removes the temporary file and throws. On Windows it sets no mode.
- `beforeRename` is an option for tests only: a hold point between the write and the rename.
- `secretValueProblem(value)`: 8 to 4096 characters, no U+0000 to U+001F, no U+007F. Reason for 8: a short value would make the guard of #1272 refuse common text. No trim: a space is a valid character.

### D5. The routes

`workbench-app/scripts/secret-routes.ts` holds `createSecretRoutes(store, { pageOrigin, maxBodyBytes? })`, a handler that gives `false` for a different path, as `createImportHandler` does. `pageOrigin()` gives `http://127.0.0.1:<port>`, the address of the line `wishem: workbench at`; `start.ts` reads the port of the Vite server at each request, and `secretsPlugin` mounts the handler.

The order of the checks: path, method (405 with `Allow`), host and origin, name, content type, length (`Content-Length` and the count of the bytes read, limit 16384), JSON, shape, value, store.

- **Host and origin.** The `Host` header MUST equal the host and port of `pageOrigin()`. A `GET` has no `Origin`, or the exact `pageOrigin()`. A `PUT` and a `DELETE` need the exact `pageOrigin()`. Else the answer is 403 with `The request is not from the page of the workbench.` and no name. The handler does not use `isAllowedOrigin` and does not rely on the CORS of Vite. Reason: Vite adds CORS headers for each local origin before the plugins run, so a page on another local port could else read the names. The host check of Vite (`allowedHosts`) also runs before the plugins and stops DNS rebinding.
- **Fixed texts.** 415 `The content type must be application/json.`; 413 `The body has more than 16384 bytes.`; 400 `The body is not JSON.` and `The body is not { "value": "<text>" }.`; 405 `The method is not allowed.` The code never puts `error.message` of `JSON.parse`, the body, or the value in an answer or a line.
- A browser sends no `Origin` for a `GET` of the same origin, so that case is correct. Each answer has `Cache-Control: no-store`, and `Connection: close` on an error. The handler logs no line.

### D6. The page

- `src/tools/use-secrets.ts` (`useSecrets()`): one shared store of the page with `{ status: 'loading' | 'ready' | 'error', file, names, error }`. It reads `GET` at the first use, on the `focus` event of the window, and after each `PUT` and `DELETE`. While `loading`, the component type panel shows `Spinner` with `Reading the secret store`; on `error`, the error text; each with no badge and no form. `save(name, value)` and `remove(name)` give `{ ok: true } | { ok: false, error }`. It keeps no value after the request.
- `SettingsTool` reads `useSecrets()` and draws `SettingsPanel` with `SecretList`, `SecretKeyForm`, and `RemoveSecretCheck`.
- `ComponentTypeTool` gives `ComponentTypePanel` the declared names (`scriptStatus` calls `parseSecretNames`), the stored names, and `onSaveKey`. The panel draws the row `Secrets`, the badge, and a `SecretKeyForm` for each missing name while the store is `ready`.
- `Page.tsx` puts `SettingsTool` after `PackagesTool` in both layouts.

### D7. The place of the secret guard (record for #1272)

The guard is in the parent of the task process, before the result is an input, not in the update subsystem of #948. Reason: design-record.md.

### D8. Question 2 of #948: a task of a distributed product (record)

A product build reads the secret store of the user who runs it (#1272). On the computer of an end user, a task that declares a secret fails with `The secret "<name>" is not in the secret store.` Text: design-record.md.

## Interfaces

`@thrashplay/wishem-core` (root, no Node.js API):

```ts
export const SECRET_NAME_PATTERN: RegExp // /^[a-z0-9][a-z0-9-]{0,63}$/
export const secretNameProblem: (name: unknown) => string | undefined
```

`@thrashplay/wishem-scripts` (root, no Node.js API):

```ts
export const MAX_SECRETS = 16
export const parseSecretNames: (file: string, sidecar: unknown) => { names: readonly string[]; problem?: string }
export interface ScriptSidecar {
  readonly componentType: Id
  readonly props: PropMap
  readonly secrets?: readonly string[] // absent: none
}
export interface LoadedScript {
  /* ... */ readonly secrets?: readonly string[] // absent: none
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
  get(names: readonly string[]): Promise<Readonly<Record<string, string>>>
  set(name: string, value: string): Promise<void>
  remove(name: string): Promise<boolean>
}
export const createSecretStore: (options: SecretStoreOptions) => SecretStore
```

`workbench-app` (scripts, not exported):

```ts
export const SECRETS_PATH = '/@wishem/secrets'
export const createSecretRoutes: (
  store: SecretStore,
  options: { pageOrigin: () => string; maxBodyBytes?: number },
) => (request: IncomingMessage, response: ServerResponse) => Promise<boolean>
// StartOptions gets: secretsFile?: string. With VITEST set and no file, the start throws.
```

HTTP (JSON): `GET` → `{ file, names }`; `PUT` body `{ value }` → `{ names }`; `DELETE` → `{ names }`; an error → `{ error }`.

## Data Model

New: the secret store (persisted), `SecretStore`. Modified: `ScriptSidecar`, `LoadedScript`.

```mermaid
erDiagram
  SECRET_STORE_FILE ||--o{ SECRET : holds
  SECRET_STORE_FILE { int version }
  SECRET { string name PK "secret name rule" string value "8..4096 characters" }
```

```mermaid
classDiagram
  class ScriptSidecar { componentType; props; secrets?: string[] }
  class LoadedScript { name; componentType; props; handlers; secrets?: string[] }
  class SecretStore { file; names(); get(names); set(name, value); remove(name) }
  ScriptSidecar ..> LoadedScript : checkScripts copies secrets when declared
  LoadedScript ..> SecretStore : #1272 reads the declared names
```

## Sequence

```mermaid
sequenceDiagram
  participant P as Page
  participant V as Vite server (workbench process)
  participant S as Secret store (file of the user)
  P->>V: GET /@wishem/secrets (no Origin)
  V->>S: read
  S-->>V: names
  V-->>P: 200 { file, names }
  P->>V: PUT /@wishem/secrets/fake-image { value } (Origin of the page)
  V->>S: read, write .tmp (0600), fsync, rename
  V-->>P: 200 { names }
  alt foreign origin, bad value, or store not correct
    V-->>P: 403, 400, or 500 { error } (no value)
  end
```

## C4 diagrams

Container level, the changed part. New: the container "Secret store [file]" and the relationships below; the rest stays as in `docs/architecture/README.md`. #1272 adds the relationship from the product process of a build.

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

Component diagram of the workbench process: new relationship from the Vite development server to the secret store (outside the boundary) "Reads and writes the secrets [file system]". The rows of the Vite development server and the start script name the routes and the store.

Component diagram of the page: the new component "Settings panel" (the page then has twelve components) with the relationship to the workbench process "Gets the names, sets and removes secrets [HTTP]" and the relationship to the catalog. The type panel tool uses the same hook, so the row of the Settings panel names it.

## Examples

```text
$ WISHEM_SECRETS_FILE=/tmp/w950/secrets.json node nodejs/wishem/workbench-app/scripts/start.ts --model /tmp/w950/model --scripts /tmp/w950/scripts
wishem: link at ws://127.0.0.1:4747/link
wishem: tool server at http://127.0.0.1:41377/mcp
wishem: secret store at /tmp/w950/secrets.json
wishem: workbench at http://127.0.0.1:5173/
```

```text
PUT /@wishem/secrets/fake-image   Origin: http://127.0.0.1:5173   Content-Type: application/json
{"value":"fake-key-5f2c"}
→ 200 {"names":["fake-image"]}

PUT /@wishem/secrets/fake-image   Origin: http://127.0.0.1:4770   {"value":"fake-key-5f2c"}
→ 403 {"error":"The request is not from the page of the workbench."}
```

## UI

The look follows the Packages panel: the same `Panel`, rows, check, and roles. No new token. The panel `Settings` has the group `Secrets`: the file, one row for each name (`Replace`, `Remove`), the open form or check, and the line of the outcome. The row `Secrets` of the component type panel follows the row `Script`: each declared name with its badge, and the form `Key of <name>` with `Save key` for each missing name.

New components, in the style guide of the same task (`SecretsSpecimens.tsx`, `components-secrets-{light,dark}.png`): `SecretKeyForm` (`Field`, `TextInput`, maker `Button` `Save key`, optional `Cancel`), `RemoveSecretCheck` (a `Callout` as `RemovePackageCheck`), `SecretList`, `SettingsPanel`. Changed: `ComponentTypePanel`. `Needs a key` is a `warning` badge, and `Stored` a `success` badge.

States: loading (`Spinner`, `Reading the secret store`), empty, error (danger `Callout`), saving (field and `Save key` disabled, `Spinner`), refused (text under the field, `aria-invalid`, `role="alert"`), removing (buttons of the check disabled), light and dark.

Accessible names: `Replace <name>`, `Remove <name>`, `Save key of <name>` (visible text `Replace`, `Remove`, `Save key`), and `Remove the secret <name>` for the button of the check. Each password field has `type="password"`, `autocomplete="new-password"` (`off` does not stop the offer of a password manager), `spellcheck="false"`, and `autocapitalize="off"`.

Narrow (below 640 pixels): each row wraps; the buttons go under the name; the form takes the full width; no horizontal scroll.

Keyboard and focus: the specs give the order and the moves. Escape closes a form or check.

## Security

- No route gives a value: only `SecretStore.get` does, and no route calls it. The routes accept the exact origin and host of the page (D5), so a page on another local port, a built game, or a web page gets 403 and reads no name.
- A local program can still send `PUT` or `DELETE` with a forged `Origin`. This includes a task process of #949 that has network permission. It cannot read a value, but the store loses its integrity. #1272 keeps this in mind.
- The file has the mode 0600 and the folder 0700. The process of the workbench runs as the user, so a script of a project can still read the file if it runs with no permission model. The script process and the product construct process run with the permission model and have no read path to the store.
- The agent has no file tool (`--tools ''`) and no tool that reads the store. A person adds the key `secrets` of a new script by hand (design-record.md).
- A value is never in an input, a part, a file of the project, a line of the terminal, or an error text. Tests check each route and the record.
- Code that runs in the page, also a project view or a product view, has the origin of the page. It can read the file and the names, and replace or remove a secret. It cannot read a value. #1272 keeps this in mind.
- No test reads the store of the user (see "The test guide").

## Failure Modes

| Failure                                     | Behavior                                              | Recovery               |
| ------------------------------------------- | ----------------------------------------------------- | ---------------------- |
| The file is not JSON or has a wrong form    | each route gives 500 with the fixed reason; no write  | the person corrects it |
| The folder cannot be made or written        | `PUT` and `DELETE` give 500 with the code             | the person corrects it |
| The process ends between write and rename   | the file keeps the earlier text; a `.tmp` file stays  | the next change works  |
| Two workbench processes change the store    | each change reads, then renames; the last rename wins | set the lost key again |
| A `PUT` twice, or a `DELETE` of a gone name | `PUT` is idempotent; `DELETE` gives 404               | none needed            |

## Migration Plan

No migration. The store starts as no file. A sidecar with no `secrets` loads as on `main`, and its generated file does not change.

## Package Impact

| Package                            | Private | Bump  | Why                                                       |
| ---------------------------------- | ------- | ----- | --------------------------------------------------------- |
| `@thrashplay/wishem-core`          | yes     | minor | `secretNameProblem`, `SECRET_NAME_PATTERN`                |
| `@thrashplay/wishem-scripts`       | yes     | minor | the key `secrets`, `parseSecretNames`, the type `Secrets` |
| `@thrashplay/wishem-host-nodejs`   | yes     | minor | the subpath `secret-store`                                |
| `@thrashplay/wishem-workbench-app` | yes     | minor | the routes, the start line, the panels, the style guide   |
| `@thrashplay/wishem`               | yes     | patch | the installed workbench ships the panel                   |
| `@thrashplay/wishem-docs-check`    | yes     | patch | the architecture document                                 |

No published package changes.

## The test guide

The expected results are the results after the change. The fixture `workbench-app/tests/fixtures/secrets/` holds a workbench model with the type `Generator` (field `prompt`) and one entity, and the script `Generator` whose sidecar holds `"secrets": ["fake-image"]`.

1. Copy the fixture to `/tmp/w950/project`. Copy `nodejs/wishem/sample-product/model` to `/tmp/w950/product`. Run `WISHEM_SECRETS_FILE=/tmp/w950/store/secrets.json node nodejs/wishem/workbench-app/scripts/start.ts --model /tmp/w950/project/workbench/model --scripts /tmp/w950/project/workbench/scripts --product /tmp/w950/product --no-view-types`. The terminal shows `wishem: secret store at /tmp/w950/store/secrets.json`. `ls /tmp/w950/store` fails.
2. Open the page. The panel `Settings` shows `No secrets yet. …`. In the product panel, select the model `Workbench`, select the entity, and open the type `Generator`. The header shows `Needs a key`, and the row `Secrets` shows `fake-image` with `Needs a key`.
3. Type `abc` in `Key of fake-image` and press `Save key`. The field shows the rule of a value. Type `fake-key-5f2c` and press `Save key`. The line `The key of fake-image is saved.` shows, the browser offers no save of a password, the header has no `Needs a key`, the row shows `Stored`, and the panel `Settings` lists `fake-image`.
4. Run `stat -c %a /tmp/w950/store /tmp/w950/store/secrets.json`. It prints `700` and `600`. `cat` of the file shows the JSON of the Examples. `grep -r fake-key-5f2c /tmp/w950/project` prints nothing.
5. In `Settings`, press `Replace` of `fake-image`, type `fake-key-7a91`, and press `Save key`. The file holds `fake-key-7a91`. Search the page for `fake-key` (Ctrl+F): no match.
6. Press `Remove` of `fake-image`, then `Remove` in the check. The list shows the empty text, the focus is on `Secrets`, and the panel of `Generator` shows `Needs a key` again.
7. Write `{"version":1,"secrets":{"fake-image":"fake-key-9b03"}}` to the file in a text editor. Click into the page. The panel of `Generator` shows `Stored`, and `Settings` lists `fake-image`.
8. Write `not json fake-key-9b03` to the file. Click into the page. `Settings` shows the danger callout `The secret store /tmp/w950/store/secrets.json is not correct: the text is not valid JSON.` The page text holds no `fake-key`.
9. Stop the workbench with Ctrl+C. `grep -r fake-key /tmp/w950/project` prints nothing, and the terminal output holds no `fake-key`. `git status --short` in the checkout prints nothing.

Automated tests (the limits are in tasks.md):

- `tests/secrets.guide.spec.ts` (Playwright, e2e mode `--secrets`, port 4206; the mode mounts a copy of the sample product, as step 1 does) does steps 2 to 8 with the axe check and a 320 by 720 pixel check of both panels. The hand edits write the file from the test and then send the `focus` event.
- `src/start.secrets.test.ts` (real start, Node.js 24 and 26) does steps 1, 3 to 5, and 9 through the routes, and checks that no answer, line, `hub.record()`, `hub.read()`, or file of the project holds a value.
- No test reads the store of the user. A setup file sets `WISHEM_SECRETS_FILE` for each test worker, `start.ts` throws when `VITEST` is set and no file is set, and `scripts/e2e-server.ts` gives each mode its own file.

## Other work and open bugs

design-record.md lists the shared files and the merge rule of each: #949, #956, #951, #1221, #971, #973, #1264, and the open bugs #1222, #1224, #1063, #1039, and #943. This change uses port 4206.

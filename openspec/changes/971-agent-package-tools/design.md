# Design

## Context

See `proposal.md` for the reason. #969 made the part `packages` (`core/src/packages.ts`), its inputs, the package storage with its install queue (`host-nodejs/src/package-storage.ts`), and the Packages panel. A tool of the tool server sends inputs through the port of the wish session (`agent/src/tools/change.ts`, `submit`), so the source of each input is the wish ID. The part `agent` (`agent/src/wishes/wish-list.ts`) holds the wishes; the agent subsystem (`agent/src/runner/attach.ts`) runs a wish, reports it, and stops it. The wish dock (`workbench-app/src/tools/WishTool.tsx`, `components/WishTurn.tsx`) shows each wish of the part. The pinned pnpm runs only in the launcher (`workbench-archive/src/launcher/pnpm.ts`), which gives the workbench the option `packages` (`ProjectPackages` of `workbench-app/scripts/start.ts`).

`design-record.md` holds the reconciliation with #967, the alternatives, the probe facts, the whole container diagram, and the open work.

## Goals / Non-Goals

**Goals:** each item of the scope of #971, and the answers to timeout, stop, removal of an imported package, undo, rewind, replay, and a second request (D8).

**Non-Goals:** a list of packages that need no approval (#967); a change of the install or its options (#969); the `.npmrc` check (#1241, D2); the read paths of each side (#1199); install scripts of the dependencies of a package (D2).

## Decisions

### D1: A request is state of the part agent

The request and its answer are inputs, so the record holds them, a replay gives the same part (R3), and the tool and the page communicate only through the hub (R20).

- `agent/ask { wish, name, range, side, version, size, dependencies, installScript }`. Source: the wish. The part adds `{ seq, ..., status: 'waiting' }` to `requests` of the entry. Refusals: see the spec `wishem/agent/wish-list`. The checks of the name, the range, and the side are `packageNameProblem`, `rangeProblem`, and `sideProblem` of `core`. `version`: a text of at most 64 characters of `[0-9A-Za-z.+-]`. `size`: a non-negative integer or `null`. `dependencies`: a non-negative integer. `installScript`: a boolean.
- `agent/approve { wish, seq, answer }` with `answer` `allow`, `deny`, or `expired`. The source rules of the spec stop the agent from an answer to its own request (`isWishId(source)` refuses `allow` and `deny`).
- `applyStop` sets a waiting request to `stopped`. `setEntry` keeps `current.requests`, and for an end status (`done`, `stopped`, `failed`) sets a waiting request to `stopped`. `parseKept` reads `requests` of a kept entry with the same checks.
- At most 20 requests in an entry, so the part stays small.

### D2: The metadata comes from `pnpm view` (question 3 of #967)

`viewPackage({ root, spec, signal, limitMs })` of `workbench-archive/src/launcher/pnpm.ts` runs `process.execPath` with the pinned `bin/pnpm.mjs` (or `WISHEM_TEST_PNPM`), the arguments `view`, `<name>@<range>`, `--json`, in the root of the project, with no shell, in its own process group, with a limit of 30 seconds (kill the group at the limit, at the abort, and at the end). It reads the standard output as JSON. When the output is an array, it takes the last item. It gives:

```ts
type ViewResult =
  | {
      ok: true
      version: string
      size: number | null
      dependencies: number
      installScript: boolean
      published: string | null
    }
  | { ok: false; reason: string } // the message of pnpm (`error.message` of the JSON), the limit, or the exit code
```

- `size` is `dist.unpackedSize` when it is a non-negative integer, else `null`. `dependencies` is the number of keys of `dependencies`. `installScript` is true for `scripts.preinstall`, `scripts.install`, `scripts.postinstall`, `gypfile: true`, or `hasInstallScript: true`. `published` is `time[version]`.
- Reasons: the view uses the same pnpm, the same `.npmrc` files, the same registry, and the same authentication as the install, so the version that the designer sees is the version that the install gets. It runs no script. A probe on this branch (`design-record.md`) showed that pnpm 11.25.0 runs `view` itself (no npm), reads `pnpm_config_registry`, gives `scripts`, `time`, and `dist`, and gives the highest version of a range as one object.
- A version younger than 24 hours is refused by the tool (the install refuses it with `--config.minimum-release-age-strict=true`, #969 D5). The tool compares `published` with `Date.now()` of the tool server.
- The size is the unpacked size of the package only. The dependencies are given as a number. An install script of a dependency is not found before the install; it does not run (`--ignore-scripts`).
- No `.npmrc` check (#1241): the view reads the files that the install reads. When #1241 adds a check before each pnpm run, that check also runs before `viewPackage`; `viewPackage` takes the same `root` for this reason.
- The name and the range pass the checks of `core` first, so no argument starts with `-` and none has a space other than in a range. The arguments are an array.

`ProjectPackages` (launcher and `workbench-app`) gets `view: (request: { name: string; range: string; signal: AbortSignal }) => Promise<ViewResult>`. `startWorkbench` passes `packages: { root, view }` to `startToolServer`. Tests give a fake `view`.

### D3: The tool addPackage

`agent/src/tools/packages.ts`. The steps:

1. Check the session (`SESSION_CLOSED`), the part `packages` (the error of the spec), and the arguments.
2. When `dependencies[name]` of the side equals `range`, go to step 7 with `unchanged: true`.
3. `view` (D2). An error or a young version ends the tool (texts of the spec).
4. `holdBeforeSubmit('addPackage')`, then `agent/ask` through the port. A refused ask gives `The workbench refused the request. <problems>`.
5. Wait for the request `seq` to leave `waiting` (D5). `denied`, `expired`, `stopped`: the error of the spec, with `value: { ok: false, answer }`.
6. `packages/add` through the port (`submit` of `change.ts` with its refusal texts). Wait for the install (D5).
7. The result (D4).

The value of a success:

```json
{
  "ok": true,
  "seq": 57,
  "name": "simplex-noise",
  "side": "product",
  "version": "4.0.3",
  "install": "installed",
  "entryPoints": [
    { "specifier": "simplex-noise", "types": "product/node_modules/simplex-noise/dist/esm/simplex-noise.d.ts" }
  ],
  "types": "package",
  "typesText": "export declare function createNoise2D(random?: RandomFn): NoiseFunction2D;\n..."
}
```

With an install script, `warnings` holds the line of the spec. With `types: "none"`, `text` adds `The package has no types. Add @types/<name> with addPackage, or write declare module '<name>' in a .d.ts file of the scripts folder.`

### D4: The entry points and the types

- The tool reads `<root>/<side>/node_modules/<name>/package.json` (the real path must be under `<root>`; else `entryPoints` is empty). `exports`: a text or an object with a condition key gives `.`; an object with `.`-keys gives each key, with `*` keys as written; no `exports`: `.`. The specifier is `<name>` for `.` and `<name>/<sub>` for `./<sub>`.
- The code checker gets a request `resolvePackage({ target files, specifiers })`. The check process resolves each specifier with `ts.resolveModuleName` from a file in the scripts folder of the side, with the options of a script check (the same `resolveOne` rules as `checkScript`), and gives the resolved file or `null` for each specifier. `types` is `types-package` when the first resolved file is under `@types/`, `package` when it is under the folder of the package, and `none` when each file is `null`.
- `typesText`: the tool reads the first resolved file (under `<root>`, at most 16384 characters plus the cut line). The paths are relative to the root of the project.
- With no scripts folder for the side, `entryPoints` gives each `types` as `null` and `types` as `none`.

### D5: The waits of a tool

- `waitForAnswer(port, wish, seq, closed)`: subscribe to the port, read the part `agent` after each `applied` event and at the start, and end when the request is not `waiting`, or when the session closes (`closed` is a new promise of the session, `ToolContext.whenClosed`). No own time limit: the agent subsystem owns the limit of 10 minutes (D6).
- `waitForInstall(port, after, closed, limitMs = 360000)`: end at the first state of the part `packages` from an input with `seq > after` whose `install.status` is `installed` or `failed`. #969 D4 reports only when the files of the part still equal the basis, so this report holds the add. The limit gives `The install did not end in 360 seconds. The package stays in <side>/package.json.`
- Each wait unsubscribes at the end, also on a close.

### D6: The agent subsystem

- The reader subscription also takes `agent/ask` and `agent/approve` (applied). At an `agent/ask` of the running wish, the subsystem clears the wish timer and keeps the time that is left, and starts the request timer (`approvalLimitMs`, default 600000, `AgentOptions.approvalLimitMs` for tests). At the request timer, it sends `agent/approve { wish, seq, answer: 'expired' }`. At an answer, a stop, a rewind, or the end, it clears the request timer and starts the wish timer again with the time that is left.
- `changesOf` and `sessions.answer()` skip inputs whose type starts with `agent/`. `changedTargets` of `reply.ts` adds `packages/add` and `packages/remove` by `payload.side`.
- The Claude adapter spawns with `env: { ...process.env, MCP_TOOL_TIMEOUT: '1200000' }` (10 min request + 6 min install + 30 s view, rounded up). The fake records `MCP_TOOL_TIMEOUT` in its record (`mcpToolTimeout`).

### D7: removePackage

`removePackage { name, side }`: the checks of D3 step 1; the error of the spec when neither field names it; `submit` of `packages/remove`; the warnings from `packageImports` over each script of the code part of the side (the scripts folder of the side, `.ts` files, sorted by path); `waitForInstall`. The value: `{ ok, seq, name, side, install, warnings? }`. A failed install gives an error with the message and the lines.

### D8: The cases of #971

- **Timeout:** 10 minutes with no answer gives `expired` (D6), and the tool result of the spec. The wish goes on.
- **Stop during a wait:** `agent/stop` sets the request `stopped`; the runner closes the session; the wait ends at `whenClosed`; no `packages/add`.
- **Removal of an imported package:** `removePackage` removes it and names each importing script in `warnings`. The script fails to load after Stop and Run (#969). The guide tells the agent to change those scripts in the same wish.
- **Undo:** `packages/add` of the wish is a live input of the wish, so one undo rewinds before the wish, and the storage writes the files and installs again (#969 D7). `agent/ask` and `agent/approve` are not changes (D6).
- **Rewind:** a rewind during a wait stops the wish (`rewound`). A rewind to a position where a request waits: `reconcile` sends the end report of the wish, so `setEntry` sets the request `stopped` (D1).
- **Replay:** the record holds the metadata and the answer, so a replay gives the same part with no pnpm and no wait.
- **Second request while one waits:** the part refuses it (spec); the tool gives `The workbench refused the request. - A package request waits for the designer. Wait for its answer.`
- **Two pages:** the first answer wins; the second is refused, and its page shows the line of the spec.

## Security

- The agent cannot answer its own request: the part refuses `allow` and `deny` from a wish source (D1), and the agent has no tool that sends `agent/approve`.
- No name or range reaches a process before the checks of `core` (D2). The view runs the pinned pnpm with an array of arguments, no shell, in a process group with a limit. It runs no script.
- No install script runs (#969). The request shows the install script, and the result warns.
- The tool reads files only under the root of the project (real paths, D4).
- The texts of a request (name, version) show as string children (no HTML), as each text of the turn.

Tests: hostile names and ranges (Task 3, each value of the spec of `core`); an answer from a wish source (Task 1); recorded arguments of the view (Task 2 with `record-pnpm.mjs`); a link out of the project for the types file (Task 3); `<script>` in a version of a request (Task 1 refusal, Task 5 render).

## Interfaces

```ts
// @thrashplay/wishem-agent: src/wishes/wish-list.ts
export type RequestStatus = 'waiting' | 'allowed' | 'denied' | 'expired' | 'stopped'
export interface PackageRequest {
  seq: number
  name: string
  range: string
  side: 'workbench' | 'product'
  version: string
  size: number | null
  dependencies: number
  installScript: boolean
  status: RequestStatus
}
// WishEntry gets `requests?: readonly PackageRequest[]`.
export type AskPayload = Omit<PackageRequest, 'seq' | 'status'> & { wish: string }
export type ApproveAnswer = 'allow' | 'deny' | 'expired'
// agentInputs gets:
//   ask(payload: AskPayload): Input
//   approve(payload: { wish: string; seq: number; answer: ApproveAnswer }): Input
export const MAX_REQUESTS = 20

// @thrashplay/wishem-agent: src/tools/types.ts
export interface PackageView {
  readonly root: string
  readonly view: (request: { name: string; range: string; signal: AbortSignal }) => Promise<ViewResult>
}
// ViewResult: D2. ToolContext gets `packages?: PackageView`, `packagesPart: string` (default 'packages'),
// and `whenClosed: Promise<void>`. ToolServerOptions gets `packages?: PackageView` and, for tests,
// `installLimitMs?: number`.

// @thrashplay/wishem-agent: src/check/checker.ts
export interface CodeChecker {
  // existing members, and:
  resolvePackage(files: CodeFiles, specifiers: readonly string[]): Promise<(string | null)[]>
}

// @thrashplay/wishem-agent: src/runner/attach.ts
// AgentOptions gets `approvalLimitMs?: number` (default APPROVAL_LIMIT_MS = 600000).

// @thrashplay/wishem (workbench-archive): src/launcher/pnpm.ts
export const viewPackage: (options: {
  root: string
  name: string
  range: string
  signal?: AbortSignal
  limitMs?: number // default 30000
}) => Promise<ViewResult>
// ProjectPackages (launcher) and ProjectPackages (workbench-app scripts/start.ts) get `view`.

// @thrashplay/wishem-workbench-app: src/components/PackageApproval.tsx
export interface PackageApprovalProps {
  request: PackageRequest
  answering?: boolean
  disabledReason?: string
  problem?: string
  onAllow(): void
  onDeny(): void
}
// WishTurnProps gets `requests?: readonly PackageRequest[]` and `approval?: Omit<PackageApprovalProps, 'request'>`
// (for the waiting request). `formatSize(size: number | null): string` in the same file.
```

## Data Model

New: `PackageRequest`. Modified: `WishEntry` (`requests`). The tool reads `PackagesPart` of #969 and does not change it.

```mermaid
classDiagram
  class AgentPart { wishes; used; undo }
  class WishEntry { wish; seq; status; tools; changes; requests }
  class PackageRequest { seq; name; range; side; version; size; dependencies; installScript; status }
  class PackagesPart { files; install; installed }
  AgentPart "1" --> "0..100" WishEntry
  WishEntry "1" --> "0..20" PackageRequest
  PackageRequest ..> PackagesPart : allowed, then packages/add
```

```mermaid
stateDiagram-v2
  [*] --> waiting: agent/ask (the wish)
  waiting --> allowed: agent/approve allow (a person)
  waiting --> denied: agent/approve deny (a person)
  waiting --> expired: agent/approve expired (agent-runner, 10 min)
  waiting --> stopped: agent/stop, or an end report of the wish
  allowed --> [*]
  denied --> [*]
  expired --> [*]
  stopped --> [*]
```

## The main flow

```mermaid
sequenceDiagram
  participant A as Agent process
  participant T as Tool server
  participant L as Launcher pnpm view
  participant H as Workbench construct
  participant R as Agent subsystem
  participant P as Page
  participant S as Package storage
  A->>T: addPackage(simplex-noise, ^4.0.0, product)
  T->>L: view simplex-noise@^4.0.0
  L-->>T: 4.0.3, 108215 bytes, no script
  T->>H: agent/ask (source: wish)
  H-->>R: applied: stop the wish timer, start 10 min
  H-->>P: request waits
  P->>H: agent/approve allow
  H-->>R: applied: clear, restart the wish timer
  H-->>T: allowed
  T->>H: packages/add (source: wish)
  H-->>S: write the files, install
  S->>H: packages/report installed
  H-->>T: installed
  T->>T: resolvePackage (code check process), read the types file
  T-->>A: version, entryPoints, typesText
  Note over P,H: deny, expired, or stop: no packages/add, the tool gives the error
```

## Failure Modes

| Failure                                | Behavior                                                                  | Recovery                          |
| -------------------------------------- | ------------------------------------------------------------------------- | --------------------------------- |
| Registry has no package, or no network | `view` fails; error of the spec; no request                               | The agent tells the designer      |
| `view` hangs                           | killed after 30 s; same error with `pnpm view did not end in 30 seconds.` | Same                              |
| Version younger than 24 hours          | error of the spec; no request                                             | An older range                    |
| No answer in 10 min                    | `expired`; error; the wish goes on                                        | The designer sends the wish again |
| Stop or rewind during the wait         | `stopped`; no `packages/add`                                              | None needed                       |
| Install fails after Allow              | error with message and lines; the add stays                               | `removePackage`, or undo          |
| Install does not end in 360 s          | error of D5; the add stays; the storage goes on                           | The Packages panel shows the end  |
| Two pages answer                       | the first wins; the second is refused                                     | None needed                       |
| The workbench closes during the wait   | the session closes; the tool ends with `SESSION_CLOSED`                   | None needed                       |

`agent/ask` and `agent/approve` are not idempotent; the part refuses a second ask while one waits and a second answer. `packages/add` with the same range changes nothing (#969).

## Examples

A request in the record: `{ "seq": 55, "source": "wish-3b9f…", "type": "agent/ask", "payload": { "wish": "wish-3b9f…", "name": "simplex-noise", "range": "^4.0.0", "side": "product", "version": "4.0.3", "size": 108215, "dependencies": 0, "installScript": false } }`. The answer: `{ "type": "agent/approve", "payload": { "wish": "wish-3b9f…", "seq": 55, "answer": "allow" } }`.

A denial as the tool result: `isError: true`, text `The designer denied with-script. It was not added. Do not ask again in this wish. Say in your reply what needs it.`, `structuredContent: { "ok": false, "answer": "denied" }`.

## Package Impact

| Package                                    | Published | Bump  | Why                                                                                         |
| ------------------------------------------ | --------- | ----- | ------------------------------------------------------------------------------------------- |
| `@thrashplay/wishem-agent`                 | private   | minor | requests in the part, the package tools, the limits, `resolvePackage`, the guide topic      |
| `@thrashplay/wishem-workbench-app`         | private   | minor | the package request in the wish dock, `view` in `start.ts`, the e2e mode, the style guide   |
| `@thrashplay/wishem` (`workbench-archive`) | private   | minor | `viewPackage`, the option `view`, `dist.unpackedSize` of the local registry, the guide test |

No breaking change of a published package. No new package and no new dependency between packages: `agent` already depends on `core` and `scripts` (`packageImports`); check with `render.mjs --check`.

## UI

Option chosen: **the request in the turn of the wish, in the wish dock.** The designer reads the wish there, the prompt box shows **Stop** there, and the dock shows each wish, also one from a component type panel. A dialog would hide the stage, and the Packages panel is below the fold in the main column. Rejected options: `design-record.md`.

```text
┌ Wishes ──────────────────────────────── [Undo last wish] ┐
│ > make the color fill change with smooth noise           │
│   [Waiting for you]                                      │
│   guide · query · addPackage                             │
│ ┌ ⚠ Add simplex-noise to the product? ────────────────┐ │
│ │ Version        4.0.3                                 │ │
│ │ Size           108.2 kB                              │ │
│ │ Dependencies   0                                     │ │
│ │ Install script None                                  │ │
│ │ [Allow] [Deny]                                       │ │
│ └──────────────────────────────────────────────────────┘ │
│ ┌ prompt box (working) ──────────────────────── [Stop] ┐ │
└──────────────────────────────────────────────────────────┘
```

Components (each in the style guide, light and dark; no new token):

- `PackageApproval` (new): `Callout warning` with the title of the spec; a `<dl>` grid (`grid-cols-[auto_1fr] gap-x-3 gap-y-0.5`), terms in `font-mono text-label uppercase text-fg-muted`, values in `font-mono text-ui text-fg`; install script: `Badge warning` `Install script` and the text in `text-small text-fg`, else `None`; buttons `Button maker` `Allow` and `Button neutral` `Deny` (`loading` on the selected one while `answering`; both disabled while `answering` or with `disabledReason`); the problem line `Not answered. <problem>` in `text-small text-danger-text`. The wrapper has `aria-live='polite'`.
- `WishTurn` (changed): the badge `Waiting for you` (`Badge warning`) in the header while a request waits; the waiting request below the tool list; the answered lines (spec) below it, in the working and in the ended state.
- `WishTool` (changed): page state `answering: { seq } | undefined` and `approveLine: { seq, text }`; it sends `agent/approve` with `sendInput`, and moves focus to the prompt box after an answer when the focus was in the request (as `WishDock` moves focus on the undo check).

States: waiting, answering, refused, install script, unknown size, not connected (`disabledReason` `Not connected`), and the answered lines; light and dark. Narrow (320 px): the `<dl>` stays two columns, the values wrap (`break-all` for the name), the buttons wrap. Keyboard: no focus move at the first draw; **Allow** before **Deny**; Enter and Space activate.

## Tests and fixtures

- Real-process tests run with Node.js 24 (`/usr/local/share/nvm/versions/node/v24.16.0/bin/node`) and 26 (`/home/sean/.nvm/versions/node/v26.13.1/bin/node`). The launcher guide test runs with 26 only, as in #969.
- No test calls the public npm registry. `workbench-archive/tests/local-registry.ts` adds `dist.unpackedSize` (the sum of the file sizes of the fixture) to each version, and a fixture flag `"noSize": true` leaves it out. New fixture `typed` (1.0.0, `type: "module"`, `types: "index.d.ts"`, `index.js` with `export const step = () => 2`, and `index.d.ts` with `export declare function step(): number` and comment lines up to 20000 characters, for the cut). `agent/tests/fake-claude.mjs` gets `parallel: true` (it sends each call of `calls` at once and waits for all) for step 10; its MCP client keeps its request limit of 60 s, so no automated wait of a request is longer than 20 s. Unit tests of the agent give a fake `view`.
- A test of a wait waits for an event (the part through the port, the record, a line), never for a fixed time. Each wait has its own limit of at least 3 times the expected time, and the sum is less than the test timeout. A test of the request timer uses `approvalLimitMs` of 300 ms and waits for the `expired` request with a limit of 3 s.
- Hold points: `holdBeforeSubmit('addPackage')` holds before `agent/ask`; `holdInstall` of #969 holds the install after Allow; the scripted adapter `waitAfter` holds the wish after a call.
- A test of a restore (the rewind into a wait) has a restored request status (`waiting` in the record) that differs from the shown status (`stopped`), and a version that differs from the version of the current request.
- Each test with processes kills each process group that it starts, on a pass and on a failure. When the implementer writes such a test after the code, it breaks the code, shows the failing run in the report, and restores the code.
- Known flaky, not changed: #1183, #1205, #1215, #1224.

## The test guide

All results are the results after the change; no step exists on `main`. The automated test is `workbench-archive/tests/agent-packages.guide.test.ts` (one `t.test` for each step, Node.js 26, `bin/wishem.js` after a build, the local registry with a fixed port, a folder first in `PATH` with a `claude` file that runs `agent/tests/fake-claude.mjs`, `WISHEM_FAKE_CLAUDE` with the script of each wish, and a link client that answers). Steps 1 to 4 and 7 are also in `workbench-app/tests/agent-packages.guide.spec.ts` (e2e mode `--agent-packages`, port 4201, the scripted adapter, a fake `view`, and the fake install of `--packages`). Limits (expected time): start 30 s (5 s); a view 10 s (1 s); an install 30 s (2 s); a request to show 10 s (1 s); a wish to end 30 s (3 s); a tick 10 s (1 s). The timeout of each `t.test` is the sum of its waits plus 20 %.

1. Start the registry with `noise`, `typed`, `with-script`, `fresh`, and `png`. `wishem new my-game`; copy the model, `Count.ts`, and its views of the sample product into `product/`. Start the workbench with the registry and the fake Claude command. Press Run. Result: the Packages panel shows no packages.
2. Send the wish `count with noise`; the fake calls `addPackage { name: 'typed', range: '^1.0.0', side: 'product' }`. Result: the turn shows `Waiting for you` and `Add typed to the product?` with `1.0.0`, the size in bytes of the fixture, `0`, and `None`; the record holds `agent/ask` and no `packages/add`.
3. Select **Allow**. Result: `packages/add` with the source of the wish; `Installed`; the tool result has `version` `1.0.0`, `entryPoints` with `product/node_modules/typed/index.d.ts`, `types: "package"`, and `typesText` with the cut line. The fake then writes `Count.ts` with `import { step } from 'typed'` and replies with a `game` change. Result: the count goes up by 2 at each tick after Stop and Run; the turn shows `Allowed: typed 1.0.0 (product).`
4. Send a wish whose fake calls `addPackage` for `with-script` `^1.0.0`. Result: the request shows the badge `Install script` and its text. Select **Deny**. Result: the tool result is the denial with `answer: "denied"`; no `packages/add`; no install line in the terminal; `Denied: with-script 1.0.0 (product).`
5. Send a wish whose fake calls `addPackage` for `fresh` `^1.0.0`, and one for `missing` `^1.0.0`. Result: the error of a young version, and the error of the registry; no request shows.
6. Start a workbench with `WISHEM_TEST_APPROVAL_LIMIT_MS=2000` (read by `start.ts` as `approvalLimitMs`, as `WISHEM_TEST_SCRIPT_HOST_CALL_LIMIT_MS` is). Send a wish whose fake calls `addPackage` for `noise`. Wait for the request, and do not answer. Result: after about 2 s, the turn shows `No answer in 10 minutes: noise 1.0.0 (product).` (the text keeps the real limit); the tool result is the expired error; the wish ends `done` with 0 changes.
7. Send a wish whose fake calls `addPackage` for `noise`; when the request shows, select **Stop**. Result: `Stopped`; `Not answered: noise 1.0.0 (product).`; no `packages/add` in the record.
8. Select **Undo last wish** (the wish of step 3). Result: `product/package.json` has no `typed`; an install runs; `product/node_modules/typed` does not exist; `Count.ts` has its text of step 1.
9. Rewind with a link client to the position after the `agent/ask` of step 3 and before its `agent/approve`. Result: the turn shows no **Allow**, and the request is `Not answered: typed 1.0.0 (product).`; the record after the rewind holds no new `packages/add`. Rewind to the end position of step 3. Result: `Allowed: typed 1.0.0 (product).` again.
10. Send a wish whose fake calls `addPackage` for `noise` and, at once, a second `addPackage` for `png` (the fake sends both calls without a wait). Result: the second gives the refusal of a second request; one request shows.
11. Send a wish whose fake calls `removePackage` for `typed` after `Count.ts` imports it again. Result: the warning names `scripts/Count.ts`; no request shows; `Installed`.
12. Manual step with the real model (not automated): `wishem workbench` with the real `claude` command; send "make the color fill change with smooth noise". Result: the agent reads the topic `packages`, asks for `simplex-noise`, the request shows the real size, and after **Allow** the agent writes a product script that imports it. Wait 5 minutes before Allow once, and check that the Claude command does not end the tool call (`MCP_TOOL_TIMEOUT`).

## Open work in the same files

- **#955** (`955-asset-list-field`, in apply): it changes `agent/src/mcp.ts`, `tools/schemas.ts`, the guide topics (`model-contract.md`, `assets.md`), `prompt/system.md`, `guide-topics.test.ts`, and the product panel. This change adds two tools to the same lists and one topic. The second change to merge rebases, keeps both tool lists, and runs the tests of the guide and of the system prompt.
- **#1229** (a fix in progress): it changes the stage message, `prompt/system.md`, and the guide topics about custom events. Both add lines to `prompt/system.md`; the second to merge keeps both.
- Open bugs that touch the same files or behavior, and what this change does: #1241 (`.npmrc`, D2: not fixed; the view reads the same files as the install, and its check goes before `viewPackage` too); #1220 (a stop during the store of a wish: not changed; D6 touches the stop only for requests); #1224 and #1222 (wish box UI test and Vite cache flakes: the new Playwright test uses its own mode and port); #1215 and #1205 (guide and check test limits under load: the new guide check uses the limits of `guide-check.test.ts`); #1233 (raw Markdown in a reply: not changed).

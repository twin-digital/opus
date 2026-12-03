# Design

## Context

See `proposal.md` for the reason. #870 gives the decisions of the owner. On `main` (80aa2d45): `startToolServer` and `openSession(wish)` (`agent/src/tool-server.ts`, `sessions.ts`) give a URL and a token for each wish, and a port with the wish ID as its source. `SYSTEM_PROMPT_FILE` is `agent/prompt/system.md`. A `hub/rewind` restores the model and the code files (#1013), keeps the rewound inputs in the record, and the code storage keeps each replaced hand edit in `.wishem/replaced/`. The construct manager (`construct-manager/src/`) is the pattern. `workbench-app/scripts/start.ts` starts the tool server after the construct. `design-record.md` has the alternatives and the flags check.

## Decisions

### D1. Two parts in the package `agent`

The wish list (`src/wishes/`, no Node.js API, subpath `@thrashplay/wishem-agent/wishes` for the page of #877) and the agent subsystem with the adapters (`src/runner/`, `src/adapters/`, Node.js). The root entry exports each one, except the scripted adapter (subpath `@thrashplay/wishem-agent/adapters/scripted`: it imports the MCP client, a development dependency).

### D2. The part `agent` and its inputs

The model subsystem `agent` (`createWishList`) applies `agent/wish`, `agent/stop`, `agent/undo`, and `agent/report`. The payload of `agent/wish` gives the wish ID, so a replay gives the same part. The part keeps at most 100 entries, and `used`: the IDs of each wish, so an ID does not come again after an eviction. The status: `running` → `stopping` (a stop) → `done`, `stopped`, or `failed` (a report; a stop that comes after the adapter ended keeps the end result). `agent/report` is accepted only from the source `agent-runner`. A report has the full state: `WishReport` sets one entry, `UndoReport` sets `undo` (also when it is not pending) and can carry the entry. The refusal texts are in the spec `wishem/agent/wish-list`.

### D3. The agent subsystem

`attachAgent` attaches `agent-runner` (input) and `agent-runner-reader` (output). It handles one event at a time in a chain. For an `agent/wish` event: when an input of the record has the wish ID as its source (a wish that a rewind removed), report `failed` with `The wish ID "<id>" is in use.` and open no session. When the entry has the status `stopping`, open no session and report `stopped` with 0 changes. Else `tools.openSession(wish)`, `adapter.run(request, { signal, onEvent })`, a `WishReport` for each tool event, then the end report with `changes` (the live inputs after `WishEntry.seq` whose source is the wish, see D5) and the reply or the problem. The session closes before the end report. Terminal lines: `wishem: agent: wish <id> started`, `wishem: agent: wish <id> done, <n> changes`, `... stopped, <n> changes` (`1 change` for one), `... failed: <text>`.

### D4. Stop, time limit, and close

A stop (`stopping`), the time limit (15 minutes, option `timeoutMs` for tests), and a rewind abort the run. The subsystem closes the session first, so no input of the wish comes after the stop, and then waits for `run`. A run that resolved with a result before it saw the abort keeps that result (`stopping` → `done` or `failed`). `close()` does the same for the running wish, and sends no report.

### D5. Undo

A live input is an input that the current position holds. Walk the record from the end. At an accepted `hub/rewind` to `T`, skip each input after `T` up to the rewind. The undo uses only live inputs.

On the event of `agent/undo` (`includeLater` is a list of seqs, empty by default):

1. Refuse when `WishEntry.seq` is not after `hub.record().start.seq`, or no live input has the wish as its source.
2. `F` is the first live input whose source is the wish. The later changes are the live inputs after `F` of another source whose type starts with `store/`, `product/`, `code/`, `product-code/`, or `bytes/`, or is `constructs/start`. Each item names its target: `workbench: <path>` (`code/`), `product: <path>` (`product-code/`), `the model of the workbench`, `the model of the product`, `the asset bytes`, `the product constructs`. A non-path item shows once. A write of a script handler in an `update/` input is no item; the undo removes it.
3. With later changes, report `refused` with the items and their seqs when `includeLater` is empty. When `includeLater` differs from the seqs of the later changes, report `refused` again with the new list.
4. Else send `hub/rewind` `{ seq: F - 1 }`. After it, one `UndoReport` sets the result (`rewind`, `later`) and the entry of the wish with its end status and `undone`.

The texts are in the spec `wishem/agent/agent-subsystem`. A copy of a replaced code file stays; a model change gets no copy (#1065). #1196 does not apply: at `F - 1` each path of the wish was state.

### D6. The truth after a rewind

The subsystem keeps the last full state of each wish and of the undo in memory. At each `hub/rewind` event it stops a running wish (problem `rewound`), forgets a wish whose entry the part lacks (the rewind went to before its `agent/wish`), and then reports each entry and the undo whose state in the part differs, with one `agent/report` each (the report of the undo carries the entry of its wish). A report counts `changes` again from the live inputs, so a rewind to between `agent/wish` and the first change gives 0. Thus the rewind of an undo gives the entry its end status, its reply, and `undone`.

### D7. The adapter interface

The adapter gets the wish and the address of the tool server, and calls the tools itself through MCP. The prompt on the standard input (`wishPrompt`) has the lines `The place of the wish:` (a panel: `the panel of the component type <id> of the <target>`), `The selection:`, `The last turns:` (`- Wish: ...`, `  Reply: ...`), and `The wish:` with the text. A line with no value is not written.

### D8. The Claude adapter

The adapter makes a folder with `mkdtemp` (mode 0700), writes `mcp.json` there (mode 0600) with the URL and `Authorization: Bearer <token>` (no reliance on the expansion of a variable), and makes a second new empty folder as the working folder. Then `spawn(command[0], [...command.slice(1), ...ARGS], { cwd, detached: true, env: process.env, stdio: ['pipe', 'pipe', 'pipe'] })`, the prompt on the standard input, and the end of the input. It ignores an `error` event of `child.stdin` (EPIPE) and takes the result from the exit and the stream. It removes both folders when the wish ends (also at a stop and a failure). `ARGS`:

```text
-p "Do the wish that the input gives." --output-format stream-json --verbose --no-session-persistence
--system-prompt-file <SYSTEM_PROMPT_FILE> --mcp-config <folder>/mcp.json --strict-mcp-config
--tools "" --allowedTools mcp__wishem__* --permission-mode dontAsk --restricted --disable-slash-commands
```

A reaper (the pattern of `construct-manager/src/reaper.ts`) watches the process group with `process.kill(-pgid, 0)`, not only the leader, and kills the group when the workbench process ends. A stop sends `SIGTERM` to `-pid`, and `SIGKILL` after `stopMs` (5000). When the leader ends, the adapter sends `SIGKILL` to `-pid` (ignore `ESRCH`). `run` resolves after the `close` event of the child (each stdio pipe closed) and the removal of the folders. The option `command` replaces `claude` (test code only).

### D9. The stream and the guard

Each line of the standard output is one JSON object. A line that is not JSON, and a type that is not in this list, are skipped.

- Before the first `system`/`init`: a `result` with `is_error` true gives its problem; each other JSON line stops the run with `failed`.
- `system`/`init`: `mcp_servers` holds only `wishem` with the status `connected` or `pending`, else stop (`no-tool-server` for the status of `wishem`, `tools-not-allowed` for another server). `tools` holds only `mcp__wishem__*`, else stop with `tools-not-allowed`.
- `assistant`: each `tool_use` `mcp__wishem__<name>` gives the event `{ type: 'tool', name }`. Each other `tool_use` stops the run at once with `tools-not-allowed`. The field `error`: `authentication_failed` gives `not-logged-in`; `rate_limit` and `billing_error` give `usage-limit`; `oauth_org_not_allowed` gives `failed`.
- `rate_limit_event` with the status `rejected`: `usage-limit`, with `resetsAt` (a number below 10^12 is in seconds); `errorCode` `credits_required` gives the text without a reset time.
- `result` with `is_error` false: the reply is `result`. With `is_error` true: a known problem first, else the text rules of the spec.

A guard stop aborts the run as a stop does and gives the problem. The texts are in the spec `wishem/agent/claude-adapter`.

## Interfaces

```ts
// agent: src/wishes/, adapters/, runner/
export const AGENT_ID = 'agent'
export const AGENT_RUNNER_ID = 'agent-runner'
export type WishPlace =
  | { kind: 'wish-box' }
  | { kind: 'component-type'; target: 'workbench' | 'product'; componentType: string }
export interface WishTurn { wish: string; reply: string }
export interface WishPayload { wish: string; text: string; place?: WishPlace; selection?: string[]; turns?: WishTurn[] }
export type WishStatus = 'running' | 'stopping' | 'done' | 'stopped' | 'failed'
export type AgentProblemCode = 'not-installed' | 'not-logged-in' | 'usage-limit' | 'tools-not-allowed'
  | 'no-tool-server' | 'time' | 'rewound' | 'failed'
export interface AgentProblem { code: AgentProblemCode; message: string }
export interface WishEntry {
  wish: string; text: string; place: WishPlace; seq: number; status: WishStatus
  tools: readonly string[]; changes: number; reply?: string; problem?: AgentProblem; undone?: number
}
export interface UndoEntry {
  seq: number; wish: string; includeLater: readonly number[]; status: 'pending' | 'done' | 'refused'
  problem?: string; rewind?: number; later?: readonly string[]; laterSeqs?: readonly number[]
}
export interface AgentPart { wishes: readonly WishEntry[]; used: readonly string[]; undo?: UndoEntry }
export interface WishReport {
  kind: 'wish'; wish: string; status: WishStatus; tools: readonly string[]; changes: number
  reply?: string; problem?: AgentProblem; undone?: number
}
export interface UndoReport {
  kind: 'undo'; seq: number; wish: string; includeLater: readonly number[]; status: 'done' | 'refused'
  problem?: string; rewind?: number; later?: readonly string[]; laterSeqs?: readonly number[]; entry?: WishReport
}
export const createWishList: () => ModelSubsystem<AgentPart>
export const agentInputs: {
  wish(payload: WishPayload): Input; stop(wish: string): Input
  undo(options?: { includeLater?: readonly number[] }): Input
  report(payload: WishReport | UndoReport): Input
}
export const isWishId: (value: string) => boolean

export interface WishRequest {
  wish: string; text: string; place: WishPlace; selection: readonly string[]; turns: readonly WishTurn[]
  tools: { url: string; token: string }; systemPromptFile: string
}
export type AdapterEvent = { type: 'tool'; name: string }
export type AdapterResult = { ok: true; reply: string } | { ok: false; problem: AgentProblem }
export interface AgentAdapter {
  readonly name: string
  run(request: WishRequest, options: { signal: AbortSignal; onEvent(event: AdapterEvent): void }): Promise<AdapterResult | { ok: false; stopped: true }>
}
export const wishPrompt: (request: WishRequest) => string
export interface ClaudeAdapterOptions { command?: readonly string[]; stopMs?: number } // command: test code only
export const createClaudeAdapter: (options?: ClaudeAdapterOptions) => AgentAdapter
// subpath ./adapters/scripted
export interface AgentScript { calls: { tool: string; arguments: Record<string, unknown> }[]; reply: string; waitAfter?: number }
export const createScriptedAdapter: (script: AgentScript) => AgentAdapter

export interface AgentOptions { hub: Hub; tools: ToolServer; adapter: AgentAdapter; timeoutMs?: number; log?: (line: string) => void }
export interface AgentRunner { close(): Promise<void> }
export const attachAgent: (options: AgentOptions) => AgentRunner

// WorkbenchOptions (test code only)
agent?: AgentAdapter
claudeCommand?: readonly string[]
```

## Data Model

New: the types of Interfaces. The record (`RecordedInput.source`) is the neighbour.

```mermaid
classDiagram
  AgentPart "1" o-- "0..100" WishEntry : wishes
  AgentPart "1" o-- "0..1" UndoEntry : undo
  WishEntry "1" .. "0..*" RecordedInput : source = wish
  UndoEntry --> WishEntry : wish
```

```mermaid
stateDiagram-v2
  [*] --> running : agent/wish
  running --> stopping : agent/stop
  running --> done : report
  running --> failed : report
  running --> stopped : time limit, rewind
  stopping --> stopped : report
  stopping --> done : report
  stopping --> failed : report
  done --> done : undo sets undone
  stopped --> stopped : undo sets undone
  failed --> failed : undo sets undone
```

## Sequence

```mermaid
sequenceDiagram
  participant P as Page (link client)
  participant H as Workbench construct
  participant R as Agent subsystem
  participant T as Tool server
  participant C as claude -p
  P->>H: agent/wish
  H-->>R: applied
  R->>T: openSession(wish)
  R->>C: spawn, stdin
  C->>T: tools/call (Bearer token)
  T->>H: input, source = wish
  C-->>R: stream lines
  R->>H: agent/report (tool, end)
  R->>T: session.close()
  alt stop
    P->>H: agent/stop
    R->>T: session.close()
    R->>C: SIGTERM to the group
  end
  P->>H: agent/undo
  R->>H: hub/rewind F-1
  R->>H: agent/report undo and entry
```

## C4 diagrams

Context after the change (new: the Claude command and Anthropic):

```mermaid
flowchart LR
  D[Designer] -->|Starts, edits, looks| W[Wishem]
  E[End user] -->|Runs a product build| W
  D -->|Downloads the archive| G[GitHub releases]
  D -->|Gets packages| N[npm registry]
  W -->|Runs the agent of a wish| C[Claude command]
  C -->|Sends the prompts HTTPS| A[Anthropic]
```

Container level: new are the agent process (the Claude command, external) and its reaper, with the relationships of the spec `wishem/architecture/diagrams`. `render.mjs` shows the whole level.

## Security

- The agent has no built-in tool (`--tools ""`), only the MCP server `wishem` (`--strict-mcp-config`), and only `mcp__wishem__*` permitted (`dontAsk`). The guard of D9 stops a run with more.
- Isolation (`claude --help` 2.1.334): `--restricted` ignores the user, project, and local settings files (no hook, no allow rule of the user); `--disable-slash-commands` disables skills and commands. Known limits that no flag of `--help` removes: `CLAUDE.md` and rules files of the home folder, auto memory, managed settings, and plugins. `--bare` reads no login of a subscription; `--safe-mode` also disables MCP servers, and only a call can show if it keeps `--mcp-config`. Step 7 checks each limit.
- The token is in a file (mode 0600, folder 0700) that the adapter removes at the end; the session is void when it closes. The token is never in the arguments, the environment, or a log. The wish text is on the standard input.
- The working folder is new and empty, so no project setting and no `.mcp.json` loads. The installed workbench reads no variable that replaces `claude`.
- #911 stays open: a script that the agent writes runs under the permission model.

## Failure Modes

- No `claude`, not logged in, usage limit, or a guard stop: `failed` (or the guard code) with the text of the spec; the changes stay; one undo removes them.
- The process hangs: the time limit stops it (`time`).
- A tool call during the stop: `The wish session is closed.`
- The workbench process is killed: the reaper kills the group.
- A rewind during a wish: the wish stops (`rewound`); D6 reports the truth.
- The hub rejects the rewind of an undo: `refused` with the problems of the hub. A second `agent/undo` while one is pending: refused.

## Package Impact

- `@thrashplay/wishem-agent` (private): minor. The wish list, the agent subsystem, and the adapters.
- `@thrashplay/wishem-workbench-app` (private): minor. The start script runs the agent; the options `agent` and `claudeCommand`.
- `@thrashplay/wishem` (private): patch. Dependent: the installed workbench runs wishes.

No breaking change, no new dependency.

## Open work in the same files

- #968 (branch `968-two-workspaces`, Tasks 1 and 2 in apply) changes `start.ts`, `checkScript`, and also the files of the architecture document and its delta `wishem/architecture/diagrams`. The second change to merge rebases onto `main` and its delta, and recounts the containers (the merge rule is in Task 4.3). This change touches `start.ts` only after the start of the tool server and in `close`.
- #911 (deferred): no shared file.

## Issues of the same files

Not fixed here: #1196, #1065 (D5), #1137, and #917 (`design-record.md`).

## The test guide

Run from the root after `pnpm exec turbo run build --filter @thrashplay/wishem-workbench-app...`. `T`, `SEND`, and `MARK` are those of the test guide of #1013 (`openspec/changes/archive/2026-12-03-1013-code-in-state/design.md`). `FAKE` is `WISHEM_FAKE_CLAUDE=<abs>/nodejs/wishem/agent/tests/fake/<file>.json` and the start through `workbench-app/tests/start-fake.ts` (test code: it calls `scripts/start.ts` with `claudeCommand` set to `agent/tests/fake-claude.mjs`). `W1`, `W2` are new wish IDs.

1. `FAKE` with `flicker.json`, start with the folders of `T`, `SEND` `constructs/start` of `play`, then `SEND '{"type":"agent/wish","payload":{"wish":"W1","text":"make the color fill flicker"}}'`. The lines `wishem: agent: wish W1 started` and `wishem: agent: wish W1 done, 3 changes`. `Count.ts` has `+ 10`, `Hold.ts` exists, the color field has the value of the fake, `play` counts by 10, and the entry has the reply of the fake.
2. Edit `T/scripts/Count.ts` by hand (`+ 100`). `SEND '{"type":"agent/undo"}'`: the undo is `refused` with the text of the spec that names `product: scripts/Count.ts` and gives its seq in `undo.laterSeqs`; no file changes.
3. `SEND '{"type":"agent/undo","payload":{"includeLater":[<laterSeqs>]}}'`: `Count.ts` has its first bytes, `Hold.ts` and `Hold.script.json` do not exist, the color has its first value, the replaced hand edit is in `.wishem/replaced/`, and the entry of `W1` is `done` with `undone`. A wish `W3` with `flicker.json` and one `agent/undo` give the same with no refusal.
4. Restart with `FAKE` and `wait.json` (a write of `Count.ts`, then the fake waits). `SEND` `agent/wish` `W2`. After the write, a second wish gives `A wish runs. Stop it or wait for its reply.` `SEND '{"type":"agent/stop","payload":{"wish":"W2"}}'`: the line `wishem: agent: wish W2 stopped, 1 change`, `Count.ts` keeps `+ 10`, and `pgrep -f fake-claude` gives nothing. `SEND '{"type":"agent/undo"}'`: `Count.ts` has its first bytes.
5. `SEND` `agent/wish` again with `wait.json`, then Ctrl+C: exit code 0, and no process of `fake-claude` or of the workbench is left.
6. Start with `PATH` with no `claude` (the normal start command, no `FAKE`), `SEND` a wish: the entry is `failed` with the text of `not-installed`, and the workbench runs on.
7. The owner only, with approval (a real call of Anthropic): `wishem workbench` in a project of the sample product, `SEND` the wish of step 1, no `FAKE`. Record `system/init`, the reply, and that one `agent/undo` removes each change. Then `HOME=$(mktemp -d)` gives `not-logged-in`. Try `--safe-mode`.

Step 7 ran once (2026-12-03, claude 2.1.334). `design-record.md` lists the result.

Ended process: ended = gone, state Z, or PF_EXITING (0x4 in field 9 of `/proc/<pid>/stat`).

Automated forms: steps 1 to 6 in `workbench-app/src/start.agent.guide.test.ts` (Task 4; steps 1 to 5 with the scripted adapter through the option `agent`, and steps 1, 4, and 6 with the Claude adapter and the fake command), and the stream, the guard, the problems, the token file, the stop, and the reaper in `agent/src/adapters/claude.test.ts` (Task 3). Hold points: `applied` events, `onCodeSync`, the line `fake: waiting`, and the `close` of a pipe. No test calls the real Claude command.

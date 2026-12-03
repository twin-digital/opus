# Design

## Context

See `proposal.md` for the reason. #870 gives the decisions of the owner. On `main` (80aa2d45): `startToolServer` and `openSession(wish)` (`agent/src/tool-server.ts`, `sessions.ts`) give a URL and a token for each wish, and a port with the wish ID as its source. `SYSTEM_PROMPT_FILE` is `agent/prompt/system.md`. A `hub/rewind` restores the model and the code files (#1013), and the code storage keeps each replaced hand edit in `.wishem/replaced/`. The construct manager (`construct-manager/src/construct-list.ts`, `construct-manager.ts`) is the pattern: a model subsystem with a `report` input, and an I/O subsystem that reports the truth after a rewind. The start script (`workbench-app/scripts/start.ts`) starts the tool server after the construct. `design-record.md` has the alternatives and the check of the flags of `claude -p`.

## Decisions

### D1. Two parts in the package `agent`

The wish list (`src/wishes/`, no Node.js API, subpath `@thrashplay/wishem-agent/wishes` for the page of #877) and the agent subsystem with the adapters (`src/runner/`, `src/adapters/`, Node.js). The root entry exports each one, except the scripted adapter (subpath `@thrashplay/wishem-agent/adapters/scripted`, because it imports the MCP client, a development dependency). No new package.

### D2. The part `agent` and its inputs

The model subsystem `agent` (`createWishList`) applies `agent/wish`, `agent/stop`, `agent/undo`, and `agent/report`. The payload of `agent/wish` gives the wish ID, so a replay gives the same part. The part keeps at most 100 wishes. The status: `running` → `stopping` (a stop) → `done`, `stopped`, or `failed` (a report). `agent/report` is accepted only from the source `agent-runner` (the source is in the record). The refusal texts are in the spec `wishem/agent/wish-list`.

### D3. The agent subsystem

`attachAgent` attaches `agent-runner` (input) and `agent-runner-reader` (output). It handles one event at a time in a chain, as the construct manager does. For an `agent/wish` event: `tools.openSession(wish)`, `adapter.run(request, { signal, onEvent })`, a report `{ tool }` for each tool event, then the end report with `changes` (the number of inputs of the record whose source is the wish) and the reply or the problem. The session closes before the end report. Terminal lines: `wishem: agent: wish <id> started`, `wishem: agent: wish <id> done, <n> changes`, `... stopped, <n> changes` (`1 change` for one), `... failed: <text>`.

### D4. Stop, time limit, and close

A stop (`stopping`), the time limit (15 minutes, option `timeoutMs` for tests), and a rewind abort the `AbortController` of the run. The subsystem closes the session first, so no input of the wish comes after the stop, and then waits for `run` to resolve. `close()` does the same for the running wish, and sends no report.

### D5. Undo

On the event of `agent/undo`: find the first input of the record whose source is the pending wish (`F`). When `F` is before the start of the record, refuse. Collect the later changes: each input after `F - 1` whose source is not the wish and whose type starts with `store/`, `product/`, `code/`, or `product-code/`. A `set-files` gives its paths (`scripts/Count.ts`); a store input gives `the model of the workbench` (`store/`) or `the model of the product` (`product/`), each one time. With later changes and no `includeLater`, report `refused`. Else send `hub/rewind` `{ seq: F - 1 }` and report the end of the undo with `rewind` and `later`, and the entry with `undone`. #1196 does not apply: at `F - 1` each path of the wish was state.

Problem text, with `<n>` and `<list>` (the items joined with `, `): `The undo also removes <n> later change(s) that the wish did not make: <list>. Send the undo with includeLater to remove it (them). A copy of each code file stays in .wishem/replaced/.` One change: `change`, `it`; more: `changes`, `them`.

### D6. The truth after a rewind

The subsystem keeps, in memory, the last report of each wish and of each undo of the run. At each `hub/rewind` event, it first stops a running wish (problem `rewound`), and then reports each entry and the undo whose state in the part differs from the memory. Thus the rewind of an undo gives back `done` and the reply of the undone wish, with `undone`.

### D7. The adapter interface

The adapter gets the wish and the address of the tool server, and calls the tools itself through MCP. A later adapter for an API that is compatible with the OpenAI API is an MCP client that gives the tools as function calls, with the same interface. The prompt on the standard input (`wishPrompt`):

```text
The place of the wish: the wish box.
The selection: e_7c1d…, c_5d1f….
The last turns:
- Wish: make the count faster
  Reply: The count adds 10 at each tick. [game]
The wish:
make the color fill flicker
```

A line with no value is not written. The place of a panel is `the panel of the component type <id> of the <target>`.

### D8. The Claude adapter

`spawn(command[0], [...command.slice(1), ...ARGS], { cwd: <mkdtemp>, detached: true, env: { ...process.env, WISHEM_TOOL_TOKEN }, stdio: ['pipe', 'pipe', 'pipe'] })`, then the prompt on the standard input, then the end of the input. `ARGS`:

```text
-p "Do the wish that the input gives." --output-format stream-json --verbose --no-session-persistence
--system-prompt-file <SYSTEM_PROMPT_FILE>
--mcp-config {"mcpServers":{"wishem":{"type":"http","url":"<session.url>","headers":{"Authorization":"Bearer ${WISHEM_TOOL_TOKEN}"}}}}
--strict-mcp-config --tools "" --allowedTools mcp__wishem__* --permission-mode dontAsk
```

Claude Code expands `${WISHEM_TOOL_TOKEN}` in `headers`. No `--bare`: bare mode reads no login of a subscription. A reaper (a copy of the pattern of `construct-manager/src/reaper.ts` that kills the group) starts with the child. A stop sends `SIGTERM` to `-pid`, and `SIGKILL` after `stopMs` (5000). `run` resolves after the `exit` event and the removal of the folder.

### D9. The stream and the problems

Each line of the standard output is one JSON object:

- `system`/`init`: a tool that is not `mcp__wishem__*` and not `EndConversation` stops the run with `tools-not-allowed`; the MCP server `wishem` with the status `failed` stops it with `no-tool-server`.
- `assistant`: each `tool_use` block `mcp__wishem__<name>` gives the event `{ type: 'tool', name }`. The field `error`: `authentication_failed` and `oauth_org_not_allowed` give `not-logged-in`; `rate_limit` and `billing_error` give `usage-limit`.
- `rate_limit_event` with the status `rejected`: `usage-limit`, with `resetsAt` (a number below 10^12 is in seconds).
- `result` with `is_error` false: the reply is `result`. With `is_error` true: a known problem first; else a text with `Not logged in`, `Login expired`, or `Invalid API key` gives `not-logged-in`, a text with `limit` or `Credit balance` gives `usage-limit`, and each other text gives `failed`.
- A line that is not JSON and a type that is not in this list are skipped.

### Problems

- `not-installed` (`ENOENT` at the start): `The Claude command is not installed, so the agent cannot work. Install Claude Code, log in with "claude auth login", and send the wish again.`
- `not-logged-in`: `The Claude command is not logged in. Run "claude auth login" in a terminal, and send the wish again.`
- `usage-limit`: `The Claude command reached a usage limit. Send the wish again after the limit resets at <ISO time, no milliseconds>.` With no time: `The Claude command reached a usage limit. Send the wish again when the limit resets.`
- `tools-not-allowed`: `The Claude command gave the agent the tools <names joined with ", ">, which are not tools of Wishem, so the wish did not start.`
- `no-tool-server`: `The agent could not connect to the tool server of the workbench, so the wish did not start.`
- `time`: `The wish took more than 15 minutes, so the workbench stopped it. The changes that it made stay.`
- `rewound`: `The wish stopped because the workbench went back to an earlier point.`
- `failed`: `The Claude command failed: <text>.` The text is the first line of `result` or `errors` of the result message, else the last line of the error output, else `exit code <n>`, at most 300 characters.

The undo texts are in D5 and in the spec `wishem/agent/agent-subsystem`.

## Interfaces

```ts
// agent: src/wishes/ (subpath ./wishes; no Node.js API)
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
  seq: number; wish: string; includeLater: boolean; status: 'pending' | 'done' | 'refused'
  problem?: string; rewind?: number; later?: readonly string[]
}
export interface AgentPart { wishes: readonly WishEntry[]; undo?: UndoEntry }
export const createWishList: () => ModelSubsystem<AgentPart>
export const agentInputs: {
  wish(payload: WishPayload): Input; stop(wish: string): Input; undo(options?: { includeLater?: boolean }): Input
  report(payload: WishReport | UndoReport): Input
}
export const isWishId: (value: string) => boolean // moves here from wish-id.ts

// agent: src/adapters/types.ts
export interface WishRequest {
  wish: string; text: string; place: WishPlace; selection: readonly string[]; turns: readonly WishTurn[]
  tools: { url: string; token: string }; systemPromptFile: string
}
export type AdapterEvent = { type: 'tool'; name: string }
export type AdapterResult = { ok: true; reply: string } | { ok: false; problem: AgentProblem }
export interface AgentAdapter {
  readonly name: string
  /** Resolves after each process of the run ended. An abort resolves with no reply. */
  run(request: WishRequest, options: { signal: AbortSignal; onEvent(event: AdapterEvent): void }): Promise<AdapterResult | { ok: false; stopped: true }>
}
export const wishPrompt: (request: WishRequest) => string
export interface ClaudeAdapterOptions { command?: readonly string[]; stopMs?: number }
export const createClaudeAdapter: (options?: ClaudeAdapterOptions) => AgentAdapter
// subpath ./adapters/scripted
export interface AgentScript { calls: { tool: string; arguments: Record<string, unknown> }[]; reply: string; waitAfter?: number }
export const createScriptedAdapter: (script: AgentScript) => AgentAdapter

// agent: src/runner/
export interface AgentOptions { hub: Hub; tools: ToolServer; adapter: AgentAdapter; timeoutMs?: number; log?: (line: string) => void }
export interface AgentRunner { close(): Promise<void> }
export const attachAgent: (options: AgentOptions) => AgentRunner

// workbench-app: WorkbenchOptions
agent?: AgentAdapter // only a test sets it
```

## Data Model

New: `AgentPart`, `WishEntry`, `UndoEntry`. The record (`RecordedInput.source`) is the neighbour.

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
  R->>C: spawn, prompt on stdin
  C->>T: tools/call (Bearer token)
  T->>H: input, source = wish
  C-->>R: stream lines
  R->>H: agent/report (tool, end)
  R->>T: session.close()
  alt stop
    P->>H: agent/stop
    R->>T: session.close()
    R->>C: SIGTERM to the group
  else not logged in or usage limit
    C-->>R: error line, result
    R->>H: agent/report failed
  end
  P->>H: agent/undo
  R->>H: hub/rewind F-1
  R->>H: agent/report undo done
```

## C4 diagrams

Context after the change (new: "Claude command", "Anthropic", and their relationships):

```mermaid
flowchart LR
  D[Designer] -->|Starts, edits, looks| W[Wishem]
  E[End user] -->|Runs a product build| W
  D -->|Downloads the archive| G[GitHub releases]
  D -->|Gets packages| N[npm registry]
  W -->|Runs the agent of a wish| C[Claude command]
  C -->|Sends the prompts HTTPS| A[Anthropic]
```

Container level: new are the agent process (external) and its reaper, with the relationships of the spec `wishem/architecture/diagrams`. `render.mjs` shows the whole level.

```mermaid
flowchart LR
  subgraph Wishem
    WP[Workbench process]
    R[Reaper]
  end
  AP[Agent process: Claude command]
  WP -->|Starts, stops, and sends the wish| AP
  AP -->|Calls the tools MCP| WP
  WP -->|Starts| R
  R -->|Kills the group| AP
```

## Examples

```json
{
  "type": "agent/wish",
  "payload": { "wish": "wish-3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73", "text": "make the color fill flicker" }
}
```

Result `{ "ok": true, "seq": 41 }`. After the end, the entry: `{ "status": "done", "tools": ["guide", "query", "setField", "writeScript", "writeScript"], "changes": 3, "reply": "…" }`. A second wish while it runs: `{ "ok": false, "reason": "invalid", "problems": [{ "message": "A wish runs. Stop it or wait for its reply.", "path": [] }] }`. With no `claude` command, the entry: `{ "status": "failed", "problem": { "code": "not-installed", "message": "The Claude command is not installed, …" } }`.

## Security

- The agent has no built-in tool (`--tools ""`), only the MCP server `wishem` (`--strict-mcp-config`), and only `mcp__wishem__*` permitted with `dontAsk`. The `init` check of D9 stops a run that has more tools.
- The token is only in the environment of the child process (readable only by the same user), never in the arguments or a file. The wish text is on the standard input.
- The working folder is a new empty folder, so no project setting and no `.mcp.json` loads. The settings of the user of the computer still load (see `design-record.md`).
- #911 stays open: a script that the agent writes runs under the permission model, as before.

## Failure Modes

| Failure                                  | Result and recovery                                                   |
| ---------------------------------------- | --------------------------------------------------------------------- |
| No `claude`, not logged in, usage limit  | `failed` with the text of D9; the changes stay; one undo removes them |
| The process hangs                        | The time limit stops it (`time`)                                      |
| A tool call during the stop              | `The wish session is closed.`; no input                               |
| The workbench process is killed          | The reaper kills the group; a restart has an empty part `agent`       |
| A rewind during a wish                   | The wish stops (`rewound`); D6 reports the truth                      |
| The hub rejects the rewind of an undo    | `refused` with the problems of the hub                                |
| Two `agent/undo` inputs (not idempotent) | The pending undo refuses the second one                               |

## Package Impact

| Package                            | Published | Bump  | Why                                                  |
| ---------------------------------- | --------- | ----- | ---------------------------------------------------- |
| `@thrashplay/wishem-agent`         | private   | minor | The wish list, the agent subsystem, and the adapters |
| `@thrashplay/wishem-workbench-app` | private   | minor | The start script runs the agent; the option `agent`  |
| `@thrashplay/wishem`               | private   | patch | Dependent: the installed workbench runs wishes       |

No breaking change. No new dependency: `@modelcontextprotocol/client` stays a development dependency of `agent`.

## Open work in the same files

- #968 (branch `968-two-workspaces`, Tasks 1 and 2 in apply): it changes `wishem new`, the start of the workbench, the script processes, and `checkScript`. This change touches `start.ts` only after the start of the tool server and in `close`, and does not touch `checkScript`. When #968 merges first, merge `main` and keep both; when this change merges first, #968 does the same.
- #911 (deferred): no shared file.

## Issues of the same files

Not fixed here: #1196 (one undo is not affected, D5), #1065 (the undo asks first, D5), #1137, and #917. `design-record.md` has the reasons.

## The test guide

Each result is the result after the change; `main` has no agent. Run from the root after `pnpm exec turbo run build --filter @thrashplay/wishem-workbench-app...`. `T`, `SEND`, and `MARK` are those of the test guide of #1013 (`openspec/changes/archive/2026-12-03-1013-code-in-state/design.md`). `FAKE` is `WISHEM_TEST_CLAUDE_COMMAND='["node","<abs>/nodejs/wishem/agent/tests/fake-claude.mjs"]' WISHEM_FAKE_CLAUDE=<abs>/nodejs/wishem/agent/tests/fake/<file>.json` before the start command. `W1`, `W2` are new wish IDs.

1. `FAKE` with `flicker.json`, start with the folders of `T`, `SEND` `constructs/start` of `play`, then `SEND '{"type":"agent/wish","payload":{"wish":"W1","text":"make the color fill flicker"}}'`. The lines `wishem: agent: wish W1 started` and `wishem: agent: wish W1 done, 3 changes`. `Count.ts` has `+ 10`, `Hold.ts` exists, the color field has the value of the fake, `play` counts by 10. The entry has the reply of the fake.
2. Edit `T/scripts/Count.ts` by hand (`+ 100`). `SEND '{"type":"agent/undo"}'`: the undo is `refused` with the text of D5 that names `scripts/Count.ts`; no file changes.
3. `SEND '{"type":"agent/undo","payload":{"includeLater":true}}'`: `Count.ts` has its first bytes, `Hold.ts` and `Hold.script.json` do not exist, the color has its first value, the line of the replaced hand edits names `scripts/Count.ts`, and the entry of `W1` is `done` with `undone`.
4. Restart with `FAKE` and `wait.json` (a write of `Count.ts`, then the fake waits). `SEND` `agent/wish` `W2`. After the write, `SEND` a second wish: `A wish runs. Stop it or wait for its reply.` `SEND '{"type":"agent/stop","payload":{"wish":"W2"}}'`: the line `wishem: agent: wish W2 stopped, 1 change`, `Count.ts` keeps `+ 10`, and `pgrep -f fake-claude` gives nothing. `SEND '{"type":"agent/undo"}'`: `Count.ts` has its first bytes.
5. `SEND` `agent/wish` again with `wait.json`, then Ctrl+C: exit code 0, and no process of `fake-claude` or of the workbench is left.
6. Start with `PATH` with no `claude` and no `FAKE`, and `SEND` a wish: the entry is `failed` with the text of `not-installed`, and the workbench runs on.
7. The owner only, with approval (a real call of Anthropic): `wishem workbench` in a project of the sample product, `SEND` the wish of step 1 with no `FAKE`. Record the lines of the `system/init` message, the color changes, the reply tags each change, and one `agent/undo` removes each change. Then `HOME=$(mktemp -d)` with the same wish: the text of `not-logged-in`.

Automated forms: steps 1 to 6 in `workbench-app/src/start.agent.guide.test.ts` (Task 4; steps 1 to 5 with the scripted adapter through the option `agent`, and step 1, 4, and 6 again with the Claude adapter and the fake command), and the stream, the problems, the tools check, the stop, and the reaper in `agent/src/adapters/claude.test.ts` (Task 3). Hold points: `applied` events, `onCodeSync`, and the line `fake: waiting` of the fake. No test calls the real Claude command.

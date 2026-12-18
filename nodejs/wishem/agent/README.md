# @thrashplay/wishem-agent

The tool server of the Wishem agent, and the guide that the agent reads. The package is private. It runs in Node.js.

## The tool server

`startToolServer` starts an MCP server with the transport Streamable HTTP. The server serves the path `/mcp` and listens on `127.0.0.1` only. A port of the system is used by default. The option `port` selects a port.

The server accepts a client of the MCP revision 2026-07-28 and a client of a 2025 revision. Each request is one POST. The server keeps no MCP session.

A tool is a function in `src/tools/`. It takes a plain object and gives a plain object. `src/mcp.ts` registers each tool on an `McpServer` with its Zod schema. The list of the tool names is `TOOL_NAMES`.

Each result has one text content with the JSON of the result, and the same value as `structuredContent`. The exceptions are `guide` with a topic, whose text content is the Markdown of the topic, and `writeInputMap` after a write, whose text content is one sentence. An error result has `isError: true`.

## Who can connect

The server applies three checks to each request, in this order:

1. The `Host` header must be `127.0.0.1:<port>` or `localhost:<port>`, where `<port>` is the port of the tool server. Else the answer is `403`.
2. The request must have no `Origin` header. Else the answer is `403`.
3. The `Authorization` header must be `Bearer <token>`, and the token must be the token of an open wish session. Else the answer is `401` with the header `WWW-Authenticate: Bearer`.

A refused request reaches no tool. The server compares the SHA-256 digests of the tokens with `timingSafeEqual`.

The token protects the tool server only. It does not protect the link of the workbench.

## The wish session

`openSession(wish)` opens a wish session. A wish ID has the form `wish-<UUID in lowercase>`. `newWishId` makes one, and `isWishId` checks one. `openSession` throws `WishSessionError` for a wish ID that is not correct, and for a wish ID that an open session has.

A session has its own token of 256 random bits, in base64url text of 43 characters. Only the caller of `openSession` gets the token. The server prints no token, logs no token, and writes no token to a file.

The session attaches one input port with the wish ID as its ID to the hub. Each change of the session goes through that port. Thus the source of each change in the record of the hub is the wish ID.

`WishSession.close()` removes the token and closes the port. The server refuses the token of a closed session with `401`. `ToolServer.close()` closes each session, ends the open connections, stops to listen, and releases the port.

### The rows of the calls

The tool server times each tool call of an open wish session. `register` of `mcp.ts` gives a `CallRow` to `ToolContext.onCall` when the call ends, also when the tool throws (`ok: false`). A row has `tool`, `start` (`performance.now()` at the start), `ms` (the duration), `checkMs`, and `ok` (the result is not an error).

`checkMs` is the sum of the durations of the code checks of the call, from the request to the checker to its result or its error, with the wait in the queue of the checker. `timedChecker(checker, add)` wraps a `CodeChecker` for each call, so two calls at one time have separate check times. A call that starts no check has `checkMs` 0. A call that the MCP layer refuses because its arguments do not fit the schema gets no row.

`WishSession.calls()` gives `{ rows, dropped }`. The session keeps at most `MAX_CALL_ROWS` (2000) rows, the first ones, and `dropped` counts the other rows. A row after the close of the session is dropped with no count. `calls()` also works after the close.

## The wish list

`createWishList()` makes the model subsystem `agent`. It has no Node.js API, so a browser page can import it from the subpath `@thrashplay/wishem-agent/wishes`. The root entry exports it too.

The part holds `wishes` (at most 100 entries, the oldest first), `used` (each wish ID that the part applied, also of an entry that left), and `undo` (the pending or last undo). An entry has the wish ID, the text, the place, the `seq` of its input, the status, the tool names, the number of changes, the requests (`requests`), and the reply, the answer, the problem, or `undone`. The answer is the `WishAnswer` of the tool `reply` (see "The tool reply").

The status of an entry is `running`, `stopping`, `done`, `stopped`, or `failed`. One wish runs at a time.

| Input           | Payload                                                                             | Effect                                                                                                                                                                            |
| --------------- | ----------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `agent/wish`    | `wish`, `text`, optional `place`, `selection`, `turns`                              | Adds an entry with the status `running`. The text has at most 20000 characters.                                                                                                   |
| `agent/stop`    | `wish`                                                                              | Sets the status of the running wish to `stopping`.                                                                                                                                |
| `agent/undo`    | optional `wish`, optional `includeLater` (at most 100 `seq`s)                       | Sets a pending undo for the last wish that has changes and is not undone. A `wish` that is not that wish gives the problem `The wish <id> is not the last wish that has changes.` |
| `agent/ask`     | `wish`, `name`, `range`, `side`, `version`, `size`, `dependencies`, `installScript` | Adds a package request with the status `waiting` and the `seq` of the input to `requests` of the running wish.                                                                    |
| `agent/ask`     | `wish`, `kind` (`run`), `stage`, `file`, `price`                                    | Adds a run request with the status `waiting` and the `seq` of the input to `requests` of the running wish.                                                                        |
| `agent/approve` | `wish`, `seq`, `answer` (`allow`, `deny`, or `expired`)                             | Sets the waiting request `seq` to `allowed`, `denied`, or `expired`.                                                                                                              |
| `agent/report`  | a `WishReport` or an `UndoReport`                                                   | Sets the full state of an entry, or `undo`. Only the source `agent-runner` can send it.                                                                                           |

### The requests

A package request (`PackageRequest`) has `seq`, `name`, `range`, `side`, `version` (at most 64 characters of `[0-9A-Za-z.+-]`), `size` (bytes or `null`), `dependencies`, `installScript`, and the status `waiting`, `allowed`, `denied`, `expired`, or `stopped`. An entry holds at most 20 requests of both kinds (`MAX_REQUESTS`).

A run request (`RunRequest`) asks to run a stage that costs money. It has `seq`, `kind` (`run`), `stage` (1 to 200 characters), `file` (1 to 500 characters), `price` (a number of 0 or more, or `null`), and the same statuses. The rules of a package request apply to it, with the same texts. A wrong field gives `The stage is not correct.`, `The file is not correct.`, or `The price is not correct.`

Source rules of `agent/ask`:

- Only the running wish can send it, with its own wish ID. Else the problem is `Only the running wish can ask for a package.` The same problem applies while the wish is `stopping`.
- While a request of the wish waits, the problem is `A package request waits for the designer. Wait for its answer.`
- A 21st package request gives `A wish can ask for at most 20 packages.` A 21st run request gives `A wish can ask the designer at most 20 questions.`
- The name, the range, and the side use `packageNameProblem`, `rangeProblem`, and `sideProblem` of `@thrashplay/wishem-core`.

Source rules of `agent/approve`:

- A source that is not a wish ID and not `agent-runner` sends `allow` and `deny`. Else the problem is `Only the designer can answer a package request.`
- Only `agent-runner` sends `expired`. Else the problem is `Only the agent subsystem can expire a package request.`
- A request that does not wait gives `The package request <seq> does not wait.`

`agent/stop` sets a waiting request to `stopped`. A report with the status `done`, `stopped`, or `failed` sets a waiting request to `stopped`, and a report keeps the requests of the entry. Requests are not changes: `changes` and the check of the tool `reply` skip each input of the type `agent/*`. An undo removes the requests of the wish, because the rewind removes `agent/ask` and `agent/approve`.

`agentInputs` makes each input. A refused input changes nothing. The hub gives the reason `invalid` and the problems.

The hub caps the text that a wish carries:

- At most 100 selected IDs, each with at most 200 characters.
- At most 6 turns (`TURN_COUNT`). The wish and the reply of a turn have at most 2000 characters each (`TURN_TEXT_LIMIT`).
- A `componentType` of the place has at most 200 characters.

A report with an `answer` that is not a `WishAnswer` gives the problem `The report is not correct.` A report with no `answer` removes the answer of the entry.

`lastTurns(part)` gives the turns for a new wish: the last 6 entries with the status `done`, `stopped`, or `failed`, oldest first. The wish of a turn is the text of the entry. The reply of a turn (`turnReply(entry)`) is the text of the answer, one line `[game] <text>` or `[workbench] <text>` for each change, and the line `Assumptions: <a>; <b>`. With no answer it is the reply, else `The wish failed: <problem>` or `The wish stopped: <problem>`. A stopped entry with no problem adds `The designer stopped this wish.`, and an undone entry adds `The designer undid this wish.` Each text is cut to 2000 characters: the first 1999 characters and `…`, with no split of a surrogate pair.

`copyNotes(items)` gives the notes of an undo, in this order: `A copy of each code file stays in .wishem/replaced/.` for a code path item, `A copy of each package file stays in .wishem/replaced/.` for a package file item, and `The model changes get no copy.` for an item that is not a path, not `the product constructs`, and not `the packages of the <side>`.

```json
{
  "type": "agent/wish",
  "payload": { "wish": "wish-3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73", "text": "make the color fill flicker" }
}
```

The result is `{ "ok": true, "seq": 41 }`. A second wish while the first runs gives the reason `invalid` and the problem `A wish runs. Stop it or wait for its reply.` After the end, the entry has the status `done`, the tool names, `changes`, and the `reply`.

## The change list and the change runner

`createChangeList()` makes the model subsystem `changes`. The part holds `last` (the last step of the undo: `kind` `change` or `wish`, `seq`, `first`, `source`, `label`, and `wish` for a wish step), `limit` (the reason that the undo has no `last`: `start`, `packages`, `result`, `wish`, `record`, or `group`), `next` (the step of the redo: `seq` of the undo rewind, `target`, and `label`), and `action` (the pending or last undo or redo: `kind`, `seq`, `step`, `status`, and optional `problem` and `rewind`). `lastStep` (`src/changes/last-step.ts`) and `nextStep` (`src/changes/next-step.ts`) find the steps in the live inputs, and `createNames` (`src/changes/step-label.ts`) gives the labels. The part `changes` is separate from the part `agent`.

| Input            | Payload                                                                                                         | Effect                                                                                                                                                                                                                                                                                                    |
| ---------------- | --------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `changes/undo`   | `seq` (the `seq` of `last`)                                                                                     | Sets `action` to `{ kind: 'undo', seq, step, status: 'pending' }`. The input is refused when `seq` is not an integer, when the part has no `last`, when `last` is a wish step (`The last step is a wish. Undo it with agent/undo.`), when `seq` is not the `seq` of `last`, or when an action is pending. |
| `changes/redo`   | `seq` (the `seq` of `next`)                                                                                     | Sets `action` to `{ kind: 'redo', seq, step, status: 'pending' }`. The input is refused when `seq` is not an integer, when the part has no `next`, when `seq` is not the `seq` of `next`, or when an action is pending.                                                                                   |
| `changes/group`  | `{ open: true, label? }` or `{ open: false }` (`label` has 1 to 60 characters)                                  | Changes no part. The change inputs of one source between its open mark and its next close mark are one step. The input is refused when the form is not correct.                                                                                                                                           |
| `changes/report` | `{ kind: 'state', last?, limit?, next? }` or `{ kind: 'undo' \| 'redo', seq, step, status, problem?, rewind? }` | Sets `last`, `limit`, and `next`, or sets `action` with no check against the current `action`. Only the source `change-runner` can send it.                                                                                                                                                               |

`changesInputs` makes each input. A refused input changes nothing.

`attachChangeUndo({ hub, log })` attaches the input `change-runner` and the output `change-runner-reader`. After each applied input that is not `changes/report`, it computes `lastStep`, `nextStep`, and the labels, and sends a `state` report when the result differs from the part. It does the same one time at the attach. For a pending `changes/undo`, it checks the wish list and the step again, sends `hub/rewind` to `first - 1` with the mark `{ step: 'undo', redo }` (`redo` is the `seq` of `changes/undo` minus 1), and reports `done` with `step` and `rewind`. For a pending `changes/redo`, it checks the wish list and `next` again, sends `hub/rewind` to `next.target` with the mark `{ step: 'redo' }`, and reports `done`. It reports `refused` with these problems:

- `Stop the wish before you undo a change.` or `Stop the wish before you redo a change.` An entry of the part `agent` runs or stops.
- `The last change is not the same now.` or `The next change is not the same now.` The step differs from `action.step`.
- The problems of the hub, when the hub refuses the rewind.
- `The workbench restarted.` The part holds a pending action at the attach.

`close()` ends the chain, and the runner sends no input after it. The terminal lines are `wishem: changes: undid the change <seq>` and `wishem: changes: redid the change <seq>`.

## The agent subsystem

`attachAgent({ hub, tools, adapter })` attaches the input `agent-runner` and the output `agent-runner-reader` to the hub. It gives each accepted `agent/wish` to the adapter and reports the result with `agent/report`. Only this subsystem reports. The options `timeoutMs` (default 15 minutes), `approvalLimitMs` (default `APPROVAL_LIMIT_MS`, 10 minutes), and `log` (default `console.log`) are optional. `close()` stops the running wish, waits for the adapter, and sends no input.

The subsystem handles one event at a time. For an `agent/wish` it does these steps:

1. It reports `failed` with `The wish ID "<id>" is in use.` when an input of the record has the wish ID as its source. It opens no session.
2. It opens a wish session of the tool server. For the place `component-type`, it calls `session.storeWish(place, text)` first (see "The start of a wish of a component type"). It gives the adapter the wish, the place, the selection, the turns, the address and the token of the session, and the system prompt file.
3. It reports each tool event of the adapter. The entry shows the tool names while the wish runs.
4. It reads `session.calls()` and the answer of the session, closes the session, and then reports the end: `done` with the reply, `failed` with the problem of the adapter, or `stopped`. Each end report carries the answer when the session has one. `changes` is the number of live inputs of the wish.

The terminal lines are `wishem: agent: wish <id> started`, `wishem: agent: wish <id> done, <n> changes`, `wishem: agent: wish <id> stopped, <n> changes`, and `wishem: agent: wish <id> failed: <text>`.

### The time record

For each wish that reaches the adapter, the subsystem makes one time record (`WishTimes`, `runner/times.ts`). It keeps `startedAt` and `performance.now()` before `adapter.run`. It adds one turn row (`{ id, atMs, outputTokens? }`) at the first `turn` event of an ID (at most 2000 rows), sets its `outputTokens` from each later event of the ID that gives them, and keeps the last `usage` event. After the adapter returns, for a `done`, `stopped`, or `failed` end, and before the session closes, `wishTimes()` makes the record from these and from `session.calls()`. A wish that fails before the adapter, or that a stop ends before the adapter starts, has no record.

The end report carries the totals as `times` (`WishTimeTotals`). A report of a running wish has no `times`. The totals are whole numbers in ms, except the counts:

- `totalMs`: the time from the start of the adapter to its end.
- `toolMs`: the sum of the durations of the tool calls. Calls can overlap, so this is a sum and can be more than `totalMs`.
- `checkMs`: the sum of the code check times of the calls.
- `modelMs`: `totalMs - toolMs`, and not less than 0. It is the time outside tool calls: the model, the Claude command, and the transport.
- `calls`: the number of call rows plus the dropped rows. `turns`: `usage.turns`, or else the number of turn rows.
- `apiMs` and `outputTokens`: from the `usage` event when it has them. `outputTokens` else is the sum of the tokens of the turn rows, when a row has them.

After the end line, the subsystem writes `wishem: agent: wish <id> times: total <s> s, model <s> s, tools <s> s, checks <s> s, <n> calls, <n> turns` (seconds with one decimal). Then it calls the option `onTimes(record)` and waits for it. A throw or a rejection gives the line `wishem: agent: the time record of wish <id> was not kept: <message>`, and the wish keeps its status.

### Limits of a package request

A call of `addPackage` ends after about 4 minutes (`callLimitMs`). A package request waits for the designer for at most 10 minutes (`approvalLimitMs`). The limit of the request starts at the `agent/ask` of the running wish. At the limit, the subsystem sends `agent/approve` with `expired`. An answer, a stop, a rewind, or the end of the wish clears the limit of the request. The subsystem handles `agent/ask`, `agent/approve`, and `agent/stop` at once, also while the wish runs. The time that a request waits does not count for the time limit of the wish. The Claude adapter gives the Claude command `MCP_TOOL_TIMEOUT=900000` (15 minutes), so that the command waits for a call of 4 minutes.

A stop (`agent/stop`), the time limit, and a rewind close the session first and then abort the adapter. No input of the wish comes after the close. A change that the hub accepted before the close stays. An adapter that resolves with a result before it sees the abort keeps that result.

| Cause      | Status    | Problem                                                                                                   |
| ---------- | --------- | --------------------------------------------------------------------------------------------------------- |
| Stop       | `stopped` | none                                                                                                      |
| Time limit | `stopped` | `time`: `The wish took more than 15 minutes, so the workbench stopped it. The changes that it made stay.` |
| Rewind     | `stopped` | `rewound`: `The wish stopped because the workbench went back to an earlier point.`                        |

After each accepted `hub/rewind`, the subsystem reports, for each entry and for the undo whose state in the part differs from its last report, the last full state. It forgets a wish whose entry the part lacks.

### The start of a wish of a component type

`session.storeWish(place, text)` runs before the adapter starts. It does these steps:

1. It gives `The component type <ID> is not in the <target>.` when the model of the target has no definition with the ID. The wish then fails with the code `failed`, and the adapter does not start.
2. It finds the script sidecar of the type: the first file (sorted) of the scripts of the code part of the target that ends with `.script.json`, is a JSON object, and has the `componentType` of the ID. With no such file, it writes nothing.
3. It gives `The scripts folder of the <target> is only read, so the stored wish was not written.` when the scripts folder is only read.
4. It writes nothing when the sidecar already has `wish` equal to `{ "text": <text>, "by": "designer" }`.
5. Else it sends one `set-files` input with only the sidecar. The keys `wish` and `wishCode` come last, and `wishCode` keeps its value. A refusal fails the wish with the problem lines.

The input has the source of the wish. It is a change of the target, so the reply of the wish tags it. It is not a change of the code, so `readScript` ignores it. One undo of the wish restores the earlier sidecar.

### The undo

A live input is an input that the current position of the hub holds. An accepted `hub/rewind` removes the inputs after its target from the live inputs. The undo uses only live inputs.

For a pending undo, the subsystem finds the first live input of the wish (`F`). It refuses the undo with `The record no longer holds the start of the wish, so the wish cannot be undone.` when the `agent/wish` input is not after the start of the record, or when the wish has no live input.

The later changes are the live inputs after `F` of another source than the wish and than `reconciler` (`RECONCILER_SOURCE` of `@thrashplay/wishem-image-pipeline`) whose type starts with `store/`, `product/`, `code/`, `product-code/`, or is `constructs/start`, `packages/add`, `packages/remove`, or `packages/set-files`. Each item names its target: `workbench: <path>`, `product: <path>`, `the model of the workbench`, `the model of the product`, or `the product constructs`. A `bytes/` input is not a later change. A `packages/add` or `packages/remove` gives `the packages of the <side>`. A `packages/set-files` gives one item for each file that it sets (`workbench/package.json`, `product/package.json`, or `pnpm-lock.yaml`). A package file item is a path item, so it shows each time. `packages/lock`, `packages/report`, and `packages/install` are not later changes.

- With later changes and an empty `includeLater`, the undo is `refused` with the items and the `seq` of each later change (`later`, `laterSeqs`). The text ends with the notes of `copyNotes`.
- With an `includeLater` that is not equal to the `seq` numbers of the later changes, the undo is `refused` again with the new list.
- Otherwise the subsystem sends `hub/rewind` to `F - 1`. It then sends one report that sets the undo (`done`, `rewind`, `later`) and the entry of the wish with its end state and `undone`. The report also carries `kept`: each entry that the rewind removed from the part, in the order of the part, except the entry of the wish. An entry with `undone` keeps `undone` (the `seq` of the rewind), and each other kept entry has 0 changes. The part adds the kept entries after its entries and their wish IDs to `used`. When the hub rejects the rewind, the undo is `refused` with the problems of the hub.

## The adapters

An adapter is an `AgentAdapter`: `name` and `run(request, { signal, onEvent })`. The request holds `wish`, `text`, `place`, `selection`, `turns`, `tools` (`url` and `token`), and `systemPromptFile`. The adapter calls the tools of the tool server itself through MCP. It reports these events with `onEvent`:

- `{ type: 'tool', name }` for each tool call. Only this event counts as a tool of the wish.
- `{ type: 'turn', id, outputTokens? }` for each assistant line of the model that has a message ID. Lines with the same `id` are parts of one turn. `outputTokens` is present when the line gives a whole number of 0 or more.
- `{ type: 'usage', apiMs?, turns?, outputTokens? }` one time, for the result line of the run (`duration_api_ms`, `num_turns`, `usage.output_tokens`). A value that is not a whole number of 0 or more is left out.

The adapter resolves with `{ ok: true, reply }`, with `{ ok: false, problem }`, or, after an abort of the signal, with `{ ok: false, stopped: true }`.

`wishPrompt(request)` makes the text for the standard input of an adapter. It has the lines `The place of the wish:`, `The selection:`, `The last turns:` (with `- Wish: ...` and `  Reply: ...` for each turn), and `The wish:` followed by the text. A line with no value is not written.

`createScriptedAdapter(script)` (subpath `@thrashplay/wishem-agent/adapters/scripted`) is for tests. The script has `calls` (a tool name and its arguments), the `reply`, and the optional `waitAfter`. The adapter calls each tool in order with the token of the session and reports each call. With `waitAfter: n`, it waits after the call number `n` until the abort and then resolves with no reply. It starts no process.

## The Claude adapter

`createClaudeAdapter(options)` runs a wish with the Claude command (`claude -p`). The option `command` replaces `claude` (the program and its first arguments). Only test code sets it. No environment variable of the installed workbench replaces the command. The option `stopMs` (default 5000) is the time between `SIGTERM` and `SIGKILL` at a stop.

The adapter starts the command in its own process group, in a new empty working folder, with these arguments:

```text
-p "Do the wish that the input gives." --output-format stream-json --verbose --no-session-persistence
--system-prompt-file <systemPromptFile> --mcp-config <folder>/mcp.json --strict-mcp-config
--tools "" --allowedTools mcp__wishem__* --permission-mode dontAsk --restricted --disable-slash-commands
```

The wish is on the standard input (`wishPrompt`). Each line of the wish or of the reply of a turn after its first line starts with 4 spaces. No argument holds a text of the designer. The adapter ignores an `error` event of the standard input.

### The token file

The adapter writes `mcp.json` (mode 0600) in a new folder from `mkdtemp` (mode 0700). The file names the tool server as the only MCP server, `wishem`, with the header `Authorization: Bearer <token>`. The adapter removes the folder and the working folder when the wish ends, also at a stop and at a failure. The token is never in an argument, in the environment of the command, or in a log line.

### The tools

The command has no built-in tool (`--tools ""`) and one MCP server (`--strict-mcp-config`). Only `mcp__wishem__*` is permitted (`dontAsk`). Each tool call of the agent starts as `mcp__wishem__<name>`, and the adapter reports it as `{ type: 'tool', name }`.

### The guard

The adapter reads one JSON object on each line of the standard output. It skips a line that is not JSON, and a type that it does not know after `init`. The first JSON line must be the `system` message `init`. Else the run stops with `failed`, or with the problem of a `result` with `is_error` true.

The `init` message must list only the server `wishem` (status `connected` or `pending`) and only tools that start with `mcp__wishem__`. Else the adapter stops the command as at a stop. The problem is `tools-not-allowed` for another tool or server, and `no-tool-server` for another status of `wishem`. A `tool_use` of any other name stops the run at once with `tools-not-allowed`.

### The problems

| Code                | Cause                                                                                                                       |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `not-installed`     | The command cannot start (`ENOENT`).                                                                                        |
| `not-logged-in`     | The error `authentication_failed`, or a result text with `Not logged in`, `Login expired`, or `Invalid API key`.            |
| `usage-limit`       | The error `rate_limit` or `billing_error`, a rejected `rate_limit_event`, or a result text with a limit of usage or credit. |
| `tools-not-allowed` | The guard found a tool or server that is not of Wishem.                                                                     |
| `no-tool-server`    | `wishem` has a status that is not `connected` or `pending`.                                                                 |
| `failed`            | Each other failure: the text is the first line of the result, or the last line of the error output, or the exit code.       |

A `rate_limit_event` with `rejected` names the reset time from `resetsAt` (a number below 10^12 is in seconds). The exact texts are in the spec `wishem/agent/claude-adapter`.

### The processes

A stop sends `SIGTERM` to the process group, and `SIGKILL` after `stopMs`. When the leader ends, the adapter sends `SIGKILL` to the group. The adapter resolves after the `close` event of the command and the removal of the folders. A reaper watches the group, not only the leader, and kills it within about 500 ms after the workbench process ends.

### Isolation and its limits

`--restricted` ignores the settings files of the user, a project, and a local source, so no hook and no allow rule of those files loads. `--disable-slash-commands` disables skills and commands. The working folder is new and empty, so no project setting and no `.mcp.json` loads.

No flag of `claude --help` removes the `CLAUDE.md` and rules files of the home folder, the auto memory, the managed settings, or the plugins. These can still load. A process of the group that starts its own session (`setsid`) leaves the group, and the stop and the reaper do not reach it.

## The code checker

`createCodeChecker(options)` makes a `CodeChecker`. `checkCode(kind, name, code, sidecar, definitions, files)` checks the code of a script or of a React view, and gives a `CodeCheck`: the problems (at most 50), the number of other problems, the warnings of the generator, the prop map, the text of the generated types, and, for a script, `handlers` (the keys of the default export, in the order of the code). The keys come from the object literal of the default export or of its variable, not from a declared or asserted type. A value with no object literal gives only the properties that its type requires. The checker needs no tool server and no hub. It writes no file and runs no code of the designer.

`files` has these fields:

- `folder`: the absolute path of the scripts folder or the views folder. A folder that does not exist is an empty folder.
- `importRoot`: a folder around `folder`. A view can import the files of this folder. The default is `folder`.
- `packages`: a map from a package name to the real folder of that package. A view of the folder imports the names of the map as values, and the check takes their types from `<folder>/package.json` with the `types` condition. A subpath of a name is a problem. The tools `checkView` and `writeView` of the target `workbench` give the map `viewPackages` of `folders.workbench`. The target `product` gets no map.
- `texts`: texts that replace files of `folder`, by the path in `folder` with `/`. The value `null` means that the file does not exist.

The sources of a file have this order: the arguments `code` and `sidecar`, then `texts`, then the disk. A text for the code file, for its sidecar, or for the generated file has no effect.

A script in a project (`<root>/<side>/scripts` with `<root>/pnpm-workspace.yaml`) can import the packages of `<side>/package.json`. The check resolves a package of `dependencies` or `devDependencies` from `<side>/node_modules`, and reads only the files that TypeScript resolves there. A package of `devDependencies` gives types only. A package of the other side, and a name of a Node.js module, is a problem. When `node_modules/.pnpm/lock.yaml` changes, the next check of the process resolves the packages again.

A script imports the types and the values `task` and `stage` of `@thrashplay/wishem-scripts`. A value import is an import with named items, for example `import { task } from '@thrashplay/wishem-scripts'`, with type-only items allowed. Each other value form is the problem `Import only types and the values "task" and "stage" of "@thrashplay/wishem-scripts".`

The check of a script declares `console` and the web globals of a task: `Response`, `Headers`, `AbortController`, `AbortSignal`, `URL`, `URLSearchParams`, `TextEncoder`, `TextDecoder`, `atob`, and `btoa`. The declarations are in `AMBIENT_SCRIPT` of `src/check/host.ts`. No other global of Node.js or of a browser is declared, so `fetch`, `process`, `Buffer`, `setTimeout`, and `document` are unknown names.

Only a task can add assets. For a handler that is not a task and whose result type has the key `newAssets`, the problem has the text `The handler "<name>" returns "newAssets", but only a task can add assets.` A TypeScript error in the code file comes before this problem. The check reads the declared result type of each handler. The default export can be a variable whose initializer is an object literal, also in parentheses, with `satisfies`, or with `as`. The check then also reads the inferred return type of each arrow function, function expression, and method of the literal. In a different form with the declared type `Script`, the check does not give this problem, and the update subsystem refuses the result when the handler runs.

A task uses the network with the `fetch` of its context. For a use of the global `fetch` in a script or in a helper file of its folder, also as `globalThis.fetch`, the problem has the text `GLOBAL_FETCH_PROBLEM` of `src/check/check-program.ts`, with the code of TypeScript. A JavaScript helper file gets no other type check, but a use of the global `fetch` or `process` in it is a problem. A use of `global` and a computed key of `globalThis` are also problems.

The test `src/check/task-globals.process.test.ts` reads the declared names from `AMBIENT_SCRIPT`. It runs a task in a task process of `@thrashplay/wishem-construct-manager` and checks that each declared global and member exists. Run it on Node.js 24 and on Node.js 26.

```typescript
const checker = createCodeChecker()
const check = await checker.checkCode('script', 'Color', code, sidecar, definitions, { folder })
await checker.close()
```

The check runs in a child process that the checker starts at the first check. The main thread of the process owns the IPC, the time limit, and a worker thread. The worker thread makes the check with TypeScript. The process stays for the next check and ends after `idleMs` with no check. It also ends at `close()` and when the parent process ends. The process has no permission to write, to start a process, or (Node.js 26) to use the network. It has an empty environment. Its working folder is the root of the file system.

A limit or a fault rejects with a `CodeCheckError`. Its `reason` is one of these:

| Reason   | Cause                                                                                                                                                                                                                              |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `time`   | The check needs more than `timeoutMs` (default 10000). The process is stopped.                                                                                                                                                     |
| `memory` | The check needs more than `memoryMb` (default 512) of JavaScript heap, or the process aborts.                                                                                                                                      |
| `size`   | The code has more than 262144 bytes, or the sidecar has more than 65536 bytes.                                                                                                                                                     |
| `files`  | The code imports more than 200 files, a file has more than 262144 bytes, or the files have more than 4194304 bytes together. A link out of the folder, and a file that is not a regular file or cannot be read, also give `files`. |
| `busy`   | One check runs and 4 wait.                                                                                                                                                                                                         |
| `closed` | The checker is closed, or `isWanted` gives `false` for a waiting check.                                                                                                                                                            |
| `failed` | A fault of TypeScript, a process that ends, or a process that cannot start.                                                                                                                                                        |

`memoryMb` is a limit of the JavaScript heap of the worker thread. It is not a limit of the memory of the process. The process holds 150 to 400 MB when idle.

One check runs at a time. At most 4 checks wait, in their order. `isWanted` is called before a waiting check starts. `close()` rejects the running check and each waiting check with `closed`, ends each process, and waits for its exit. It gives the same promise on each call.

The options `onStarted` and `onExit` are for tests. The tests of the process use `dist/check/process.js`, so build the package before you run them.

## The guide folder

The folder `guide/` holds one Markdown file for each topic. The name of a topic is the name of its file with no `.md`. It matches `^[a-z0-9]+(-[a-z0-9]+)*$`. A file with a different name is not a topic.

The title of a topic is its first line that starts with `# `. The summary is the first paragraph after the title.

The tool `guide` reads the folder at each call. With no `topic`, it gives the name, the title, and the summary of each topic in the order of the names. With a `topic`, it gives the text of that topic. A new file adds a topic with no restart. The option `guideFolder` selects a different folder.

## The first topics

The guide has twelve topics:

| Topic                   | Content                                                                   |
| ----------------------- | ------------------------------------------------------------------------- |
| `assets`                | The assets, the three layers, the tool `putImage`, and an example.        |
| `image-pipeline`        | The pipeline of an image asset, its terms, its tools, and its rules.      |
| `model-contract`        | The model, the assets, the IDs, the field types, and the component field. |
| `packages`              | The package tools, the approval, the install script, and the types.       |
| `pixellab`              | The PixelLab image API, its decisions, and its facts.                     |
| `renderers`             | The React, PixiJS, and Godot renderers and their views.                   |
| `script-api`            | A script, its handlers, its context, the events, and a fault.             |
| `sidecars`              | The sidecars and the prop map.                                            |
| `tasks`                 | The task handler, its context, its run, the network, and the secrets.     |
| `view-api`              | A React view and its prop `wishem`.                                       |
| `workbench-and-product` | The two targets, and the tags "game" and "workbench".                     |

To add a topic, add a file `guide/<name>.md`. Start it with a line `# <Title>`, then an empty line and a summary paragraph. No code changes.

## The guide of a project

The file `project-guide/PROJECT-GUIDE.md` is the guide of a project that `wishem new` copies into a new project. Part 1 gives the steps of a first game in the page. Part 2 gives the layout of the project, the format of each file, and one full example game with a kept play-test.

The subpath `@thrashplay/wishem-agent/project-guide` exports `PROJECT_GUIDE_FILE`: the absolute path of that file. It loads no other module of the package. The `files` list of the package has `project-guide`.

The guide and the guide topics `model-contract`, `script-api`, `view-api`, and `sidecars` hold the same text for each format. A shared part is the text between the line `<!-- shared: <name> -->` and the line `<!-- /shared -->`. The docs check (`@thrashplay/wishem-docs-check`) compares the two texts. A shared part names no tool of the agent in backticks and has no words "the topic". The tool `guide` gives the text of a topic with its markers. The test `src/guide-topics.test.ts` checks these two rules.

## The code examples

Each fenced block of a topic, and of `project-guide/PROJECT-GUIDE.md`, with the language `ts`, `tsx`, or `json` is checked. The test `src/guide-examples.test.ts` does these steps:

- It gives each `ts` and `tsx` block to the TypeScript compiler API as one module, with the options of `tsconfig.json` of the package and `jsx: react-jsx`. The examples import `@thrashplay/wishem-scripts`, `@thrashplay/wishem-core`, and `@thrashplay/wishem-renderer-react`.
- It parses each `json` block with `JSON.parse`.
- It makes the file `<Name>.script.gen.ts` of each script of `PROJECT-GUIDE.md` in memory, from the block of the sidecar `product/scripts/<Name>.script.json` and the block of the definition file.
- It reports each failure as `<file>:<line>: error TS<code>: <message>`. The line is the line of the block. The file is the topic, or `PROJECT-GUIDE.md`.

Follow these rules when you write an example:

- Make the block one whole module with an `import` or an `export`.
- Declare the type of the props in the block.
- Give each model literal the list `assets`.
- For an example that the check cannot take (PixiJS, Godot, or a fragment), use the block language `text`.

The test `tests/bad-example.md` is a topic with a type error. The test uses it to check that the check can fail.

## The system prompt

The file `prompt/system.md` is the system prompt of the agent. `SYSTEM_PROMPT_FILE` is its absolute path. `readSystemPrompt()` reads the file at each call, so an edit gives the new text. The test `src/system-prompt.test.ts` checks that the prompt names each tool of `TOOL_NAMES` in backticks, and no tool that the server does not have.

## The read tools

Each read tool, except `listProjectFiles` and `readProjectFile`, has the argument `target`: `workbench` or `product`. The option `folders` of `startToolServer` says which folders a target has. The tools read the code from the code part of the target (`codeParts`), not from the files. The target `product` with no product gives the error `The workbench has no product.`

- `query` gives `componentTypes`, `entities`, and `assets` of the target. Each component type has its ID, label, fields (with `accept` or `requires` when the field has one), scripts, views, and number of components. The number of components counts the entities and the assets. Each entity and each asset has `name` when it has a name (the key is not there else). Each asset has `uses`: the number of `asset` field values and of `asset-list` items of the entities and of the other assets that name it, and of the `image-list` items that name it as `candidate`. Each value of a `bytes` field has `bytes`: the entry of the byte index of the target (`mediaType`, `size`, and `width` and `height` of an image with a size), or `null` when the byte index has no entry. The argument `componentType` limits the entities, the assets, and their components to that component type, but not the `name`: the name comes from all the components of the entity or of the asset. The keys of an entity are `id`, `name`, `enabled`, `components`. The keys of an asset are `id`, `name`, `enabled`, `uses`, `components`. The component types are in the order of the model. A component whose type has no definition shows the ID of the type as its `typeLabel`. `componentTypes` shows the scripts and the views of the sidecars in the code part of the target. A sidecar that does not parse is not in the result, and `warnings` gives the line `The sidecar <file> is skipped: <reason>`. After the lines of the sidecars, `warnings` has one line for each component reference of the target that is not valid, with the text of the warning of the validation. The target `workbench` is checked with the product as a target model, and the target `product` with no other model. The argument `componentType` limits these lines to the components of that type.
- `readScript` gives `name`, `code` (`<name>.ts`), `sidecar` (`<name>.script.json`), `changedBy`, and `warnings` of a script.
- `readView` gives `name`, `code` (`<name>.tsx`), `sidecar` (`<name>.view.json`), `changedBy`, and `warnings` of a view.

`changedBy` is `wish` when the last input that changed the checked files at the position of the hub came from a wish session, `person` when it came from another source, and `start` when no input in the record changed them. The checked files of a script are only its code file. The checked files of a view are its code file and its sidecar. With `person`, `warnings` has the line `The <script|view> <name> has a hand edit (input <seq>). Keep each hand edit that the wish does not change.`

A script with `changedBy` equal to `start` gets the line `The script <name> has a hand edit. Keep each hand edit that the wish does not change.` when its sidecar has `wishCode`, the last input of the sidecar (if any) is not from a wish, and `wishCode` is not the code mark of the stored wish and the code.

A name matches `^[A-Za-z][A-Za-z0-9]*$`. A read tool reads no file of the disk, except `listProjectFiles` and `readProjectFile`. A target whose code part is not in the state gives `The <target> keeps no code in the state.` A target with no scripts folder gives `The <target> has no scripts folder.` for `readScript` and for `checkScript`, for example `The workbench has no scripts folder.` Each read tool has `readOnlyHint: true`.

## The project file tools

`listProjectFiles` and `readProjectFile` read the files of the project folder of an installed workbench from the disk. They take no `target`, write nothing, and have `readOnlyHint: true`. They need the option `project` of `startToolServer` (`ProjectFolder`: `root` and `hidden`, the absolute paths of files that the tools never read, for example the secret store). With no `project`, each tool gives the error `The workbench has no project folder.`

- `listProjectFiles({ folder? })` gives `{ folder, entries, truncated }`. `folder` is relative to the project folder (default: the project folder). Each entry has `path` (relative, with `/`; a folder ends with `/`) and, for a file, `bytes`. The entries are at each depth, in the order of the paths. A link to a file in the project is a file. The walk follows no link to a folder. The list stops at 1000 entries and sets `truncated: true`.
- `readProjectFile({ path })` gives `{ path, text, bytes }` from the disk at each call. A file with more than 262144 bytes gives an error with no read. A file that is not UTF-8, or that has a NUL byte, gives `The file <path> is not a text file.` A path that is not a regular file gives `The file <path> is not a regular file.`

Both tools use `resolveProjectPath`. They leave out of the list, and refuse to read, a path that is outside the project folder, a link out of the project folder, a name that can hold a secret (`.env`, key files), a file in `.git/`, `node_modules/`, or `.wishem/`, a file that a `.gitignore` of the project ignores, and each file of `hidden`. The list leaves them out with no error.

## The check tools

`checkScript` and `checkView` check code with the code checker. Each has the arguments `target`, `name`, `code`, and the optional `sidecar` (`{ componentType, props? }`; `checkScript` also takes `secrets?`). With no `sidecar`, the tool uses the sidecar of the name in the code part of the target. The texts of the code part replace the files of the folder, also for a helper file. A target whose code part is not in the state gives `The <target> keeps no code in the state.` The tool gives `passes`, `problems`, `more`, `warnings`, and, when the sidecar gives types, `props` and `types`. A sidecar with no `props` gets the prop map of the labels. A check writes no file. Each check tool has `readOnlyHint: true`.

## The write tools

`writeScript` and `writeView` write code to the state. Each has the arguments `target`, `name`, `code`, and the optional `sidecar` (`{ componentType, props? }`; `writeScript` also takes `secrets?`). A write checks the code first, with the same check and the same files of the state as `checkScript` and `checkView`. Code that does not pass the check is not written.

A write is one `set-files` input of the code part of the target, with the wish ID as the source. The option `codeParts` of `startToolServer` names the code part of each target. The default is `{ workbench: 'code', product: 'product-code' }`. The input holds only the files whose text changes: `scripts/<name>.ts` and `scripts/<name>.script.json`, or `views/<name>.tsx` and `views/<name>.view.json`. The tool does not wait for the storage to write the files.

The sidecar of a write always has a prop map:

- With the argument `sidecar`, the tool writes `componentType` and `props`, and keeps each other key of the sidecar of the state, except `secrets` when the argument has `secrets`. With no `props`, the map is the prop map of the check. A view sidecar has `kind: "react"`.
- With no argument `sidecar`, the tool uses the sidecar of the state, and adds the prop map of the check when it has none.
- `secrets` (script only): `sidecar.secrets` of `checkScript` and `writeScript` is a list of secret names. A list gives the key `secrets` after `props`. `[]` removes the key. With no `secrets`, the key of the state stays. The check gives each problem of a name (a bad name, a name two times, 0 or more than 16 names) for the sidecar file, and a refused list writes nothing. `checkView` and `writeView` take no `secrets`.
- A sidecar that is equal in value to the sidecar of the state keeps its text.
- `stage` (script only): `sidecar.stage` of `checkScript` and `writeScript` is the key `stage` of a stage script. An argument with no `stage` keeps the key of the state.

For a script sidecar with the key `stage`, the check also gives these problems:

- `<name>.ts: the script of a stage type is made with stage()`, when the handler `run` of the default export is not a task.
- `<name>.script.json: <problem of the key stage>`, for example `the entry "stage.run" is not an entry of "stage"`.
- `<name>.script.json: the component type has no field "<field>" of the type <type>`, for each standard field of a stage that the component type does not have.

A script sidecar also holds the keys `wish` and `wishCode`, after its other keys:

- `wishCode` is `wishCodeMark` of the text of the stored wish that the written sidecar holds and the written code. A script write sets it only for a script that has a stored wish. A write of new code with no new stored wish in the write keeps the earlier `wishCode`. A script with no stored wish gets no `wishCode`, so its status is `Hand-written`. A script write with the same code and the same mark is `unchanged`. The same code with a different mark, or with no mark in the state, writes only the sidecar.
- `wish` is `{ text, by }`. `writeScript` takes the optional argument `wish` (1 to 20000 characters). The tool writes it as `{ text, by: "agent" }` only in a wish from the wish box, and when the sidecar of the state has no stored wish with `by: "designer"`. The new text replaces a stored wish of the agent. In a wish from the wish box, a write that changes the code of a new script (the state has no sidecar for it), of a script of a type that a live input of the same wish added, or of a script of a type with a stored wish of the agent, needs the argument. Else the tool sends no input and gives an error result. `writeView` has no argument `wish`.
- In a wish from the panel of a component type, a write of the script of that component type (same target, same component type) stores `{ text: <the text of the wish>, by: "designer" }`. The argument `wish` gives an error result in such a wish. A write of a script of another component type keeps its stored wish.

The result of a write is `{ ok, seq, files, props, warnings }`, with `types` for a view of the workbench. When the state already has the code and the sidecar, the result is `{ ok, unchanged: true, props, warnings }` and the tool sends no input.

A write sends no input, and gives an error result, in these cases:

- The check finds problems. The text starts with `The check found problems, so the script <name> was not written.` and has one line for each problem: `- <file>:<line>:<column> <code>: <message>`. The value holds `passes: false`, `problems`, `more`, and `warnings`.
- The name is not correct, the target has no product or no folder, or the folder is only read. The option `folders` of `startToolServer` marks a folder as only read with `readOnly: ['views']` or `readOnly: ['scripts']`.
- The name differs only in case from a name of the state.
- The disk has an entry (a file, a link, also a broken link, or a folder) at the path of the write that the state does not have.
- The state has the code file of the name and no sidecar of that name (a helper file).
- The session closes before the input.
- The argument `wish` is given, and the wish is from a component type panel or the sidecar of the state has a stored wish of the designer. The argument is missing, the code changes, and the script is new, or its type was added by the wish, or it has a stored wish of the agent. The refusal comes before the check.
- A hand edit changes the code file or the sidecar during the check: `The script <name> changed while the check ran, so it was not written. Read it again, and keep each hand edit.`

Each write tool has `destructiveHint: false` and `idempotentHint: true`. A second call with the same arguments sends no input.

Example of a write:

```json
{
  "tool": "writeScript",
  "arguments": {
    "target": "product",
    "name": "Count",
    "code": "import type { Handlers } from './Count.script.gen.js'\n\nexport default {\n  'time/advance': ({ count }) => (typeof count === 'number' ? { count: count + 10 } : undefined),\n} satisfies Handlers\n"
  }
}
```

```json
{
  "ok": true,
  "seq": 9,
  "files": ["scripts/Count.ts", "scripts/Count.script.json"],
  "props": { "count": "fld_ef085a2e-22ef-4409-bac4-9cd5648d0705" },
  "warnings": []
}
```

## The edit tools

`editScript` and `editView` change named parts of the code that the state has. They take `target`, `name`, `edits` (1 to 50 pairs `{ old, new }`, each `old` not empty), and the optional `sidecar`. `editScript` also takes the optional `wish` and the `secrets` of the sidecar. They take no `code`, so the call holds only the text of the edits.

```json
{ "target": "product", "name": "Count", "edits": [{ "old": "count + 1", "new": "count + 5" }] }
```

- The tool applies the edits in order. Edit `n` works on the text that the edits 1 to `n - 1` gave.
- `old` is a plain text. The match is exact, with no change of the line ends or the white space. `old` occurs one time in that text. `new` is put in as it is, so a `$` in `new` has no special meaning.
- The tool takes the code from the same read of the code part that the stop for a hand edit compares with. A hand edit before the read stays in the code. A hand edit during the check stops the write.
- After the edits, the tool does what `writeScript` or `writeView` does with the new code: the refusals, the check, the stored wish rules, the sidecar rules, and the one input of the wish. The result has the same form. The name of the tool in the record of the input is `editScript` or `editView`.

An edit sends no input, and gives an error result, in three more cases:

- The state has no code file of the name: `The script <name> has no code in the state, so it was not changed. Use writeScript for a new script.` (`writeView` and `view` for a view).
- The `old` of edit `n` is not in the code: `Edit <n>: the text of old is not in the code of the script <name>, so the script <name> was not written. Read it again.`
- The `old` of edit `n` occurs more than one time: `Edit <n>: the text of old occurs more than one time in the code of the script <name>, so the script <name> was not written. Give more text around it.`

An edit is not idempotent: a second call with the same edits finds no `old` when `new` does not hold it.

## The save of a person

`ToolServer.saveCode({ target, path, code, base })` writes the code file of a script (`scripts/<name>.ts`) or a view (`views/<name>.tsx`) for a person. The tool server attaches the hub port `code-editor` (kind `input`) at its start, and closes it in `close()`. Each input of a save has the source `code-editor`, so `readScript` and `readView` give `changedBy: "person"`, and the undo of a wish counts the save as a later change.

The outcome is one of these:

- `{ status: "saved", seq, problems, more, checkNote? }`: the code file is written as one input `code/setFiles`. A save with problems writes. When the check cannot run for a reason other than the size or a close (time, memory, busy, files, failed), the code is written, `problems` is empty, and `checkNote` is the text of the check error.
- `{ status: "unchanged", problems, more, checkNote? }`: the code is the text of the state. No input is sent.
- `{ status: "changed", text }`: the text of the file in the state differs from `base` before the check, after the check, or at the time of the input. The text is `<path> changed outside the editor.` No input is sent.
- `{ status: "refused", text }`: no input is sent. The causes are a path that is not the code file of a script or a view with a sidecar (`<path> is not a script or a view of a component type.`), a target with no code part or with a folder that is only read, a helper file, a case clash, code above the size limit (the text of the check), a tool server that closes (`The workbench is stopping, so the code was not saved.`), and a refusal of the hub or of the store (the texts of the write tools).

A save writes only the code file, never the sidecar, and applies no rule of the stored wish.

## New code of a person

`ToolServer.newCode({ kind, componentType, name })` writes a new script (`kind: "script"`) or view (`kind: "view"`) of a product type for a person, and `ToolServer.addProps({ path, fields })` adds the props of fields to a sidecar. Both are for the product only. The tool server attaches the hub port `code-new` (kind `input`) at its start, and closes it in `close()`. Each call sends one input `code/setFiles` with the source `code-new` (`CODE_NEW_SOURCE`). A change step holds one such input, so `Undo last change` removes only the last call.

`newCode` writes `scripts/<name>.ts` or `views/<name>.tsx` from the template (`scriptTemplate`, `viewTemplate`) and the sidecar with the prop map of each field of the type, after a check. The names of the props come from `addPropNames`: the label in camel case, and the smallest number from 2 for a reserved name or a name of the map (`lives2`). The outcome is one of these:

- `{ status: "made", seq, path, problems, more, checkNote? }`: the two files are written. A check with problems writes. When the check cannot run for a reason other than the size or a close, the files are written and `checkNote` is the text of the check error.
- `{ status: "name-used", text }`: a file directly in the folder has the name before its first dot, in any case, in the code part or on the disk, also when it arrives during the check. The text is `The name <name> is in use in the <scripts|views> folder.` No input is sent.
- `{ status: "refused", text }`: no input is sent. The causes are a name that does not match `^[A-Za-z][A-Za-z0-9]*$`, a type that is not in the product, a type that has a script or a view (`The component type <label> has a script.`), a field label with no prop name, a folder that is only read, a tool server that closes, and a refusal of the hub.

`addProps` adds one prop for each field of `fields` that the type has and that the prop map does not name. It keeps each other entry of the sidecar and its order. The outcome is `{ status: "added", seq, names }`, `{ status: "unchanged" }` when no field needs a prop, or `{ status: "refused", text }`. The causes of a refusal are a path that is not the sidecar of a script or a view in the code part (`<path> is not the sidecar of a script or a view.`), a sidecar that is not correct (`<path> is not a correct sidecar.`), a type that is not in the product, a field label with no prop name, a tool server that closes, a change of the sidecar during the call (`<path> changed while the props were added. Try again.`), and a refusal of the hub. A second call gives `unchanged`.

## The remove tools

`removeScript` and `removeView` remove a script or a view of the target. Each has the arguments `target` and `name`.

```json
{ "target": "workbench", "name": "TryCompare" }
```

```json
{ "ok": true, "seq": 412, "files": ["views/TryCompare.tsx", "views/TryCompare.view.json"] }
```

A removal is one `set-files` input of the code part of the target, with the wish ID as the source. The input sets to `null` the code file and the sidecar that the state has. A sidecar with no code file is removed alone. `files` holds the paths that the input removes.

A removal sends no input, and gives an error result, in these cases:

- The name is not correct: `The name "<name>" is not correct. A name matches ^[A-Za-z][A-Za-z0-9]*$.`
- The workbench has no product: `The workbench has no product.`
- The target has no folder: `The <target> has no <scripts or views> folder.`
- The folder is only read: `The <scripts or views> folder of the <target> is only read, so the <script or view> <name> was not removed.` For the views of the installed workbench, the text has `(the views of the installed workbench)` after `only read`.
- The target has no code part: `The <target> has no code part, so the <script or view> <name> was not removed.`
- A name of the state differs only in case: `The name <name> differs only in case from the <script or view> <other name>. Use the name <other name>.` For a file whose suffix differs only in case: `The file <role>/<other> differs only in case from <role>/<file>. Rename the file <role>/<other> to <file>.`
- The disk has an entry at a path that the state does not have: `The file <role>/<file> of the <target> is not in the state (for example a link, or a file that is not text or is too large), so the <script or view> <name> was not removed. Ask the designer to remove or rename the file.`
- The name is a helper file (a code file with no sidecar): `The file <file> is a helper file (it has no sidecar), so the <script or view> <name> was not removed.`
- The state has no file of the name: `The <target> has no <script or view> <name>.`
- Files import the code file: `The <script or view> <name> was not removed, because these files import it: <list>.`
- A hand edit changes the code file or the sidecar before the input: `The <script or view> <name> changed while the removal ran, so it was not removed. Read it again.`
- The session closes before the input: `The wish session is closed.`

The importer rule: a removal reads each code file of the same folder of the state. A file is an importer when a relative import of it (an `import`, an `export from`, or a dynamic import) resolves to the code file. The list is in code-point order. The rule does not read the disk, and it does not read other folders.

The undo of the wish brings the removed files back. Each remove tool has `destructiveHint: true`.

## The input map tools

An input map says which keys and gamepad sources of the player give which values of a custom event. It is the file `views/<name>.input.json` of the code part `product-code`. For the rules of its content, see `@thrashplay/wishem-renderer-react`. The check knows the gamepad sources.

| Tool            | Arguments                    | Result                           |
| --------------- | ---------------------------- | -------------------------------- |
| `readInputMap`  | `target`, `name`             | `text` and `inputMap`            |
| `checkInputMap` | `target`, `name`, `inputMap` | `passes`, `problems`, and `more` |
| `writeInputMap` | `target`, `name`, `inputMap` | `ok`, `seq` or `unchanged`       |

Each tool first refuses a `name` that does not match `^[A-Za-z][A-Za-z0-9]*$`. The target `workbench` gives `The workbench takes no player input. An input map is only for the product.`

`readInputMap` reads only the code part. It gives no `inputMap` for a text that is not JSON. A name with no file gives `The input map <name> does not exist.`

The check gives each problem with a `message` and a `path`. It stops after the first group that has a problem:

1. The rules of the content (`inputMapProblems`).
2. The model of the product has the component type.
3. No other input map of the code part has the component type. A file with a name that is not correct does not count.
4. The component type has a script.
5. The script has a handler for `event`. The code checker reads the handlers from the script text of the code part. A script with other problems also gives its handlers.

`checkInputMap` and `writeInputMap` give at most 50 problems, and `more`: the count of the problems that are not in the list.

`checkInputMap` writes nothing. It has `readOnlyHint: true`.

Before the check, `writeInputMap` gives an error result and sends no input in these cases, in this order:

- The views folder is only read.
- The name differs only in case from an input map of the code part. When the file has a suffix that differs only in case, for example `Runner.INPUT.json`, the result names the file and tells the designer to rename it.
- The disk has an entry at `views/<name>.input.json` that the code part does not have, for example a link.

`writeInputMap` then makes the same check. It sends one `set-files` input with the wish ID as the source. The text is JSON with two spaces, a last line break, and the keys `componentType`, `event`, and `actions` in this order. The text content of the result is `The input map <name> was written.` When the code part already has the text, the result is `{ ok, unchanged: true }` and the tool sends no input. At the time of the input, the tool reads the code part again. When the text of the map file changed while the check ran, the result is the error `The input map <name> changed while the check ran, so it was not written. Read it again, and keep each hand edit.` The tool then checks for a second map. A map with problems gives an error result. The text of that result ends with `- <more> more problems` when `more` is more than 0. It has `destructiveHint: false` and `idempotentHint: true`.

Example of a call:

```json
{
  "tool": "writeInputMap",
  "arguments": {
    "target": "product",
    "name": "Runner",
    "inputMap": {
      "componentType": "ct_9a1c5e20-4b7d-4f3a-8e61-2d0c7b5a9f14",
      "event": "player-input",
      "actions": { "sword": { "button": ["Space"] } }
    }
  }
}
```

## The change tools

Each change tool has the argument `target`: `workbench` or `product`. The tool checks the target first. The target `product` with no product gives the error `The workbench has no product.` and sends no input.

Each call sends at most one input to the hub, through the port of the wish session. The source of the input is the wish ID. The tool makes each new ID (`ct_`, `fld_`, `e_`, `a_`, `c_`). The caller never gives a new ID.

| Tool                  | Arguments                                                          | Result                                             |
| --------------------- | ------------------------------------------------------------------ | -------------------------------------------------- |
| `addComponentType`    | `label`, `fields?`, `index?`                                       | `componentType`, `fields` (the IDs in their order) |
| `removeComponentType` | `componentType`                                                    | `warnings?`                                        |
| `addField`            | `componentType`, `label`, `type`, `accept?`, `requires?`, `index?` | `field`                                            |
| `removeField`         | `componentType`, `field`                                           | `warnings?`                                        |
| `addEntity`           | `components?`, `enabled?`, `index?`                                | `entity`, `components` (the IDs in their order)    |
| `removeEntity`        | `entity`                                                           |                                                    |
| `duplicateEntity`     | `entity`                                                           | `entity`, `components` (the IDs in their order)    |
| `addComponent`        | `entity?`, `asset?`, `type`, `fields?`, `enabled?`, `index?`       | `component`                                        |
| `removeComponent`     | `component`                                                        |                                                    |
| `setField`            | `component`, `field`, `value`                                      |                                                    |
| `clearField`          | `component`, `field`                                               |                                                    |
| `setEnabled`          | `id` (`e_`, `a_`, or `c_`), `enabled`                              |                                                    |
| `setEntityName`       | `entity`, `name` (an empty name clears the name)                   |                                                    |
| `addAsset`            | `components?`, `enabled?`, `index?`                                | `asset`, `components` (the IDs in their order)     |
| `setAssetName`        | `asset`, `name`                                                    | `asset`, `name`                                    |
| `removeAsset`         | `asset`, `clear?`                                                  |                                                    |

A field is `{ label, type, accept?, requires? }`. `type` is one of the ten field types. `accept` is for `bytes` only. `requires` is the ID of a component type for an `asset` field and for an `asset-list` field, and a list of `{ name, type, accept? }` for a `component` field (`accept` of an item is one media type). A component of `addEntity` is `{ type, fields?, enabled? }`. `fields` maps field IDs to values. The value of an `image-list` field is a list of items `{ image, candidate?, notes }`: `image` is a content hash, `candidate` is the optional ID of an asset of the same model, and `notes` is an object of strings, numbers, and booleans (`{}` is correct).

`setEnabled` sends `set-entity-enabled` for an ID that starts with `e_`, `set-asset-enabled` for an ID that starts with `a_`, and `set-component-enabled` for an ID that starts with `c_`. Another ID gives an error that names the argument `id`.

`setEntityName` sends one `set-entity-name` input with a new ID for a component type, a field, and a component. The store uses only the IDs that it needs.

Each result that the hub accepts is `{ "ok": true, "seq": <n>, ...the new IDs }`. After `removeComponentType` and `removeField`, `warnings` has one line for each script or view sidecar of the target that names the removed component type (`The script Color names the removed component type.`) or maps a prop to the removed field (`The view Count maps the prop count to the removed field.`). A removal changes no sidecar.

`removeComponentType` of the target `workbench` refuses a type that a stage of a pipeline has: `The stage type <label> is used by the pipelines of: <files of the assets>. Remove these stages first.`

### The tool addStageType

`addStageType` adds a stage type: one component type of the workbench with the standard fields of a stage and then the settings. It takes `label` (1 to 64 characters), the optional `cost` (the price of one run in US dollars) and `each`, and `settings` (at most 32 fields, each as in `addComponentType`). It takes no `target`. The result is `{ ok, seq, componentType, fields, sidecar }`. `fields` maps each label to its field ID. `sidecar` is `{ componentType, stage: { each?, cost? } }`, the argument `sidecar` of `writeScript`. A stage type costs money when its script has a secret.

The tool refuses these arguments, and sends no input:

- `settings.<n>.label: "<label>" is a standard field of a stage.`
- `label: The name Result is the name of the result of the pipeline.`
- `label: The workbench has a component type with the label <label>.`

### The tool deriveStageType

`deriveStageType` makes a stage type of the project from a stage type of Wishem. It takes `from` (the label of a stage type of Wishem) and `label` (1 to 64 characters). The name of the new script and view is the words of `label`, each with a capital first letter (`My file` gives `MyFile`). The words are the runs of ASCII letters and digits.

The tool sends these inputs of the wish:

1. The component type, with the fields of the original and new IDs.
2. The script, with `stage.from` (the label of the original), the `secrets` of the original, and the stored wish `A copy of the stage type <from>.` with `by: "agent"`.
3. The view, when the original has one, with each helper file of its folder that the workbench does not have.

The script and the view pass the check of `writeScript` and `writeView`. The result is `{ ok, seq, componentType, script, view? }`, where `script` and `view` are names. When the second or third write fails, the error result names what the call added.

The tool refuses these arguments, and sends no input:

- `from: <from> is not a stage type that comes with Wishem.` (also for `Pipeline`)
- `label: The name Result is the name of the result of the pipeline.`
- `label: The workbench has a component type with the label <label>.`
- `label: The label "<label>" gives no name for a script. A name starts with a letter.`
- `label: The name <name> comes with Wishem.`
- `label: The workbench has a script or a view with the name <name>.`

While the part `update` holds a fault, an accepted result also holds `fault`. The keys of `fault` are `script`, `event`, `entity`, `component`, `message`, and `seq`. `seq` is the input that caused the fault, so it can be earlier than the `seq` of the result. A fault with no entity or no component holds the empty string there. The rule applies to each tool that sends one input, for example `writeScript` and `writeView`.

A refused change is an error result. Its text is `The store refused the change.` and one line for each problem: `- <message> (at <path>)`. `structuredContent` is `{ "ok": false, "reason": "invalid", "problems": [...] }`. The store refuses a change that makes the model not correct, for example `removeComponentType` of a type that a component has, or `addField` of a `bytes` field with no `accept`. A refused change is not in the record.

Other error results:

- `The workbench is stopping, so the change was not made.` when the hub stops.
- `The wish session is closed.` when the session closes before the input is sent.
- The MCP error for arguments that the schema refuses. It names the argument. No input is sent.

Each removal has `destructiveHint: true`.

## The tool putImage

`putImage` keeps an image in the byte storage of the target and gives its hash. It has the arguments `target`, `name?`, and exactly one of `pixels` and `svg`. `pixels` is `{ palette, rows, scale? }`: `palette` maps one character to a color, `rows` is a list of strings, and `scale` repeats each pixel (1 to 16). `pixels` gives a PNG. `svg` is SVG text, which the tool checks against an allow list. `name` is the name of the asset file of the first asset that uses the image.

The tool calls `put` of the `ByteWriter` of the target, which is the option `bytes` of `startToolServer`. With the target `workbench`, when `bytes` also has a writer for the product, the tool then calls `put` of the product writer with the same data, media type, and name. So a workbench script can write the hash into a product asset. The result gives the hash and the entry of the workbench `put`. `putImage` sends no input of the wish. After a kept image it calls the option `onImageCall` of `startToolServer` with `{ wish, tool: 'putImage', hash }`. The result is `{ ok, hash, mediaType, size, width?, height? }`. The option `byteIndexes` names the part of the byte index of each target. The default is `{ workbench: 'bytes', product: 'product-bytes' }`.

Error results:

- `The <target> has no byte storage.` when the option `bytes` has no entry for the target.
- `The call needs exactly one of the arguments "pixels" and "svg".`
- A text that names the argument (and for a pixel, its row and column) for an image that is not correct.
- `The byte storage could not keep the image: <message>` when `put` throws.
- The error result of the product `put` when that `put` refuses the image or throws. The bytes of the workbench `put` stay.
- `The byte storages gave different hashes for the same image.` when the two `put` calls give different hashes.
- `The wish session is closed.` when the session closes before `put`.

`putImage` has `destructiveHint: false` and `idempotentHint: true`: equal bytes give one hash.

## The pipeline tools

The tools of the image pipeline read and change the pipeline of an image asset of the product. They take no `target`. They use the actions of `@thrashplay/wishem-image-pipeline`, and each input has the wish ID as its source. The option `stageTypes` of `startToolServer` gives the stage types of the workbench at the time of a call. With no option, the workbench has no stage type.

| Tool            | Arguments                                          | Result                               |
| --------------- | -------------------------------------------------- | ------------------------------------ |
| `readPipeline`  | `asset?`, `wait?`, `timeout?`                      | The pipeline, or `assets`            |
| `addImageAsset` | `source`, `file?`, `name?`, `width?`, `height?`    | `seq`, `asset`, `pipeline`           |
| `setResult`     | `asset`, `width?`, `height?`, `blank?`, `pick?`    | `seq`                                |
| `addStage`      | `asset`, `type`, `position?`                       | `seq`, `component`                   |
| `removeStage`   | `asset`, `stage`                                   | `seq`                                |
| `moveStage`     | `asset`, `stage`, `position`                       | `seq`                                |
| `setStage`      | `asset`, `stage`, `enabled?`, `name?`, `settings?` | `seq`                                |
| `runStage`      | `asset`, `stage?`, `values?`, `wait?`              | `seq`, `pipeline` (not with no wait) |
| `stopStage`     | `asset`, `stage?`                                  | `seq`                                |
| `selectOutput`  | `asset`, `stage`, `pictures`                       | `seq`                                |
| `keepOutput`    | `asset`, `stage`                                   | `seq`                                |
| `setReferences` | `asset`, `stage`, `setting?`, `references`         | `seq`                                |

The tools of the earlier states use the option `history` of `startToolServer`, a `PipelineHistory` of `@thrashplay/wishem-image-pipeline/node`. With no option, `listPipelineStates` and `restorePipelineState` give an error.

| Tool                   | Arguments                              | Result                                                           |
| ---------------------- | -------------------------------------- | ---------------------------------------------------------------- |
| `listPipelineStates`   | `asset`                                | `states`, newest first                                           |
| `restorePipelineState` | `asset`, `state`                       | `seq`                                                            |
| `removePictures`       | `asset`, `stage`, `pictures`, `force?` | `seq`                                                            |
| `collectGarbage`       | `asset?`, `confirm?`                   | `count`, `entities`, `removed`, `pictures` (no `confirm`), `seq` |
| `promotePicture`       | `asset`, `stage`, `picture`, `name?`   | `seq`, `asset`, `pipeline`                                       |

`state` is a `key` that `listPipelineStates` gave. `restorePipelineState` runs the plan of `restoreState`: it also makes the byte storages hold the bytes of the state. A key that the list does not hold gives `state: This key is not a state of the asset. Call listPipelineStates.`. `removePictures` names the first picture that the plan refuses, for example `pictures.0`. `collectGarbage` with no `confirm` sends no input.

The pipeline of `readPipeline` is the `PipelineView` of the package, with the settings of each stage by name and each picture with the width and the height of the byte index. With no `asset`, the result has one line for each image asset. With `asset` and `wait`, `readPipeline` gives the pipeline when it is settled, or after `timeout` seconds (1 to 900, default 60). It also waits for the pipeline of an image asset that has none yet.

`stage` is the name or the component ID of a stage. `runStage` and `stopStage` with no `stage` act on the pipeline component, which gives the result. `addStage` takes the label or the ID of a stage type that is offered. `pick` of `setResult` is the label or the hash of a picture of the input of the pipeline component, and `null` clears a value. `keepOutput` makes a stage that is out of date current with no run. `setReferences` replaces the references of a stage. Each reference is `{ name, asset }`, `{ name, asset, stage }`, `{ name, picture }`, or `{ name, keep }`. `keep` is the name of a reference of the setting, which stays as it is with the name `name`.

`readPipeline` gives `cost` of each pipeline, `spent` and `references` of each stage, and with no `asset` the `total` of the project.

A problem of a plan is an error result that starts with the name of the argument, for example `position: The position is not from 0 to 1.`. The tool then sends no input.

Before the inputs of a plan, a tool copies each picture of the plan into the workbench byte storage with `read` and `put` of the `ByteWriter`. The picture can be in the product byte storage or in the workbench byte storage.

Before each run of a stage that costs money, `runStage` sends a run request (`agent/ask`) and waits for the answer of the designer. `file` is the first path of the asset, or the asset ID. `price` is the estimate of `generatePrice` for a `Generate` stage, or `unknown` for a size with no price. For each other stage type it is `cost` of the sidecar, or null. After `allow`, the tool sends the event `run`. After `deny`, `expired`, or a stop, it sends no input and gives the error `The designer did not approve the run.` A call that ends while the request waits (`callLimitMs`) gives the pending result `{ ok: false, pending: true, stage: "waiting", seq }`. It is not an error. A call with the same `asset` and `stage` joins the open request.

With `wait` (the default), `runStage` ends when the pipeline is settled, when a task of the pipeline fails, or at the time limit of the task and 30 seconds.

The stage type `File` and the type `Pipeline` are in the package of Wishem. In the target `workbench`, `writeScript`, `editScript`, `writeView`, `editView`, `removeComponentType`, `addField`, and `removeField` refuse them. `readScript` gives their code from the package.

## The package tools

`addPackage` and `removePackage` change the packages of the project. They need the option `packages` of `startToolServer` (a `PackageView`: the root of the project, and `view`, which reads the metadata of a package) and the model subsystem `packages` in the hub. Without them, each call gives the error `This workbench has no packages. Start it with wishem workbench in a project.`

`addPackage` has the arguments `name`, `range`, and `side` (`product` or `workbench`). `@thrashplay/wishem-core` checks the three values (`packageNameProblem`, `rangeProblem`, and `sideProblem`) before any process starts and before any input. The tool then follows these steps:

1. When the side has the package in `dependencies` with the same range, the result has `unchanged: true`. No input is sent.
2. `view` reads the metadata. A failure gives `The workbench could not read <name>@<range> from the registry. <reason>`. A range with no version that is 24 hours old gives `No version of <name> in <range> is older than 24 hours, so the install refuses it. Ask for an older range.`
3. The tool sends `agent/ask` and waits for the answer of the designer. `denied`, `expired`, and `stopped` give an error with `answer`, and no `packages/add`.
4. After `allow`, the tool sends `packages/add` and waits for the report `installed` or `failed` of the install. A `failed` report gives an error with `message` and `lines`. A change of the package files by a person (the state `needed`) ends the wait with an error. An install that runs more than 360 seconds ends with an error, and the add stays.
5. The result has `version`, `install`, `entryPoints` (each with its `specifier` and its types file or `null`), `types` (`package`, `types-package`, or `none`), and `typesText` (the first types file, at most 16384 characters). A package with an install script adds the warning `The install script of <name> did not run. The package can fail.`

The checker gives the types files: `CodeChecker.resolvePackage(files, specifiers)` resolves each specifier from the scripts folder of the side with the rules of `checkScript`. The tool reads files only under the real path of the project root.

One call ends after about 240 seconds (`callLimitMs`). When the designer has not answered, or the install still runs, the result is `pending` with `stage` `waiting` or `installing`. It is not an error. A call with the same `name`, `range`, and `side` joins the open request: it sends no second `agent/ask` and no second `packages/add`. The wish session keeps the open request (`ToolContext.session`). `installLimitMs` and `callLimitMs` of `ToolServerOptions` are for tests.

`removePackage` has the arguments `name` and `side`. It sends `packages/remove` with no request, waits for the install, and gives `warnings`: one line for each script of the side that imports the package. When neither `dependencies` nor `devDependencies` of the side names the package, the error is `The <side> has no package <name>.` `removePackage` has `destructiveHint: true`.

## The tool playTest

`playTest` runs the product in a new product construct and changes nothing in the project. It needs the option `playTest` of `startToolServer` (`PlayTestOptions`) and the part of the product store. `PlayTestOptions.launch` is a `PlayTestLauncher`, for example a `ProductConstructLauncher` of `@thrashplay/wishem-construct-manager`. `PlayTestOptions.onLine` gets each output line of a construct with its ID. `limitMs`, `filesLimitMs`, `stepWaitMs`, and `runAllLimitMs` are for tests.

The construct has the ID `play-test-<n>` (`n` counts from 1 for each tool server), the authored product model, the byte index of the product, no clock, and no task runner. The input port of the steps has the wish ID.

Before the launch, the tool waits until the product scripts folder (`folders.product.scripts`) has the code of the state. Each `scripts/` entry of the code part of the product must have a file with the same text, and the folder must have no other script file (`isCodeFileName` of `core`). The tool checks each 50 ms for at most 5 seconds. With no scripts folder or no code part, it does not wait.

The arguments are `steps` and `read`. A step is one of:

- `{ "set": { component, field, value } }`: one input `store/set-field`.
- `{ "send": { component, name, values? } }`: one input `update/send` with the custom event `name` and, when the step has them, `values`. The handler reads them as `context.event.values`. The update subsystem checks them (`eventValuesProblem` of `@thrashplay/wishem-scripts`). Values that are not correct give a refused step.
- `{ "advance": { ticks } }`: `ticks` inputs `time/advance`, each with the step length of the part `time` (`stepMs`, default 50).

`read` lists component IDs of entities of the product. At most 200 steps, 20 components in `read`, 1 to 1000 ticks in one `advance`, and 10000 ticks in all.

```json
{ "steps": [{ "advance": { "ticks": 3 } }], "read": ["c_3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73"] }
```

The result of that call with the sample product:

```json
{
  "construct": "play-test-1",
  "start": [
    {
      "id": "c_3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73",
      "entity": "e_99969ed3-f499-4dbb-bf6d-958db4542884",
      "type": "ct_6af38bd9-a91d-49d9-9370-fa4e6c04769d",
      "typeLabel": "Counter",
      "enabled": true,
      "fields": [{ "id": "fld_ef085a2e-22ef-4409-bac4-9cd5648d0705", "label": "count", "value": 0 }]
    }
  ],
  "steps": [
    {
      "step": 1,
      "kind": "advance",
      "ok": true,
      "time": { "ticks": 3, "now": 150 },
      "values": [
        {
          "id": "c_3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73",
          "entity": "e_99969ed3-f499-4dbb-bf6d-958db4542884",
          "type": "ct_6af38bd9-a91d-49d9-9370-fa4e6c04769d",
          "typeLabel": "Counter",
          "enabled": true,
          "fields": [{ "id": "fld_ef085a2e-22ef-4409-bac4-9cd5648d0705", "label": "count", "value": 3 }]
        }
      ]
    }
  ],
  "faults": [],
  "tasks": []
}
```

- `start` holds the values after `update/start`. It is empty when the run stops at the start. `steps` holds each step that ended. The step number `0` is the start.
- `faults` holds each fault (`step`, `script`, `event`, `entity`, `component`, `message`). After a fault, the play-test sends `update/resume` and continues. `update/resume` sends the held events again, for example `start` and `changed`. A handler of such an event that always throws gives equal faults at one step. The run then stops with `faults` at 20, and no later step runs.
- `tasks` holds each task mark of the run (`step`, `component`, `script`, `event`). No task runs.
- `stopped` (`step`, `reason`, `text`) is set when the run ends early. The reason `refused` also has `problems`: the hub refused an input. The reason `faults` is 20 faults. The reason `limit` is a run of more than 60 seconds after the launch. The reason `ended` is a construct that ended or that did not apply an input in 5 seconds.

Error results, with no construct:

- `This workbench cannot run a play-test.` with no option `playTest` or no product.
- `The product has no component of an entity with the ID <id>.`
- `The steps have <n> ticks. The limit is 10000.`
- `A play-test runs. Call playTest again after it ends.`
- `The script files of the product are not written yet. Call playTest again.` after the 5 seconds of the wait.
- The MCP error for arguments that the schema refuses.

A launch that fails gives an error with the message of the launcher. A close of the wish session ends the call with `The wish session is closed.` Each call closes its construct before it ends. `ToolServer.close()` waits until the construct of a running play-test is closed. `playTest` has `readOnlyHint: true`.

The folder `fixtures/play-test/` holds the product of the tests: the model folder `model/` and the folder `scripts/`. A hero has a `Body` at `x` 0, a `Sword` that targets the `Body` of a creature, and a `Beacon`. The creature has a `Body` at `x` 5. `Body` sets `mood` from `random()` at each tick. `swing` of `Sword` defeats the target at the next tick when the two `x` values differ by 1 or less. `ping` of `Beacon` is a task that gets an image from a service. `Beacon.ts` holds the placeholder URL `http://fake-image.invalid`. A test writes the URL of its fake image service into its copy.

## The tools of the kept play-tests

A kept play-test is the file `tests/<name>.playtest.json` of the code part of the product (`product/tests/` on disk). The tools have no argument `target`. `keepPlayTest` and `removePlayTest` need `folders.product.tests`. With no folder, they give `This workbench has no folder of kept play-tests.` The other tools read the code part of the state.

- `keepPlayTest { name, rule, steps, expect }` checks the name and the file (`parseKeptPlayTest`), runs the steps as `playTest` does (one run at a time, the same busy error), and checks the values (`checkExpectations`). When each value is right, it sends one `product-code/set-files` input of the wish and gives `{ name, path, replaced }`. `replaced` is `true` when a play-test with that name existed. When a value is wrong, it gives an error with one line for each failure (`describeFailure`) and sends nothing.
- `removePlayTest { name }` sends one input with the value `null` and gives `{ name, removed: true }`. A name that is not kept gives an error that names it.
- `listPlayTests {}` gives `{ tests: [{ name, rule }] }` in the order of the names. A file that is not correct gives `{ name, problem }`. It has `readOnlyHint: true`.
- `readPlayTest { name }` gives `{ name, rule, steps, expect }`, or an error with the problems of the file. It has `readOnlyHint: true`.
- `runPlayTests { names? }` runs each kept play-test, or each named one, one after the other in the order of the names, with the runner of `playTest` (the same busy error). It gives `{ results: [{ name, pass, failures }], notRun }`. One call has a total limit of 240 seconds (`RUN_PLAY_TESTS_LIMIT_MS`). The call always handles the first name. Before each next name, when the limit is reached, it starts no more runs, and `notRun` holds the names that it did not handle, in the order of the names. `notRun` is `[]` when the call handled each name. The agent calls again with `names` set to `notRun`. `runAllLimitMs` of `PlayTestOptions` sets the limit for tests. A name that is not kept gives `pass` `false` and the failure `No kept play-test has this name.` A file that is not correct gives `pass` `false` and its problems, and the others run. It has `readOnlyHint: true`.

One undo of the wish restores the files of `tests/` that the wish changed.

## The tool readGame

`readGame` reads the product construct `play`, which is the game that the designer plays. It sends no input, starts no construct, and has `readOnlyHint: true`. It needs the option `game` of `startToolServer` (`GameReader`): `read()` gives the joined state of `play`, or `undefined` when `play` is not live. One result comes from one call of `read()`, also while `play` runs.

The argument is `read`: at most 20 component IDs of entities of `play`. It has no argument `target`.

```json
{ "read": ["c_3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73"] }
```

The result of that call with the sample product, with `play` paused after 35 ticks from the authored `count` `5`:

```json
{
  "construct": "play",
  "time": { "ticks": 35, "now": 1750, "running": false },
  "values": [
    {
      "id": "c_3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73",
      "entity": "e_99969ed3-f499-4dbb-bf6d-958db4542884",
      "type": "ct_6af38bd9-a91d-49d9-9370-fa4e6c04769d",
      "typeLabel": "Counter",
      "enabled": true,
      "fields": [{ "id": "fld_ef085a2e-22ef-4409-bac4-9cd5648d0705", "label": "count", "value": 40 }]
    }
  ],
  "fault": null,
  "waiting": []
}
```

- `values` has one item for each ID of `read`, in the order of `read`, in the form of a value of `playTest`. The values are the live values of `play`.
- `fault` is the held fault of `play` (`script`, `event`, `entity`, `component`, `message`), or `null`.
- `waiting` has one item for each script that waits for a missing field (`script`, `componentType`, and `missing` with `prop` and `field`).

Error results:

- `This workbench cannot read the game.` with no option `game`.
- `The game does not run. Ask the designer to press Run, and then call readGame again.` when `read()` gives `undefined`, and the entry `play` does not have the status `failed` with a message.
- `The game stopped with the error: <message>. Ask the designer to press Run, and then call readGame again.` when the entry `play` of the part `constructs` has the status `failed` with a message. `<message>` has no end period.
- `The game has no component of an entity with the ID <id>.`
- The MCP error for arguments that the schema refuses.

## The tool reply

`reply` keeps the answer of the agent in the wish session. It is the last tool of `TOOL_NAMES`, it has `readOnly: true`, and it sends no input. It takes `text` (1 to 4000 characters), `changes` (at most 50 items `{ target, text }`, with `target` `product` or `workbench` and `text` of 1 to 500 characters), and `assumptions` (at most 20 texts of 1 to 500 characters). `ANSWER_LIMITS` holds the limits. The result is `{ "answer": { text, changes, assumptions } }`. While the part `update` holds a fault, the result is `{ answer, fault }`, with the keys of `fault` in "The change tools". The result is not an error, and the session keeps the answer.

```json
{
  "text": "The color fill flickers.",
  "changes": [{ "target": "product", "text": "The script Color picks a warm color two times a second." }],
  "assumptions": ["Two times a second."]
}
```

The tool checks the targets against the live inputs of the wish (`liveInputs`, with the source of the wish). An input of the store or of the code part of a target is a change of that target. A `packages/add` or `packages/remove` is a change of the target of its `side`. The tool skips each input of the type `agent/*`. The tag of `product` is `game`, and the tag of `workbench` is `workbench`. The tool gives the first problem as an error result:

- `The reply tags a change "<tag>", but the wish made no change of the target <target>.`
- `The wish changed the target <target>, but the reply tags no change "<tag>".`

A try input is not a change of its target. An input of a code part is a try input when each path that it sets is a try path. A try path is a path that meets both of these conditions:

- The code part did not have the path before the first accepted input of the session that set it.
- The last live input of the wish that sets the path sets `null`.

For example, a wish writes a view only for a try and then calls `removeView`. The reply tags no change for that view.

A call on a closed session gives `The wish session is closed.` and keeps no answer.

`WishSession.answer()` gives the answer of the last successful call. It gives `undefined` when the session has no answer, when the wish made a change after the call, or when the live inputs of the wish no longer pass the check (for example after a rewind that removes a tagged change). A later call replaces the answer. The answer of a session does not depend on the answer of another session.

## Use in the workbench

The `start` script of `@thrashplay/wishem-workbench-app` starts the tool server in the workbench process (`startToolServer({ hub, folders, bytes, port })`). It gives the hub of the workbench construct, the byte storage of each store (`bytes`), and the folders of the views and of the product scripts:

- `workbench`: the folder `--views`, and the map `viewPackages` (`@thrashplay/wishem-ui`, so that a workbench view imports the toolkit).
- `product` (only with `--product`): the folders `--product-views` and `--product-scripts`.

The script prints `wishem: tool server at <address>` before the address of the page, and exposes the server as `Workbench.tools`. The dev script `scripts/call-tools.ts` opens a wish session through `Workbench.tools` and sends the tool calls of a JSON file through the real transport. See the README of `workbench-app`.

## Example

The test `src/readme-example.test.ts` runs this example.

```ts
import { createStore } from '@thrashplay/wishem-core'
import { createHub } from '@thrashplay/wishem-hub'
import { newWishId, startToolServer } from '@thrashplay/wishem-agent'
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'

const hub = createHub({ subsystems: [createStore()] })
hub.start()

const server = await startToolServer({ hub, folders: {} })
const session = server.openSession(newWishId())

const client = new Client({ name: 'example', version: '1.0.0' })
await client.connect(
  new StreamableHTTPClientTransport(new URL(session.url), {
    requestInit: { headers: { Authorization: `Bearer ${session.token}` } },
  }),
)

const topics = await client.callTool({ name: 'guide', arguments: {} })
console.log(topics.structuredContent)

await client.close()
await session.close()
await server.close()
hub.stop()
```

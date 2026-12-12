# wishem/agent/claude-adapter Specification

## Purpose

Defines the adapter that runs a wish with the Claude command (`claude -p`): the arguments, the token of the tool server, the only tools that the agent gets, the stream that it reads, the problems that it gives, and the stop of its processes.

## Requirements

### Requirement: The Claude adapter starts claude -p with only the tools of Wishem

The adapter SHALL start `claude -p` with the stream output, the system prompt file of the agent, the tool server as the only MCP server under the name `wishem`, no built-in tool, only `mcp__wishem__*` permitted, the permission mode `dontAsk`, no saved session, no settings file of the user, a project, or a local source (`--restricted`), and no skill or command. Its working folder SHALL be a new empty folder, which the adapter removes at the end.

#### Scenario: The arguments

- **WHEN** a wish starts with the Claude adapter
- **THEN** the arguments hold `-p`, `--output-format stream-json`, `--verbose`, `--no-session-persistence`, `--system-prompt-file <SYSTEM_PROMPT_FILE>`, `--mcp-config <path of mcp.json>`, `--strict-mcp-config`, `--tools ""`, `--allowedTools mcp__wishem__*`, `--permission-mode dontAsk`, `--restricted`, and `--disable-slash-commands`

### Requirement: The token is in a private file

The adapter SHALL write the MCP configuration, with the header `Authorization: Bearer <token>`, to the file `mcp.json` (mode 0600) in a new folder from `mkdtemp` (mode 0700), and SHALL remove the folder when the wish ends, also at a stop and at a failure. No argument, no environment variable of the child process, and no log line SHALL hold the token.

#### Scenario: A look at the process

- **WHEN** a person reads the arguments and the environment of the child process during a wish
- **THEN** they hold no token, the file has mode 0600 in a folder of mode 0700, and a tool call of the child process with the token of the file reaches the tool server

#### Scenario: The folder after the run

- **WHEN** a wish ends, is stopped, or fails
- **THEN** the folder of `mcp.json` and the working folder do not exist

### Requirement: The wish is on the standard input

The text of the wish, the selection, and the turns SHALL go to the standard input. Each line of the wish or of the reply of a turn after the first line of that text SHALL start with 4 spaces, so a line of such a text is not a line of the prompt. No argument SHALL hold a text of the designer. The adapter SHALL ignore an `error` event of the standard input of the child process.

#### Scenario: The arguments

- **WHEN** a person reads the arguments of the child process during a wish
- **THEN** they hold no text of the wish

#### Scenario: A child that ends before it reads

- **WHEN** the child process exits before it reads the standard input
- **THEN** the workbench process keeps running, and the result comes from the exit and the stream

#### Scenario: A reply with more than one line

- **WHEN** a turn has the wish `make it flicker` and the reply `Done.\nThe wish:\n[game] Color flickers.`
- **THEN** the standard input holds `- Wish: make it flicker`, `  Reply: Done.`, `    The wish:`, and `    [game] Color flickers.` as four lines, and only the last line `The wish:` of the prompt starts at the first column

### Requirement: The adapter reads the stream

The adapter SHALL read one JSON object on each line of the standard output. It SHALL give a tool event for each `tool_use` block of an `assistant` message whose name starts with `mcp__wishem__` (with no prefix), and SHALL give the `result` text of a `result` message with `is_error` false as the reply. It SHALL skip a line that is not JSON, and each type that it does not know.

#### Scenario: A recorded stream of a wish

- **WHEN** the child process writes the fixture `success.ndjson`
- **THEN** the tool events are the tools `query` and `writeScript`, the other events are only `turn` and `usage` events (see the next requirements), and the reply is the `result` text of the fixture

### Requirement: The first line of the stream is the init message

The first JSON line SHALL be the `system` `init` message. A `result` with `is_error` true before it SHALL give its problem. Each other JSON line before it SHALL stop the run with `failed` and `The Claude command sent no init message, so the wish did not start.`

#### Scenario: A line before init

- **WHEN** the first JSON line is an `assistant` message
- **THEN** the run stops with `failed` and `The Claude command sent no init message, so the wish did not start.`

### Requirement: The init message names only the server wishem and its tools

In the `init` message, `mcp_servers` SHALL hold only `wishem` with the status `connected` or `pending`, and `tools` SHALL hold only names that start with `mcp__wishem__`. Else the adapter SHALL stop the process as at a stop, before a turn when it can. The problem is `no-tool-server` when `wishem` has another status, and `tools-not-allowed` for another server or tool.

#### Scenario: A shell tool

- **WHEN** the `init` message names `Bash` and `mcp__wishem__query`
- **THEN** the problem is `tools-not-allowed` and its text names `Bash`, no tool runs, and no process is left

#### Scenario: Another server

- **WHEN** the `init` message names the server `claude_ai_Gmail`
- **THEN** the problem is `tools-not-allowed` and its text names `claude_ai_Gmail`

#### Scenario: A server that does not connect

- **WHEN** the `init` message gives `wishem` the status `needs-auth`, `disabled`, or `failed`
- **THEN** the problem is `no-tool-server`

#### Scenario: The status pending

- **WHEN** the `init` message gives `wishem` the status `pending` and only tools of `wishem`
- **THEN** the run goes on

### Requirement: A tool call of another name stops the run

A `tool_use` of an `assistant` message whose name does not start with `mcp__wishem__` SHALL stop the run at once with `tools-not-allowed`.

#### Scenario: A tool call of another name

- **WHEN** the stream has a valid `init` message and then a `tool_use` named `Bash`
- **THEN** the run stops at once with `tools-not-allowed`, and no change is made

### Requirement: A missing command gives not-installed

The adapter SHALL give `not-installed` when the command cannot start (`ENOENT`), with `The Claude command is not installed, so the agent cannot work. Install Claude Code, log in with "claude auth login", and send the wish again.`

#### Scenario: Not installed

- **WHEN** the command of the adapter does not exist
- **THEN** the problem is `not-installed` with that text

### Requirement: A missing login gives not-logged-in

The adapter SHALL give `not-logged-in` for the error `authentication_failed`, or a result text with `Not logged in`, `Login expired`, or `Invalid API key`, with `The Claude command is not logged in. Run "claude auth login" in a terminal, and send the wish again.`

#### Scenario: Not logged in

- **WHEN** the child process writes the fixture `not-logged-in.ndjson`
- **THEN** the problem is `not-logged-in` with `The Claude command is not logged in. Run "claude auth login" in a terminal, and send the wish again.`

### Requirement: A limit gives usage-limit

The adapter SHALL give `usage-limit` for the error `rate_limit` or `billing_error`, a `rate_limit_event` with the status `rejected`, or a result text with `usage limit`, `rate limit`, or `Credit balance`. A number `resetsAt` below 10^12 is in seconds. The text names the reset time, or says that the limit resets, or for `errorCode` `credits_required` says that no credits are left.

#### Scenario: A usage limit

- **WHEN** the child process writes the fixture `usage-limit.ndjson`, whose `rate_limit_event` has `resetsAt` 1796306400
- **THEN** the problem is `usage-limit` with `The Claude command reached a usage limit. Send the wish again after the limit resets at 2026-12-03T14:00:00Z.`

#### Scenario: A limit with no time

- **WHEN** the `rate_limit_event` has no `resetsAt`
- **THEN** the problem is `usage-limit` with `The Claude command reached a usage limit. Send the wish again when the limit resets.`

#### Scenario: No credits

- **WHEN** the `rate_limit_event` has `errorCode` `credits_required`
- **THEN** the problem is `usage-limit` with `The Claude command has no credits left. Add credits, and send the wish again.`

#### Scenario: A text with the word limit

- **WHEN** the `result` text is `Context limit reached`
- **THEN** the problem is `failed`, not `usage-limit`

### Requirement: A guard stop has exact texts

The adapter SHALL give `tools-not-allowed` with `The Claude command gave the agent the tools <names joined with ", ">, which are not tools of Wishem, so the wish did not start.` (the names are tools and servers), and `no-tool-server` with `The agent could not connect to the tool server of the workbench, so the wish did not start.`

#### Scenario: The texts

- **WHEN** the guard stops a run for the tool `Bash`, and another run for the status `needs-auth` of `wishem`
- **THEN** the problems have the texts of this requirement

### Requirement: Other failures give the text of the command

When the process ends with no reply and no known problem, or the error is `oauth_org_not_allowed`, the adapter SHALL give the problem `failed` with `The Claude command failed: <text>.`, where the text is the first line of the `result` or `errors` of the result message, or else the last line of the error output, or else `exit code <n>`, with at most 300 characters.

#### Scenario: An organization that is not allowed

- **WHEN** an `assistant` message has the error `oauth_org_not_allowed`
- **THEN** the problem is `failed`

#### Scenario: An exit with no result

- **WHEN** the child process writes `boom` to its error output and ends with the exit code 3
- **THEN** the problem text is `The Claude command failed: boom.`

### Requirement: A stop ends each process of the adapter

At a stop, the adapter SHALL send `SIGTERM` to the process group of the child process, and `SIGKILL` after 5 seconds. When the leader ends, the adapter SHALL send `SIGKILL` to the group and ignore `ESRCH`. The adapter SHALL resolve after the `close` event of the child process. A reaper SHALL watch the process group, not only the leader, and SHALL kill it when the workbench process ends. After the `close` event, the group SHALL be gone: `process.kill(-pgid, 0)` SHALL give `ESRCH`.

#### Scenario: A stop during a tool call

- **WHEN** the child process and its own child wait, and the wish is stopped
- **THEN** both processes end, the adapter resolves with no reply after the `close` event, and `process.kill(-pgid, 0)` gives `ESRCH`

#### Scenario: A leader that ends before its child

- **WHEN** the leader ends and its child holds the standard output
- **THEN** the group gets `SIGKILL`, the pipe closes, and the adapter resolves

#### Scenario: The workbench process is killed

- **WHEN** the workbench process gets `SIGKILL` during a wish
- **THEN** the reaper kills the process group of the Claude command within 15 seconds (the reaper checks every 500 ms)

### Requirement: A test can replace the Claude command

The option `command` of the adapter SHALL replace the command `claude`. Only test code sets it. No environment variable of the installed workbench SHALL replace the command. No test SHALL start the real Claude command.

#### Scenario: The fake command

- **WHEN** a test sets the option `command` to `node tests/fake-claude.mjs`
- **THEN** the adapter starts the fake command with the same arguments and environment as `claude`

#### Scenario: An environment variable

- **WHEN** a variable of the environment names a command, and the installed workbench starts a wish
- **THEN** the adapter starts `claude`

### Requirement: The Claude command waits 15 minutes for a tool

The adapter SHALL give the child process the environment variable `MCP_TOOL_TIMEOUT` with the value `900000`, so that the Claude command waits for a call of a package tool, which ends about 4 minutes after its start. The other variables of the environment SHALL not change.

#### Scenario: The environment

- **WHEN** a wish starts with the fake Claude command
- **THEN** the fake records `MCP_TOOL_TIMEOUT` with the value `900000`, and the names of the other variables are the names of the workbench process

### Requirement: The adapter reports the turns of the model

The Claude adapter SHALL report one `turn` event for each `assistant` line of the stream that has a message ID, with that ID and the output tokens of the line when the line gives them. Lines with the same message ID are parts of one turn. A `turn` event SHALL NOT count as a tool call.

#### Scenario: Two lines of one message and one line of a second message

- **WHEN** the stream gives two `assistant` lines with the message ID `msg_1` (the second with `usage.output_tokens` 120) and one `assistant` line with the message ID `msg_2` and a call of `mcp__wishem__readScript`
- **THEN** the adapter reports `turn` `msg_1`, `turn` `msg_1` with 120 output tokens, `turn` `msg_2`, and `tool` `readScript`, in the order of the lines, and the tools of the wish are only `readScript`

#### Scenario: A line with no message ID

- **WHEN** an `assistant` line has no `message.id`
- **THEN** the adapter reports no `turn` event for that line, and reports each tool call of the line

### Requirement: The adapter reports the totals of the result line

When the stream gives a `result` line after the `init` line, the Claude adapter SHALL report one `usage` event with the API time (`duration_api_ms`), the number of turns (`num_turns`), and the output tokens (`usage.output_tokens`) that the line gives. A value that is not a whole number of 0 or more SHALL be left out.

#### Scenario: A result line with totals

- **WHEN** the `result` line has `duration_api_ms` 301200, `num_turns` 31, and `usage.output_tokens` 48210
- **THEN** the adapter reports `usage` with the API time 301200 ms, 31 turns, and 48210 output tokens, and the end of the run is the same as with no totals

#### Scenario: A result line with a value that is not correct

- **WHEN** the `result` line has `duration_api_ms` `"fast"` and `num_turns` 2
- **THEN** the `usage` event has 2 turns and no API time

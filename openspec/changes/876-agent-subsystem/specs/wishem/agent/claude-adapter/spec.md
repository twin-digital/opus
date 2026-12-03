# Spec Delta

## Purpose

Defines the adapter that runs a wish with the Claude command (`claude -p`): the arguments, the token of the tool server, the only tools that the agent gets, the stream that it reads, the problems that it gives, and the stop of its processes.

## ADDED Requirements

### Requirement: The Claude adapter starts claude -p with only the tools of Wishem

The adapter SHALL start `claude -p` with the stream output, the system prompt file of the agent, the tool server as the only MCP server under the name `wishem`, no built-in tool, only `mcp__wishem__*` permitted, the permission mode `dontAsk`, and no saved session. Its working folder SHALL be a new empty folder, which the adapter removes at the end.

#### Scenario: The arguments

- **WHEN** a wish starts with the Claude adapter
- **THEN** the arguments hold `-p`, `--output-format stream-json`, `--verbose`, `--no-session-persistence`, `--system-prompt-file <SYSTEM_PROMPT_FILE>`, `--mcp-config <json>`, `--strict-mcp-config`, `--tools ""`, `--allowedTools mcp__wishem__*`, and `--permission-mode dontAsk`

### Requirement: The token and the wish are not in the arguments

The MCP configuration SHALL give the header `Authorization: Bearer ${WISHEM_TOOL_TOKEN}`, and the environment of the child process SHALL hold `WISHEM_TOOL_TOKEN`. The text of the wish, the selection, and the turns SHALL go to the standard input. No argument SHALL hold the token or a text of the designer.

#### Scenario: A look at the process

- **WHEN** a person reads the arguments of the child process during a wish
- **THEN** the arguments hold no token and no text of the wish, and a tool call of the child process reaches the tool server with the token of the session

### Requirement: The adapter reads the stream

The adapter SHALL read one JSON object on each line of the standard output. It SHALL give a tool event for each `tool_use` block of an `assistant` message whose name starts with `mcp__wishem__` (with no prefix), and SHALL give the `result` text of a `result` message with `is_error` false as the reply. It SHALL skip a line that is not JSON, and each type that it does not know.

#### Scenario: A recorded stream of a wish

- **WHEN** the child process writes the fixture `success.ndjson`
- **THEN** the events are the tools `query` and `writeScript`, and the reply is the `result` text of the fixture

### Requirement: The adapter refuses a run with more tools

When the `system` `init` message names a tool that does not start with `mcp__wishem__` and is not `EndConversation`, the adapter SHALL stop the process before a turn, and SHALL give the problem `tools-not-allowed` with `The Claude command gave the agent the tools <names>, which are not tools of Wishem, so the wish did not start.`

#### Scenario: A shell tool

- **WHEN** the `init` message names `Bash` and `mcp__wishem__query`
- **THEN** the problem text names `Bash`, no tool runs, and no process is left

### Requirement: The three problems of the Claude command have exact texts

The adapter SHALL give `not-installed` when the command cannot start (`ENOENT`), `not-logged-in` for the error `authentication_failed` or a result text of a login, and `usage-limit` for the error `rate_limit` or `billing_error`, or a `rate_limit_event` with the status `rejected`. Each SHALL have its exact text from design.md "Problems".

#### Scenario: Not logged in

- **WHEN** the child process writes the fixture `not-logged-in.ndjson`
- **THEN** the problem is `not-logged-in` with `The Claude command is not logged in. Run "claude auth login" in a terminal, and send the wish again.`

#### Scenario: A usage limit

- **WHEN** the child process writes the fixture `usage-limit.ndjson`, whose `rate_limit_event` has `resetsAt` 1796306400
- **THEN** the problem is `usage-limit` with `The Claude command reached a usage limit. Send the wish again after the limit resets at 2026-12-03T14:00:00Z.`

#### Scenario: Not installed

- **WHEN** the command of the adapter does not exist
- **THEN** the problem is `not-installed`

### Requirement: Other failures give the text of the command

When the process ends with no reply and no known problem, the adapter SHALL give the problem `failed` with `The Claude command failed: <text>.`, where the text is the first line of the `result` or `errors` of the result message, or else the last line of the error output, or else the exit code, with at most 300 characters.

#### Scenario: An exit with no result

- **WHEN** the child process writes `boom` to its error output and ends with the exit code 3
- **THEN** the problem text is `The Claude command failed: boom.`

### Requirement: A stop ends each process of the adapter

At a stop, the adapter SHALL send `SIGTERM` to the process group of the child process, and `SIGKILL` after 5 seconds. A reaper SHALL kill the process group when the workbench process ends. After a stop, no process of the group SHALL stay.

#### Scenario: A stop during a tool call

- **WHEN** the child process and its own child wait, and the wish is stopped
- **THEN** both processes end, and the adapter resolves with no reply

#### Scenario: The workbench process is killed

- **WHEN** the workbench process gets `SIGKILL` during a wish
- **THEN** the reaper kills the process group of the Claude command within 3 seconds

### Requirement: A test can replace the Claude command

The option `command` of the adapter, and the environment variable `WISHEM_TEST_CLAUDE_COMMAND` (a JSON list) of the start script, SHALL replace the command `claude`. Only a test sets them. No test SHALL start the real Claude command.

#### Scenario: The fake command

- **WHEN** a test sets the command to `node tests/fake-claude.mjs`
- **THEN** the adapter starts the fake command with the same arguments and environment as `claude`

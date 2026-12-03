# Design record

Text that no implementer needs: the check of the flags, the alternatives, and the reasons for the issues of the same files.

## The check of the flags of `claude -p` (2026-12-03)

The planner ran only `claude --version` (2.1.334), `claude --help`, `claude auth --help`, and `claude auth status --help`. The owner did not approve a call that sends a prompt to Anthropic, so no `claude -p` ran.

Verified with `--help` and the documents of Claude Code (`cli-reference`, `headless`, `mcp`, `permissions`, `agent-sdk/typescript`, `errors`):

- `-p`, `--output-format stream-json`, `--verbose` (the documents use it with `stream-json`), `--no-session-persistence` (print mode only), `--mcp-config` (a file or a JSON string), `--strict-mcp-config`, `--tools ""` (no built-in tool; it does not affect MCP tools), `--allowedTools` with `mcp__wishem__*`, `--permission-mode dontAsk` (`--help` lists it).
- `--system-prompt-file`: in the CLI reference ("replaces the default prompt"). `claude --help` of 2.1.334 does not list it, but the text of `--bare` names `--system-prompt[-file]`.
- The MCP configuration: `{"type":"http","url":…,"headers":{…}}`. The documents name the expansion of `${VAR}` only for `.mcp.json`, so the adapter writes the token into `mcp.json` (mode 0600) in a folder of mode 0700 and passes the path with `--mcp-config`.
- The MCP client of Claude Code supports the revision 2026-07-28, which the tool server serves.
- The stream: `system`/`init` (`tools`, `mcp_servers` with `status`), `assistant` (`message.content`, optional `error`), `user`, `rate_limit_event` (`rate_limit_info.status`, `resetsAt`), and `result` (`subtype`, `is_error`, `result`, `errors`). A failure in the run, such as a missing login, is the result on the standard output. `SIGTERM` ends the run with exit code 143.
- `--bare` reads no login of a subscription (only `ANTHROPIC_API_KEY`), so the adapter does not use it.
- Isolation flags in `claude --help` 2.1.334: `--restricted` (ignores the user, project, and local settings files; managed settings and `--settings` still apply; removes the built-in tools that run code), `--disable-slash-commands` (skills and commands), `--setting-sources <sources>` (a list of `user`, `project`, `local`; `--help` does not say that an empty list is valid), and `--safe-mode` (disables `CLAUDE.md`, plugins, hooks, MCP servers, and more). The adapter uses `--restricted` and `--disable-slash-commands`. No flag of `--help` removes the `CLAUDE.md` and rules files of the home folder, auto memory, or managed settings without losing the login (`--bare`) or possibly `--mcp-config` (`--safe-mode`).

Verified by step 7 (2026-12-03, claude 2.1.334, one real run; the stream is `agent/tests/claude-stream/real-success.ndjson`):

- `init` is the first line. `wishem` is `connected` with the source `dynamic` (the guard accepts `connected` and `pending`, ruling A1).
- `tools` holds only `mcp__wishem__*` (22 tools). The run has no claude.ai connector, and `slash_commands` and `skills` are empty.
- The `Authorization: Bearer` header of `mcp.json` reaches the tool server, the client sends no `Origin` header, and the MCP revision is 2026-07-28.
- `resetsAt` is in seconds. A `rate_limit_event` with the status `allowed_warning` and `overageStatus` `rejected` gives no usage-limit problem.
- `--restricted` keeps `--mcp-config` and `--allowedTools`.
- `system/thinking_tokens` lines and `thinking` blocks exist, and the parser skips them.

Known limit: `init` lists 5 built-in plugins (`cc-plugin-agents-md`, `cc-plugin-telemetry`, `cc-plugin-privacy`, `cc-plugin-plugin-authoring`, `cc-plugin-verbs`) and 6 agents (`claude`, `Explore`, `general-purpose`, `Plan`, `statusline-setup`, `web-fetch`; the `tools` list has no `Agent` tool). `--restricted` stays.

Not verified:

- The real lines for a missing login and for a usage limit (which of `error`, `rate_limit_event`, and the `result` text come).
- Which `CLAUDE.md` rules, memory, and plugins of the home folder load (the stream does not show it), and `--safe-mode` in place of `--restricted`.
- That `init` is the first line of the stream also for a missing login.

## Alternatives

- **The scripted adapter or the fake command as an environment variable of the start script.** Rejected: the tests of the guide start the workbench in the process of the test (`startGuide`), so the option `agent` is enough, and the installed workbench never loads the MCP client. The option `claudeCommand` and the script `workbench-app/tests/start-fake.ts` prove the Claude adapter and let a reviewer do the test guide by hand, and no variable of the installed workbench replaces the command.
- **The token in the environment of the child with `${WISHEM_TOOL_TOKEN}` in the header.** Rejected: the documents do not name the expansion for `--mcp-config`. The file has mode 0600 in a folder of mode 0700, the adapter removes it at the end, and the session is void when it closes.
- **The wish text as the argument of `-p`.** Rejected: other users can read the arguments in `/proc`, and a text can start with `-`. The argument is a fixed sentence, and the wish is on the standard input.
- **An undo that tells after the rewind which hand edits it removed.** Rejected: #876 (comment of 2026-12-01) asks for no removal with no sign. A refusal with a list gives the sign before the removal. `includeLater` is the list of the `seq` numbers of that refusal, so a hand edit after the refusal gets a new refusal. #877 needs `includeLater` for its confirmation.
- **A later adapter for an API that is compatible with the OpenAI API.** It is an MCP client that gives the tools as function calls, with the interface `AgentAdapter` (D7). Not in this change.
- **The target of the undo before `agent/wish`.** Rejected: it also removes the hand edits between the wish and its first change. `F - 1` removes the fewest inputs.
- **Undo of any wish.** Rejected: a rewind is not selective, so an undo of an older wish also removes the later wishes. The undo takes the last wish with changes, and a second undo takes the one before it.
- **`--bare`.** Rejected (see above). `--restricted` ignores the settings files, so the hooks and allow rules of the user do not load; the `CLAUDE.md` and rules files of the home folder may still load (known limit, `design.md` "Security").
- **The reaper of `construct-manager`.** It watches and kills one PID. The Claude command can start children, so the reaper of the adapter watches and kills the group. `agent` does not depend on `construct-manager`.
- **Session resume of the Claude command.** Rejected by #870: the workbench keeps the conversation (#877), and the turns go on the standard input.

## Issues of the same files

- #1196: a rewind past a hand edit keeps a file of a wish. One undo rewinds to `F - 1`, where each path of the wish was state, so it is not affected. A rewind from the page is the same as before. Not fixed here.
- #1065: the model folder storage writes over a hand edit and keeps no copy. The undo asks first when a later `store/` or `product/` input exists, and its text says that the model changes get no copy. The storage fault stays.
- #1137: a folder path with `/` at the end. Not touched: the tools give resolved paths.
- #917: live values after a change of a definition. The system prompt tells the agent to warn the designer first. In a run of `claude -p` the agent cannot wait for an answer, so the warning is in the reply. Not touched.

## Decisions that a user sees

- An undo with later changes of a person is refused first, and names them with their targets (D5).
- A wish has a limit of 15 minutes.
- A rewind from the page stops the running wish.
- Only the last wish with changes is undone; each next undo takes the wish before it.
- The texts of the problems (D9).

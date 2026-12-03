# Design record

Text that no implementer needs: the check of the flags, the alternatives, and the reasons for the issues of the same files.

## The check of the flags of `claude -p` (2026-12-03)

The planner ran only `claude --version` (2.1.334), `claude --help`, `claude auth --help`, and `claude auth status --help`. The owner did not approve a call that sends a prompt to Anthropic, so no `claude -p` ran.

Verified with `--help` and the documents of Claude Code (`cli-reference`, `headless`, `mcp`, `permissions`, `agent-sdk/typescript`, `errors`):

- `-p`, `--output-format stream-json`, `--verbose` (the documents use it with `stream-json`), `--no-session-persistence` (print mode only), `--mcp-config` (a file or a JSON string), `--strict-mcp-config`, `--tools ""` (no built-in tool; it does not affect MCP tools), `--allowedTools` with `mcp__wishem__*`, `--permission-mode dontAsk` (`--help` lists it).
- `--system-prompt-file`: in the CLI reference ("replaces the default prompt"). `claude --help` of 2.1.334 does not list it, but the text of `--bare` names `--system-prompt[-file]`.
- The MCP configuration: `{"type":"http","url":…,"headers":{…}}`, and `${VAR}` in `headers` expands from the environment (a credential variable of Claude Code itself does not; `WISHEM_TOOL_TOKEN` is not one).
- The MCP client of Claude Code supports the revision 2026-07-28, which the tool server serves.
- The stream: `system`/`init` (`tools`, `mcp_servers` with `status`), `assistant` (`message.content`, optional `error`), `user`, `rate_limit_event` (`rate_limit_info.status`, `resetsAt`), and `result` (`subtype`, `is_error`, `result`, `errors`). A failure in the run, such as a missing login, is the result on the standard output. `SIGTERM` ends the run with exit code 143.
- `--bare` reads no login of a subscription (only `ANTHROPIC_API_KEY`), so the adapter does not use it.

Not verified (the fixtures use the documented shapes; step 7 of the test guide checks them with the approval of the owner):

- The real lines for a missing login and for a usage limit (which of `error`, `rate_limit_event`, and the `result` text come).
- That the client sends no `Origin` header (the documents do not say it; the tool server refuses one with `403`, so a failed run shows it).
- That the header with `${WISHEM_TOOL_TOKEN}` reaches the tool server in a `-p` run.
- That `--strict-mcp-config` also removes the connectors of claude.ai, and that `--tools ""` leaves only `EndConversation`. The `init` check of D9 stops a run with more tools, so a wrong guess fails closed.
- The unit of `resetsAt` (the plan takes seconds; a number of 10^12 or more is milliseconds).
- That the status of a new HTTP server in `init` is `connected` or `pending` (the plan stops only for `failed`).

## Alternatives

- **The scripted adapter as an environment variable of the start script.** Rejected: the tests of the guide start the workbench in the process of the test (`startGuide`), so the option `agent` is enough, and the installed workbench never loads the MCP client. The fake command (`WISHEM_TEST_CLAUDE_COMMAND`) also proves the Claude adapter and lets a reviewer do the test guide by hand.
- **The token in a file of `--mcp-config`.** Rejected: a file can stay after a crash. The environment of a process is readable only by the same user.
- **The wish text as the argument of `-p`.** Rejected: other users can read the arguments in `/proc`, and a text can start with `-`. The argument is a fixed sentence, and the wish is on the standard input.
- **An undo that tells after the rewind which hand edits it removed.** Rejected: #876 (comment of 2026-12-01) asks for no removal with no sign. A refusal with a list gives the sign before the removal, and `includeLater` keeps it one more input for #877.
- **The target of the undo before `agent/wish`.** Rejected: it also removes the hand edits between the wish and its first change. `F - 1` removes the fewest inputs.
- **Undo of any wish.** Rejected: a rewind is not selective, so an undo of an older wish also removes the later wishes. The undo takes the last wish with changes, and a second undo takes the one before it.
- **`--bare`.** Rejected (see above). Thus the settings and the hooks of the user of the computer still load. The working folder is empty, so no setting of a project loads.
- **The reaper of `construct-manager`.** It kills one PID. The Claude command can start children, so the adapter kills the group. `agent` does not depend on `construct-manager`.
- **Session resume of the Claude command.** Rejected by #870: the workbench keeps the conversation (#877), and the turns go on the standard input.

## Issues of the same files

- #1196: a rewind past a hand edit keeps a file of a wish. One undo rewinds to `F - 1`, where each path of the wish was state, so it is not affected. A rewind from the page is the same as before. Not fixed here.
- #1065: the model folder storage writes over a hand edit. The undo asks first when a later `store/` or `product/` input exists. The storage fault stays.
- #1137: a folder path with `/` at the end. Not touched: the tools give resolved paths.
- #917: live values after a change of a definition. The system prompt tells the agent to warn the designer first. In a run of `claude -p` the agent cannot wait for an answer, so the warning is in the reply. Not touched.

## Decisions that a user sees

- An undo with later changes of a person is refused first, and names them (D5).
- A wish has a limit of 15 minutes.
- A rewind from the page stops the running wish.
- Only the last wish with changes is undone; each next undo takes the wish before it.
- The texts of the problems (D9).

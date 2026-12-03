---
issue: https://github.com/twin-digital/opus/issues/876
milestone: https://github.com/twin-digital/opus/milestone/25
---

# Proposal

## Why

The workbench has a tool server, the guide, the system prompt, and the tools that write code (#874, #1013, #1014, #1015, #901). Nothing starts an agent yet, so a wish cannot change the product. This change adds the part of the workbench that takes a wish, runs the agent with the tools of Wishem, stops a wish, and undoes a wish (#870, Result 1, 2, and 6).

## What Changes

- **The wish list.** A new model subsystem `agent` of the workbench construct. It applies the inputs `agent/wish`, `agent/stop`, `agent/undo`, and `agent/report`. Its part holds the wishes of the run: the text, the place, the status, the names of the tools that the agent called, the number of changes, the reply, and the problem. One wish runs at a time.
- **The agent subsystem.** A new input subsystem `agent-runner`. For each `agent/wish`, it opens a wish session of the tool server, runs the adapter, and reports the result. Each change of a tool is an input with the wish ID as its source (#874). A stop closes the session and stops the adapter. The changes that the wish made before the stop stay.
- **Undo of a wish.** `agent/undo` removes each change of the last wish that has changes, with one `hub/rewind` to the position before the first input of the wish. When later hand edits or later model changes would also go, the undo is refused, and its problem names them with their targets. The same undo with `includeLater` (the `seq` numbers of that list) removes them, and a copy of each code file stays in `.wishem/replaced/`. A model change gets no copy.
- **The adapter interface.** A small interface (`AgentAdapter`): a wish request with the address and the token of the tool server, events of the tool calls, and a result. A later adapter for an API that is compatible with the OpenAI API can use the same interface.
- **The scripted adapter.** An adapter for tests that calls a fixed list of tools through the tool server and gives a fixed reply. The automatic tests use it, and a fake Claude command, and never call the Claude command.
- **The Claude adapter.** It starts `claude -p` with the stream output, the system prompt file, the tool server as the only MCP server, no built-in tool, and only the tools of the tool server permitted. The token is in a private file that the adapter removes at the end, never in the arguments, the environment, or a log. The adapter reads no settings file of the user (`--restricted`) and stops a run that has a tool or a server besides `wishem`. It reads the stream, reports each tool call, and gives the reply. It stops the process group at a stop.
- **Clear problems.** The Claude command is not installed, is not logged in, or reached a usage limit: each one has an exact text in the part of the wish (#870, question 3).
- **The workbench.** The start script adds the wish list and starts the agent subsystem with the Claude adapter. The architecture document shows the Claude command and the agent process.

## Capabilities

### New Capabilities

- `wishem/agent/wish-list`: The model subsystem `agent`: its inputs, its part, one wish at a time, the refusals, and the reports.
- `wishem/agent/agent-subsystem`: The input subsystem that runs each wish through an adapter: the wish session, the stop, the time limit, the undo, the state after a rewind, and the scripted adapter.
- `wishem/agent/claude-adapter`: The adapter that runs `claude -p`: its arguments, the token, the stream, the problems, and the stop of its processes.

### Modified Capabilities

- `wishem/workbench/start`: The start script runs the wish list and the agent subsystem.
- `wishem/architecture/diagrams`: The diagrams show the Claude command, the agent process, and the agent subsystem.

## Impact

- Packages: `agent` (the wish list, the agent subsystem, the adapters), `workbench-app` (the start script), and the dependent `workbench-archive`. No new package and no new dependency between packages.
- A new external system (the Claude command) and a new process (the agent process, with its reaper). The context, container, and component diagrams change.
- Not in this change: the wish box and the conversation that the workbench keeps (#877), the component type panel (#878), a wish while the product construct is paused (#870, question 2), and an adapter for an API that is compatible with the OpenAI API.
- Documents: the READMEs of `agent` and `workbench-app`, `docs/architecture/`, `docs/glossary.md`, `docs/designer-guide.md`, and `nodejs/wishem/CLAUDE.md`.

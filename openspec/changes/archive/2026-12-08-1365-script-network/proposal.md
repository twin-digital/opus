---
issue: https://github.com/twin-digital/opus/issues/1365
milestone: https://github.com/twin-digital/opus/milestone/28
---

# Proposal

## Why

After #952, the check of a script declares the global `fetch` for each script. A pure handler, top-level code, or a helper can call `fetch` and pass the check. The result then depends on the host: the workbench on Node.js 26 refuses the call, a product construct sends it with no record, and a replay sends it again. A task is the only handler whose network result is a recorded input, so only a task must reach the network.

## What Changes

- The context of a task gets `fetch`. It has the form of the global `fetch` for the members that the check knows. It joins the signal of the task with the signal of the call, so a stop, the time limit, and a rewind abort each request of the task. A call after the end of the task sends no request and rejects.
- The check of a script declares no global `fetch`. A use of the global `fetch` (also `globalThis.fetch`) gives a problem with a text that names the `fetch` of the context of a task. The other web globals of #952 stay.
- **BREAKING** for a script that the agent writes: a task that calls the global `fetch` fails the check. It must use the `fetch` of its context. A script on the disk still runs, because the hosts keep the global at run time.
- The topic `tasks`, the topic `script-api`, and the example of a task give the `fetch` of the context. The text of what each host does with a global `fetch` outside a task stays, as the reason for the rule.
- The fixtures of the task tests use the `fetch` of the context.
- The hosts do not refuse the global `fetch` in this change. A refusal at run time needs #911 (a script process with no `--allow-net` for each product construct) and #1356 with #1016 (the network of a task process). The design records this.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/update/tasks`: the context of a task holds `fetch`, the join of the signals, and the refusal of a call after the end of the task.
- `wishem/scripts/script-contract`: the types of the `fetch` of a task (`TaskFetch`, `TaskRequestInit`, `TaskResponse`).
- `wishem/agent/code-check`: the check of a script declares no global `fetch`, and gives a problem for a use of it.
- `wishem/agent/guide`: the topic `tasks` gives the `fetch` of the context, and its example uses it.

## Impact

- Packages: `scripts`, `update`, `construct-manager`, `agent`, and the fixtures of `product-build` and `workbench-app`. See "Package Impact" in `design.md`.
- The change needs #952 and #1272 on `main` before the apply. #952 adds the globals and the topic `tasks`. #1272 adds `secrets` to the context and changes `run-task.ts` and `task-process-child.ts`.
- No new package, process, or relationship. The architecture document does not change.

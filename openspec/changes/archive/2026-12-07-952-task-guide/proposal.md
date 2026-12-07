---
issue: https://github.com/twin-digital/opus/issues/952
milestone: https://github.com/twin-digital/opus/milestone/28
---

# Proposal

## Why

The task runner of #949 and the declared secrets of #950 are on `main`, but the agent cannot write a task. The code check refuses each task script: the value import `task` of `@thrashplay/wishem-scripts` is a problem, and `fetch` is an unknown name (a probe with the real checker on `main` at 1dc95f4d, see design-record.md). The agent also cannot declare a secret, because the argument `sidecar` of `checkScript` and `writeScript` has only `componentType` and `props`. No guide topic tells the agent what a task is.

## What Changes

- The code check of a script accepts the named value import `task` of `@thrashplay/wishem-scripts`. Each other value import of that package stays a problem, with a new text.
- The code check of a script declares the web globals of a task process: `fetch`, `Response`, `Headers`, `AbortController`, `AbortSignal`, `URL`, `URLSearchParams`, `TextEncoder`, `TextDecoder`, `atob`, and `btoa`. A test checks each declared name and member in a real task process on Node.js 24 and 26.
- `checkScript` and `writeScript` take `sidecar.secrets`. With the key, the sidecar declares exactly those names, and `[]` removes the key `secrets`. With no key, the names of the sidecar of the state stay.
- The new guide topic `tasks` gives what `main` does: `task()` and `timeLimit`, the context, the returned writes as one recorded input, the status in the part `tasks`, the error, the stop, and the time limit, one task for each component, a task on `start`, the warning of `time/advance`, the replay, the network behavior of code that is not a task for each host, `atob` for base64, and the declared secrets with `Needs a key`. The topic does not say how a task reads a secret: that text comes with #1272 and #1358.
- The topics `script-api` and `sidecars` and the system prompt change: a task is the exception to "a handler is synchronous", the agent declares secrets with `writeScript`, and the agent tells the designer to add the key in the panel of the component type and never asks for a value or writes one.

## Split

The lead split #952 at the outline (ruling of 2026-12-07). This change holds Tasks 1 to 3 of the outline. #1358 holds the parts that need #1272, #951, and #1264 (`context.secrets`, the guard, the status in a view, out of date, `changed` from a task result, `agent/guide/pixellab.md`) and the test guide in which the agent makes a task component from the wish box. No item of #952 is dropped.

Two issues stay outside this change. Bug #1364: the check accepts APIs that Node.js 24 does not have (`Uint8Array.fromBase64`, `toBase64`, `Temporal`). #1365: the follow-up that decides a check problem or a host rule for a call of `fetch` by code that is not a task.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/agent/code-check`: the value import `task`, the web globals of a task, and `sidecar.secrets` of `checkScript`.
- `wishem/agent/code-write`: `sidecar.secrets` of `writeScript`.
- `wishem/agent/guide`: the topic `tasks`, the list of topics, what a script imports, and the rules of a task and a secret in the system prompt.
- `wishem/scripts/script-contract`: a write of a sidecar keeps its secrets unless the argument gives them.

## Impact

- `@thrashplay/wishem-agent`: `src/check/rules.ts`, `src/check/host.ts`, `src/tools/schemas.ts`, `code-state.ts`, `check-code.ts`, `write-code.ts`, `src/mcp.ts`, `guide/tasks.md` (new), `guide/script-api.md`, `guide/sidecars.md`, `prompt/system.md`, `README.md`, tests, and a new development dependency on `@thrashplay/wishem-construct-manager` (the test of the globals).
- `@thrashplay/wishem-workbench-app`: one real-process test of the test guide and its calls fixtures.
- `nodejs/wishem/docs/architecture/`: the package view (render script) for the new development dependency.
- No process, container, port, or store changes.

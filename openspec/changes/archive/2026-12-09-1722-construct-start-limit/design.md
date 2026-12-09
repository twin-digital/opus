# Design

## Context

See `proposal.md`. The check of the product scripts has the same two limits.

## Decisions

- The child sends `starting` at the receipt of `start`. Its modules are loaded then, and no code of the designer ran.
- The launcher accepts `starting` one time, because a script can send a message that looks like it.
- `startMs` keeps its meaning and its default. The new option `processStartMs` limits the start of the process.
- A larger single limit is rejected. It also gives a script that does not end a longer time.

## Interfaces

Owner: `@thrashplay/wishem-construct-manager`.

```ts
interface ChildProcessLauncherOptions {
  processStartMs?: number // default 20000
  startMs?: number // default 10000, from the message `starting`
}
```

## Risks / Trade-offs

- A start can take 30 seconds before it fails. `call-tools.ts` waits 40 seconds, so it prints the message of the failed start.

## Package Impact

| Package                                                                                                                                                                                      | Visibility | Bump  | Why                     |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ----- | ----------------------- |
| `@thrashplay/wishem-construct-manager`                                                                                                                                                       | private    | patch | The limits of the start |
| `@thrashplay/wishem-agent`, `-bench`, `-command`, `-docs-check`, `-pixi-page`, `-product-build`, `-renderer-godot`, `-three-renderers`, `-workbench`, `-workbench-app`, `@thrashplay/wishem` | private    | patch | Dependents              |

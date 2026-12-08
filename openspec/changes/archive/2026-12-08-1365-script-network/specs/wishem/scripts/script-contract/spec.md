## ADDED Requirements

### Requirement: The types of the fetch of a task

The types of a task SHALL give the `fetch` of its context as `TaskFetch`: the input is a string or a `URL`, the options are `TaskRequestInit` (`method`, `headers`, `body`, `signal`), and the result is a promise of `TaskResponse`. `TaskResponse` SHALL be the global `Response` when the project declares it, and else an object with `ok`, `status`, `statusText`, `url`, `arrayBuffer()`, `json()`, and `text()`. The context of a pure handler SHALL have no `fetch`.

#### Scenario: A task fetches with the types

- **WHEN** a script has `generate: task(async (props, { fetch, bytes }) => ({ image: await bytes.put(new Uint8Array(await (await fetch(props.url)).arrayBuffer()), 'image/png') }))` with `satisfies Handlers<'generate'>`
- **THEN** the type check passes

#### Scenario: The global fetch of Node.js is a TaskFetch

- **WHEN** a file with the types of Node.js 24 assigns `globalThis.fetch` to a `TaskFetch`, where `TaskRequestInit.headers` is a `Readonly<Record<string, string>>` or a `[string, string][]`
- **THEN** the type check passes

#### Scenario: A helper gets the fetch of a task

- **WHEN** a helper file of the folder has `export const download = async (fetch: TaskFetch, url: string) => (await fetch(url)).arrayBuffer()` with `import type { TaskFetch } from '@thrashplay/wishem-scripts'`, and a task calls `download(fetch, url)` with the `fetch` of its context
- **THEN** the type check passes

#### Scenario: A pure handler has no fetch

- **WHEN** a pure handler calls `context.fetch(url)`
- **THEN** the type check gives a problem for `fetch`

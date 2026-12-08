## MODIFIED Requirements

### Requirement: The check of a script knows the web globals of a task

The check of a script SHALL declare the globals `Response`, `Headers`, `AbortController`, `AbortSignal`, `URL`, `URLSearchParams`, `TextEncoder`, `TextDecoder`, `atob`, and `btoa`, with `console`, for each script of each target. It SHALL declare no other global of Node.js or of a web browser, so `fetch`, `process`, `Buffer`, `require`, `setTimeout`, and `document` stay unknown names.

#### Scenario: A task that fetches

- **WHEN** a client calls `checkScript` with a task that calls the `fetch` of its context, reads `response.ok` and `response.arrayBuffer()`, and puts the bytes with `bytes.put`
- **THEN** the result holds `passes: true`

#### Scenario: A handler that is not a task calls fetch

- **WHEN** the code of a script has a synchronous handler that calls `fetch`
- **THEN** the result holds the problem of the requirement "The check refuses a global fetch" for the call

#### Scenario: Base64 with atob

- **WHEN** the code of a task decodes a base64 text with `atob`
- **THEN** the result holds no problem

#### Scenario: Buffer

- **WHEN** the code of a script uses `Buffer.from(text, 'base64')`
- **THEN** the result holds a problem with the code `TS2591` or `TS2304` for `Buffer`

## ADDED Requirements

### Requirement: The check refuses a global fetch

For each use of the global `fetch` in a script or in a TypeScript helper file of its folder, also as `globalThis.fetch`, the check SHALL give one problem at the name with the text `fetch is not a global of a script. A task uses the network with the fetch of its context: task(async (props, { fetch }) => ...).` and the code of the TypeScript error.

#### Scenario: Top-level code

- **WHEN** the code of a script has `const data = await fetch('http://127.0.0.1:9/a')` at the top level
- **THEN** the result holds `passes: false` and one problem at `fetch` with the text of this requirement and the code `TS2304`

#### Scenario: globalThis.fetch in a task

- **WHEN** a task calls `globalThis.fetch(url)`
- **THEN** the result holds one problem at `fetch` with the text of this requirement and the code `TS7017`

#### Scenario: A similar name in scope

- **WHEN** the code of a script has `const fetcher = 1` at the top level and calls `fetch(url)`
- **THEN** the result holds one problem at `fetch` with the text of this requirement and the code `TS2552`

#### Scenario: A helper that gets the fetch of a task

- **WHEN** a helper file has `export const download = async (fetch: TaskFetch, url: string) => (await fetch(url)).arrayBuffer()`, and a task calls `download(fetch, url)` with the `fetch` of its context
- **THEN** the result holds `passes: true`

#### Scenario: A local name fetch

- **WHEN** a pure handler declares `const fetch = (n: number) => n + 1` and calls `fetch(1)`
- **THEN** the result holds no problem for `fetch`

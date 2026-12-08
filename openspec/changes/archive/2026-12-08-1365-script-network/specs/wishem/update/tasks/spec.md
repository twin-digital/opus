## ADDED Requirements

### Requirement: The context of a task gives fetch

The context of a task SHALL hold `fetch`, which sends an HTTP request as the global `fetch` of the process does. The context of a pure handler SHALL hold no `fetch`.

#### Scenario: A task fetches

- **WHEN** a task calls `await fetch(url, { method: 'POST', body })` of its context, and the service answers 200 with a body
- **THEN** the task gets a response with `ok` `true` and the body, and the service log holds one request

### Requirement: The fetch of a task aborts with the task

The `fetch` of the context SHALL send each request with a signal that aborts when the signal of the task aborts (a stop, the time limit, a rewind that ends the run) or when the `signal` of the call aborts.

#### Scenario: A stop during a request

- **WHEN** a task waits for a response of `fetch` with no `signal` of its own, and an input subsystem sends `tasks/stop` for its component
- **THEN** the service sees that the client closed the request, and the entry is `failed` with `The task was stopped.`

#### Scenario: The signal of the call

- **WHEN** a task calls `fetch(url, { signal })` with a signal of its own, and that signal aborts while the response waits
- **THEN** the call rejects, the service sees that the client closed the request, and the signal of the task stays not aborted

### Requirement: The fetch of a task that ended sends no request

After `runTask` has the outcome of the handler of a task, a call of the `fetch` of its context SHALL send no request and SHALL reject with an `Error` with the text `The task ended, so it cannot use the network.`

#### Scenario: A call after the end

- **WHEN** a task keeps its context, returns, and later calls `fetch(url)` of that context
- **THEN** the call rejects with `The task ended, so it cannot use the network.`, and the service gets no request

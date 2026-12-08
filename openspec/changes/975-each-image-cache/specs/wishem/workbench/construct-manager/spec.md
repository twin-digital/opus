## ADDED Requirements

### Requirement: A task process keeps one cache of eachImage for its life

A task process SHALL make one cache with `createImageCache()` at its start and SHALL give it to each run, with the digest of the script of the mark in the loaded set (`digests[<name>]`). For a set with no digest for that name, the run SHALL get no cache. The cache SHALL live in the memory of the process only, so a new task process starts with an empty cache. The `done` message SHALL carry `images` of the outcome. The parent SHALL keep `images` in a success outcome when it holds two integers `run` and `cached` of 0 or more, and SHALL drop it otherwise. Each relay of a task outcome to a product construct SHALL pass `images` unchanged.

#### Scenario: Two runs in one process

- **WHEN** one task process runs a task of `Snap` that calls `eachImage` on `[H1, H2]`, and then a task of `Snap` with the same option fields on `[H1, H2, H3]`
- **THEN** the second run sends `bytes-get` only for `H3`, and its outcome holds `images` `{ run: 1, cached: 2 }`

#### Scenario: A new process

- **WHEN** the task process ended after the first run, and the parent starts a new one for the second run
- **THEN** the second run sends `bytes-get` for `H1`, `H2`, and `H3`, and its outcome holds `images` `{ run: 3, cached: 0 }`

#### Scenario: A set with no digests

- **WHEN** the set of a build (no digests) runs the same two tasks in one process
- **THEN** each run calls the function of `eachImage` for each item

#### Scenario: A task of a product construct

- **WHEN** the task of a product construct calls `eachImage` and ends with `images` `{ run: 2, cached: 0 }`
- **THEN** the product construct gets the outcome with the same `images`, and its runner prints the line with the counts

#### Scenario: A malformed count

- **WHEN** a task process sends `done` with `images` `{ run: -1, cached: 'x' }` and a valid result
- **THEN** the parent gives the result with no `images`

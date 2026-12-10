# Design

## Context

See proposal.md "Why". `runPlayTests` is in `nodejs/wishem/agent/src/tools/kept-play-tests.ts`. It sorts the wanted names, and for each name it parses the file and calls `startRun` (`src/tools/play-test.ts`). One run waits at most 5 s for the script files, launches a construct, and runs for at most 60 s (`limitMs` of `runPlayTest`). The Claude adapter sets `MCP_TOOL_TIMEOUT=900000`. `PlayTestOptions` (`src/tools/types.ts`) holds the runner options, with the limits for tests.

## Goals / Non-Goals

**Goals:**

- One call of `runPlayTests` ends well before 900 s, for each number of kept play-tests.
- The agent can run each kept play-test with more calls, and loses no result.

**Non-Goals:**

- No change of the limits of one run, and no stop of a run that started.
- No change of `playTest`, `keepPlayTest`, or the command `wishem test`.

## Decisions

### D1: A total time limit, not a count limit

The call has a total limit of 240 s (`RUN_PLAY_TESTS_LIMIT_MS = 240_000`), the same as `addPackage`. A count limit does not bound the time. The worst case is 240 s plus one run: 5 s file wait, the launch, 60 s run, and a close of up to 60 s (Bug #1859). That is about 370 s plus the launch, below 900 s. The clock is `performance.now()`, taken at the start of the call, before `productOf`.

### D2: The check comes before each play-test except the first

The tool always handles the first wanted name. Before each next name, it compares `performance.now() - start` with the limit. When the time is equal to or more than the limit, it stops the loop. Each name that it did not handle goes to `notRun`, also a name that is not kept and a file that is not correct. Each wanted name is in exactly one of `results` and `notRun`. Each call handles at least one name, so a loop of calls with `names = notRun` ends.

### D3: The result field `notRun`

The value of the result is `{ results, notRun }`. `notRun` is always present, and `[]` when each name was handled. The agent calls again with `names` set to `notRun`. The tool description in `src/mcp.ts`, the line of `runPlayTests` in `prompt/system.md`, and the README of `agent` say this.

### D4: The option `runAllLimitMs` for tests

`PlayTestOptions` gets `runAllLimitMs?: number`, for tests only, default `RUN_PLAY_TESTS_LIMIT_MS`. A test sets `0` to stop after each first play-test. `ToolServerOptions.callLimitMs` is the limit of `addPackage`, so the name is different.

## Interfaces

`src/tools/types.ts`:

```ts
export interface PlayTestOptions {
  // ...the current fields
  /**
   * For tests only: the total limit of one call of `runPlayTests`, in ms from its start. Default 240000.
   */
  runAllLimitMs?: number
}
```

`src/tools/kept-play-tests.ts`:

```ts
export const RUN_PLAY_TESTS_LIMIT_MS = 240_000

interface RunPlayTestsValue {
  results: PlayTestItem[] // { name: string; pass: boolean; failures: string[] }
  notRun: string[]
}
```

## Examples

The limit is reached after the first of three play-tests: `{ "results": [{ "name": "a-passes", "pass": true, "failures": [] }], "notRun": ["b-passes", "c-passes"] }`. The next call is `runPlayTests { "names": ["b-passes", "c-passes"] }`.

## Failure Modes

| Failure                | Behavior                                   | Recovery                                                |
| ---------------------- | ------------------------------------------ | ------------------------------------------------------- |
| The limit is reached   | No new run starts. The result has `notRun` | Call again with `names = notRun`. The tool is read-only |
| One run is slow        | The call passes 240 s by one run and close | None: the bound (D1) is below 900 s                     |
| Busy or session closed | The call ends with that error, as now      | As now                                                  |

## Risks / Trade-offs

- [The launch has no limit, and the close can wait 60 s (open Bug #1859)] → This change does nothing about the launch or the close.
- [The agent does not call again for `notRun`] → The tool description and the system prompt tell it to.

## Package Impact

| Package                    | Published or private | Bump  | Why                                                  |
| -------------------------- | -------------------- | ----- | ---------------------------------------------------- |
| `@thrashplay/wishem-agent` | private              | patch | `runPlayTests` time limit, `notRun`, `runAllLimitMs` |

## Tests and fixtures

`src/tools/run-play-tests.test.ts` uses `open(files)` with `inProcessLauncher`. Give `open` an optional `runAllLimitMs`, and read `notRun` from `structuredContent`. Each current test also checks `notRun` `[]`.

The time limit test opens one server with `runAllLimitMs: 0` and three kept play-tests that pass. It calls `runPlayTests`, then calls again with `names = notRun` until `notRun` is `[]`. It expects three calls: `results` `[a-passes]`, `[b-passes]`, `[c-passes]`, and `notRun` `[b-passes, c-passes]`, `[c-passes]`, `[]`.

Each wait has a limit less than the test timeout. `open` wraps each call in `within(..., CALL_MS)` with `CALL_MS = 15_000`, also for the current tests. Their timeouts stay `TEST_MS` (60 s). The time limit test has the timeout `60_000`, more than `WAIT_MS * 2 + 3 * CALL_MS` (53 s).

`src/tools/run-play-tests.process.test.ts` stays unchanged: it reads `.results` only.

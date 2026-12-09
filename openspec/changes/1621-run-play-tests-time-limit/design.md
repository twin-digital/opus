# Design

## Context

See proposal.md "Why". `runPlayTests` is in `nodejs/wishem/agent/src/tools/kept-play-tests.ts`. It sorts the wanted names, and for each name it parses the file and calls `startRun` (`src/tools/play-test.ts`). One run waits at most 5 seconds for the script files (`DEFAULT_FILES_LIMIT_MS`), then launches a construct, then runs for at most 60 seconds (`limitMs` of `runPlayTest`, default 60000). The Claude adapter gives the Claude command `MCP_TOOL_TIMEOUT=900000`. `PlayTestOptions` (`src/tools/types.ts`) holds the options of the runner, with the limits for tests.

## Goals / Non-Goals

**Goals:**

- One call of `runPlayTests` ends well before 900 seconds, for each number of kept play-tests.
- The agent can run each kept play-test with more calls, and loses no result.

**Non-Goals:**

- No change of the limits of one run (`limitMs`, `filesLimitMs`, `stepWaitMs`).
- No stop of a run that started. The limit stops only the start of the next run.
- No change of `playTest`, `keepPlayTest`, or the command `wishem test`.

## Decisions

### D1: A total time limit, not a count limit

The call has a total time limit of 240 seconds (`RUN_PLAY_TESTS_LIMIT_MS = 240_000`). A count limit does not bound the time: a run takes from about one second to more than 60 seconds. With the time limit, the worst case is 240 seconds plus one run (5 s file wait, the launch, 60 s run, the close), about 310 seconds. That is much less than 900 seconds. The value 240 seconds is the same as the call limit of `addPackage` (`callLimitMs`), so the agent sees one call length.

The clock is `performance.now()`. The start is the start of the call, before `productOf`.

### D2: The check comes before each play-test except the first

The tool always handles the first wanted name. Before it handles each next name, it compares `performance.now() - start` with the limit. When the time is equal to or more than the limit, it stops the loop. Each name that it did not handle goes to `notRun`, also a name that is not kept and a file that is not correct. Thus the rule is simple: `results` holds the handled names, `notRun` holds the rest, and each wanted name is in exactly one of them. Each call handles at least one name, so a loop of calls with `names = notRun` always ends.

### D3: The result field `notRun`

The value of the result is `{ results, notRun }`. `notRun` is always present; it is `[]` when each name was handled. The agent calls `runPlayTests` again with `names` set to `notRun`. The tool description in `src/mcp.ts`, the line of `runPlayTests` in `prompt/system.md`, and the README of `agent` say this.

### D4: The option `runAllLimitMs` for tests

`PlayTestOptions` gets `runAllLimitMs?: number`, for tests only, default `RUN_PLAY_TESTS_LIMIT_MS`. A test sets `0` to get a deterministic stop after the first play-test. The name is not `callLimitMs`, because `ToolServerOptions.callLimitMs` is the limit of `addPackage`.

## Interfaces

Package `@thrashplay/wishem-agent`, `src/tools/types.ts`:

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

// The value of the result of runPlayTests
interface RunPlayTestsValue {
  results: PlayTestItem[] // { name: string; pass: boolean; failures: string[] }
  notRun: string[]
}
```

## Examples

Six kept play-tests. The limit is reached after the fourth one:

```json
{
  "results": [
    { "name": "count-adds-three", "pass": true, "failures": [] },
    { "name": "jump-needs-ground", "pass": true, "failures": [] },
    {
      "name": "score-on-coin",
      "pass": false,
      "failures": ["step 2: c_3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73.score: expected 10, got 0"]
    },
    { "name": "slow-boss-fight", "pass": true, "failures": [] }
  ],
  "notRun": ["timer-ends-round", "wall-stops-player"]
}
```

The next call is `runPlayTests { "names": ["timer-ends-round", "wall-stops-player"] }`. Its result has two items and `"notRun": []`.

## Failure Modes

| Failure                | Behavior                                                                   | Recovery                                                                                      |
| ---------------------- | -------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| The limit is reached   | No new run starts. The result has `notRun`.                                | The agent calls again with `names = notRun`. The tool is read-only, so a second call is safe. |
| One run is slow (60 s) | The run ends at its own limit. The call can pass 240 s by at most one run. | None needed: about 310 s is below 900 s.                                                      |
| Busy or session closed | The call ends with that error, as now.                                     | As now.                                                                                       |

## Risks / Trade-offs

- [A run that starts just before 240 s ends the call at about 310 s] → This is far below 900 s. A stop of the started run is not necessary.
- [The agent does not call again for `notRun`] → The tool description and the system prompt tell the agent to call again.

## Package Impact

| Package                    | Published or private | Bump  | Why                                                                                      |
| -------------------------- | -------------------- | ----- | ---------------------------------------------------------------------------------------- |
| `@thrashplay/wishem-agent` | private              | patch | `runPlayTests` gets the time limit and `notRun`; `PlayTestOptions` gets `runAllLimitMs`. |

## Tests and fixtures

`src/tools/run-play-tests.test.ts` uses `open(files)` with `inProcessLauncher` and the sample product. Give `open` an optional `runAllLimitMs`, and read `notRun` from `structuredContent`. Each current test also checks `notRun` `[]` where the call handles each name. The time limit test uses `runAllLimitMs: 0` and three kept play-tests that pass. The test timeouts stay as now (`TEST_MS` 60 s).

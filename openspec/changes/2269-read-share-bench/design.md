# Design

## Context

See proposal.md "Why". The facts on `origin/main` that shape the approach:

- `workbench-app/scripts/bench-wish.ts` (#2136) builds the fixture of `workbench-app/src/bench/wish-fixture.ts` (6 types), starts the workbench with `createScriptedAdapter`, sends one wish, and reads `.wishem/wish-times/<wish>.json`. The script runs the built packages (`node scripts/bench-wish.ts`, no `source` condition).
- `startWorkbench` uses `options.agent ?? createClaudeAdapter(...)`. With no `agent`, the workbench runs the real Claude command.
- The time record (`agent/src/runner/times.ts`): `TurnTime { id, atMs, outputTokens? }` and `CallTime { tool, startMs, ms, checkMs, ok }`. `attach.ts` makes one turn row for each message ID and updates `outputTokens` on a repeated ID.
- `claude-stream.ts` `onAssistant` reads `message.id`, `message.usage.output_tokens`, and the `tool_use` blocks of each `assistant` line.
- `mcp.ts` `register` calls `context.onCall({ tool, start, ms, checkMs, ok })` in a `finally` block. The result of `readScript` and `readView` is `{ ok: true, value: { name, code, sidecar, changedBy, warnings } }`.
- `@thrashplay/wishem-agent` exports `./*` as `./src/*.ts` (source) and `./dist/*.js`, and depends on `@thrashplay/wishem-scripts` (`generateScriptTypes`).
- A helper file is a plain `.ts` file in the scripts folder or the views folder that the code imports with its `.ts` path. The check of the importing file checks it.
- An input map is `views/<Name>.input.json` (`componentType`, `event`, `actions`). `inputMapProblems` of `@thrashplay/wishem-renderer-react/input-map` checks it.

## Goals / Non-Goals

**Goals:**

- One number for #2149: the share of the reads in the model time and in the input tokens of a real wish on a game of 20 scripts.
- A large fixture that #2149 can import in the tests of `@thrashplay/wishem-agent`.

**Non-Goals:**

- No code map, no part reads (that is #2149).
- No change to the `test` fixture, its replay, or its hand saves.
- No CI run of the real-model mode. CI has no Claude login.

## Decisions

### D1: The share of the reads

Definitions, applied to the turn rows and call rows of one time record:

- A **reading turn** is a turn whose `tools` hold `readScript` or `readView` at least one time.
- The **ready time** of turn k is the latest of: the `atMs` of turn k-1 (0 for the first turn), and `startMs + ms` of each call with `atMs(k-1) <= startMs < atMs(k)`.
- The **model time** of turn k is `atMs(k) - ready(k)`, and not less than 0.
- The **input tokens** of a turn are its `inputTokens`. A turn with no `inputTokens` counts as 0 for tokens, and the bench counts these turns.
- **Time share** = sum of the model time of the reading turns / sum of the model time of all turns. **Token share** = the same with input tokens. "All turns" is the whole wish: the time after the last turn (the reply) is not a turn and is not in the share.
- Turn k is an **after-read turn** when a `readScript` or `readView` call ends in `[atMs(k-1), atMs(k))`. **After-read time share** = model time of the after-read turns / all. **After-read token share** = sum over after-read turns of `max(0, inputTokens(k) - inputTokens(k-1))` / sum of `inputTokens` (`inputTokens(0)` is 0).
- The medians of the runs of the four shares are the numbers for #1432. Stop rule: when BOTH median time shares (decide and after-read) are under 20 %, the lead agent asks the owner in a Question issue before #2149 starts.

Reason: the issue names "the turns that read" (decide share). The read text enters the input of the next turns, and parallel reads make the reading turn short. The decide share alone is low by bias, so the after-read share measures the model work that the read text causes. The two shares bound the real share.

### D2: The stream and the record

- `claude-stream.ts` `onAssistant` adds `inputTokens` (sum of `input_tokens`, `cache_creation_input_tokens`, `cache_read_input_tokens`; a missing part is 0; none of the three gives no field) and `tools` (the names of the `tool_use` blocks of the line, no prefix; no field when the line has no call) to the `turn` step. The `turn` step stays first, before the `tool` steps of the line.
- `attach.ts`: on a repeated message ID, the row takes `outputTokens` and `inputTokens` of the event when the event has them, and appends `tools`. A new row copies them.
- `times.ts` copies the turn fields and adds `codeBytes` to a call row when the `CallRow` has it. `version` stays 1. Old readers ignore the new fields.

### D3: The code bytes of a call

`mcp.ts` `register`: after `tool.run`, when `result.ok` and `typeof result.value.code === 'string'`, the row gets `codeBytes: Buffer.byteLength(code, 'utf8')`. This counts each tool that gives code (`readScript`, `readView`, and any later read tool such as a part read of #2149). The record still holds no code and no argument (the entity diagram text "no code and no argument of a tool" stays true).

### D4: The large fixture

Module `agent/src/fixtures/large-game.ts`, subpath `@thrashplay/wishem-agent/fixtures/large-game`. It follows the form of `wish-fixture.ts`, with its own types:

- 20 component types, in this order: `Room`, `Guard`, `Hero`, `Door`, `Light`, `Score`, `Torch`, `Chest`, `Trap`, `Key`, `Lever`, `Bridge`, `Gate`, `Coin`, `Potion`, `Shield`, `Bat`, `Slime`, `Banner`, `Clock`. Each has 4 to 6 fields; the first field is a number. `Trap` has the first field `damage`.
- Each script: `import { clamp } from './math.ts'`, rule functions, `'time/advance'`, and `'<name>-reset'` that returns `{ <first>: 0 }`. 140 to 160 lines.
- Each view: `import { label } from './format.ts'`, one `Props` member for each field, and sections that give 140 to 160 lines.
- Helpers: `product/scripts/math.ts` (exports `clamp`) and `product/views/format.ts` (exports `label`).
- Input map: `product/views/Hero.input.json` with the `componentType` of `Hero`, the event `hero-reset`, and one `button` action (`["KeyR"]`). The `Hero` script has the handler `hero-reset`.
- IDs come from fixed numbers (as `makeId` of `wish-fixture.ts`), so two builds are equal.
- `writeLargeGame(folder)` writes the files and the generated type file of each script with `generateScriptTypes`.
- `largeGameCalls()` gives the scripted replay: `readScript` of each script, `readView` of each view (in the type order), then one `writeScript` of `Trap` with `largeGameAnswer()`: the `Trap` script with `{ damage: 5 }` in `trap-reset`.

Alternative: generalize `workbench-app/src/bench/wish-fixture.ts`. Rejected: the agent tests of #2149 cannot import from the workbench app (it depends on the agent).

### D5: The bench options

`bench-wish.ts` gets:

- `--fixture test|large` (default `test`). `large` builds with `writeLargeGame`, replays `largeGameCalls()`, and times 5 hand saves of `Trap` (`largeGameHandSave(k)`) in the same way as the `test` fixture times `Score`.
- `--adapter scripted|claude` (default `scripted`). `claude` passes no `agent` to `startWorkbench` (a test-only env `WISHEM_BENCH_CLAUDE_COMMAND`, a JSON array of strings, gives it as `claudeCommand`), sends `LARGE_GAME_WISH` (`When a trap is reset, set its damage to 5, not 0.`) or, with the fixture `test`, the same text, and waits at most `CLAUDE_WISH_MS` (1,800,000 ms). With `claude`, the bench times no hand save, prints no hand-save line, and keeps the `Trap` that the model wrote. A run fails when the end status is not `done` or `changes` is 0. A refused call does not fail a real-model run (the model can recover); the scripted run keeps the rule that a refused call fails it.
- `--small` with `--fixture large` is a wrong option.
- After the runs, the bench prints the share line (D1, the four medians) and the code-bytes line. The result file gets `fixture`, `adapter`, and for each run `share` (`readShare` output) and `codeBytes: { read, project }`. `project` is the sum of the UTF-8 bytes of the scripts (`*.ts` with no `.gen.`), views (`*.tsx`), and helper files of the fixture.

`workbench-app/src/bench/read-share.ts` holds the pure function `readShare` (D1) and the median, so a unit test covers them with no process.

### D6: Work by hand and docs

- With `--keep`, the bench prints the folder `<at>`. A person starts the workbench on it with `pnpm --filter @thrashplay/wishem-workbench-app start --model <at>/model --product <at>/product/model --product-scripts <at>/product/scripts --product-views <at>/product/views`, changes the large game by hand, or sends other wishes. The hand saves of D5 time the work by hand on the large game. The README section of `bench:wish` gives the new options, the share, and this use.
- `docs/measurements/read-share.md` (new) holds the run (date, commit, machine, `claude --version`, command), the table of the shares and bytes for each run and the median, what the numbers say, and the limits. `docs/README.md` names it in the `measurements/` line.

## Interfaces

Package `@thrashplay/wishem-agent`:

```ts
// adapters/types.ts
export type AdapterEvent =
  | { type: 'tool'; name: string }
  | { type: 'turn'; id: string; outputTokens?: number; inputTokens?: number; tools?: readonly string[] }
  | { type: 'usage'; apiMs?: number; turns?: number; outputTokens?: number }

// runner/times.ts
export interface TurnTime {
  id: string
  atMs: number
  outputTokens?: number
  inputTokens?: number
  tools?: string[]
}
export interface CallTime {
  tool: string
  startMs: number
  ms: number
  checkMs: number
  ok: boolean
  codeBytes?: number
}

// tools/types.ts
export interface CallRow {
  tool: string
  start: number
  ms: number
  checkMs: number
  ok: boolean
  codeBytes?: number
}

// fixtures/large-game.ts (subpath ./fixtures/large-game)
export type FixtureFiles = Record<string, string>
export const LARGE_GAME_NAMES: readonly string[] // the 20 names of D4
export const LARGE_GAME_WISH = 'When a trap is reset, set its damage to 5, not 0.'
export const largeGameFiles: () => FixtureFiles // paths under the fixture folder: product/model/..., product/scripts/..., product/views/...
export const largeGameDefinitions: () => ComponentTypeDefinition[]
export const largeGameAnswer: () => { name: 'Trap'; code: string }
export const largeGameHandSave: (k: number) => string // `Trap` with `damage` 1000 + k in `time/advance`
export const largeGameCalls: () => { tool: string; arguments: Record<string, unknown> }[]
export const writeLargeGame: (folder: string) => Promise<void>
```

Package `@thrashplay/wishem-workbench-app` (`src/bench/read-share.ts`):

```ts
export interface ReadShare {
  turns: number
  readingTurns: number
  turnsWithNoTokens: number
  modelMs: number
  readModelMs: number
  afterReadModelMs: number
  inputTokens: number
  readInputTokens: number
  afterReadInputTokens: number
  timeShare: number // 0 to 1
  tokenShare: number // 0 to 1; 0 when inputTokens is 0
  afterReadTimeShare: number
  afterReadTokenShare: number
}
export const readShare: (times: WishTimes) => ReadShare | undefined // undefined when the record has no turn
export const readCodeBytes: (times: WishTimes) => number // sum of codeBytes of the call rows
```

## Examples

A scripted run on the large fixture:

```
$ pnpm --filter @thrashplay/wishem-workbench-app bench:wish --fixture large --runs 1
bench-wish: run 1 of 1: done, 1 changes, 41 calls
bench-wish: readScript: 20 calls, median 0 ms, max 1 ms, check median 0 ms
bench-wish: readView: 20 calls, median 0 ms, max 0 ms, check median 0 ms
bench-wish: writeScript: 1 calls, median 540 ms, max 540 ms, check median 530 ms
bench-wish: totals: median total 1.2 s, tools 0.6 s, checks 0.5 s
bench-wish: read share: no turns
bench-wish: hand save: 5 saves, ...
bench-wish: code bytes: read median 231400, project 236900
bench-wish: result in .results/wish-tools-2026-12-13T10-02-11Z.json
```

A real-model run:

```
$ pnpm --filter @thrashplay/wishem-workbench-app bench:wish --fixture large --adapter claude --runs 3
bench-wish: run 1 of 3: done, 1 changes, 9 calls
...
bench-wish: read share: median time 38.5 %, input tokens 44.1 %, after-read time 61.0 %, after-read input tokens 52.3 %, 3 runs, 0 turns with no tokens
bench-wish: code bytes: read median 23100, project 236900
```

Errors: `bench-wish: the fixture huge is not test or large`, `bench-wish: the adapter gpt is not scripted or claude`, `bench-wish: --small works only with the fixture test` (each exit code 2).

## Failure Modes

| Failure                                       | Behavior                                                                    | Recovery                                             |
| --------------------------------------------- | --------------------------------------------------------------------------- | ---------------------------------------------------- |
| Claude command not installed or not logged in | The wish ends `failed`; the run fails with exit code 1 and the problem text | Log in (`claude auth login`), run again              |
| Signal during a run                           | The bench closes the workbench, `play`, and the Claude child; exit code 1   | None needed                                          |
| Usage limit of the Claude account             | The wish ends `failed` with `usage-limit`                                   | Run again after the time in the message              |
| The model does not finish in 30 minutes       | The run fails: `no end of the wish in 1800000 ms`                           | Run again; report it in the note                     |
| The model changes nothing (`changes` 0)       | The run fails                                                               | Run again; report the count of such runs in the note |
| A stream line with no `usage`                 | The turn has no `inputTokens`; the share line counts it                     | None needed                                          |

Each run uses a new folder, so a run is idempotent. A real-model run costs model tokens; the default `--runs 3` is the measure.

## Risks / Trade-offs

- [The Purpose text of `wish-time-bench` says "with no real model"] → The Purpose text changes at archive (a delta cannot change it).
- [The `atMs` of a turn is the time of its first stream line, not of its last] → The model time of a turn is the time to its first line. The note states this limit.
- [One real wish can vary much from run to run] → 3 runs, median, and each run in the note.
- [The model can read few files, because the wish names the component] → That is the "no map" behavior that #2149 compares with. The note gives the read bytes against the project bytes.

## Migration Plan

No migration. The record stays version 1; readers of older files see no new fields.

## Package Impact

| Package                            | Published or private | Bump  | Why                                                              |
| ---------------------------------- | -------------------- | ----- | ---------------------------------------------------------------- |
| `@thrashplay/wishem-agent`         | private              | minor | New fields in the time record, new subpath `fixtures/large-game` |
| `@thrashplay/wishem-workbench-app` | private              | minor | New `bench:wish` options and the read share                      |

## The test guide

Each result is the result after the change. `W` is the worktree of the change. Run from `$W`. The steps run no UI test and use no port of `docs/flow/ports.md`. Build first: `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm build --filter '@thrashplay/wishem-workbench-app^...'`.

1. Run `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app bench:wish --fixture large --runs 1 --keep --out $W/.superpowers/tg-bench`. Result: `run 1 of 1: done, 1 changes, 41 calls`, `read share: no turns`, `hand save: 5 saves ... 0 timeouts`, a code-bytes line, exit code 0. In the kept folder, the record file has 41 call rows, and each `readScript` and `readView` row has `codeBytes` more than 0.
2. Run the command of step 1 with `--small`. Result: `bench-wish: --small works only with the fixture test`, exit code 2.
3. Run `pnpm --filter @thrashplay/wishem-workbench-app bench:wish --runs 1 --small`. Result: the lines of the `test` fixture as before, with 2 hand saves.
4. Real model (needs a Claude login; not in CI): run `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app bench:wish --fixture large --adapter claude --runs 1 --keep --out $W/.superpowers/tg-claude`. Result: `done`, at least 1 change, a `read share: median time ...` line. Read `<fixture at>/product/scripts/Trap.ts`: it sets `damage` to 5 in `trap-reset`.
5. Work by hand: start the workbench on the kept folder `<at>` of step 4 with the command of D6. Edit `<at>/product/scripts/Trap.ts` by hand: `damage` 7 in `trap-reset`. Result: the workbench prints no check problem, the part `product-code` holds the new text, and `play` runs the new handler (a `trap-reset` input sets `damage` to 7).

## Tests and fixtures

- `agent/src/adapters/claude-stream.test.ts`: new recorded file `agent/tests/claude-stream/turn-tokens.ndjson` (a line with the three usage parts and two `mcp__wishem__` calls, a line with no `usage`). Cases of the spec `claude-adapter`. The existing cases that compare `turn` steps get the new fields where the recorded lines have them.
- `agent/src/runner/attach.test.ts`: a fake adapter that sends two `turn` events of one ID: one row, `inputTokens` of the last event, `tools` appended.
- `agent/src/runner/times.test.ts`: `wishTimes` copies `inputTokens`, `tools`, and `codeBytes`.
- `agent/src/tool-server.times.test.ts`: a read of a script with the code `const a = 'é'\n` gives `codeBytes` 15; a refused read and a write give none.
- `agent/src/fixtures/large-game.test.ts` (new): counts, line ranges, sidecars, helpers, input map, two builds equal, `largeGameCalls()` (41 calls), and `checkCode` of each script and view with a real checker, and `inputMapProblems` of the input map is empty. The folder is `agent/.large-game-test/<pid>` (the checker finds the packages of the package); add `.large-game-test/` to `agent/.gitignore`, and remove the folder in `afterAll` on a pass and on a failure. Use one checker for the file. Measure the time of the file; the test timeout is at least 3 times it, each wait limit is at least 3 times its wait and less than the test timeout, and the job through `heavy.mjs` is below 150 s or the file is split.
- `workbench-app/src/bench/read-share.test.ts` (new): the scenario numbers of the spec, a turn with no tokens, calls that end after the next turn, the median.
- `workbench-app/src/bench-wish.test.ts`: the three new option errors (exit code 2 and the line). One run with `--fixture large --runs 1 --keep`: exit code 0, `41 calls`, 5 hand saves, the record has `codeBytes` on the read rows, the result file has `fixture: "large"`, and `untilNoProcess(folder)` is empty at the end. Cases of `--adapter claude --fixture large --runs 1` with `WISHEM_BENCH_CLAUDE_COMMAND` set to the fake command of `agent/tests/fake-claude.mjs` (script as in `start.agent.guide.test.ts`): (a) the fake exits as not logged in: exit code 1 and the line of the spec; (b) the fake streams 2 assistant lines with `usage` that call `mcp__wishem__readScript`, then `writeScript` of `Trap` with `damage` 5: exit code 0, a `read share: median time ...` line with the numbers that the test computes from the fake lines, no hand-save line, and `damage` 5 in `product/scripts/Trap.ts` of the kept folder (`--keep`); (c) the fake makes one refused call: the run still passes. A signal case with `--fixture large --adapter claude`, the fake with `hold`, and `WISHEM_BENCH_HOLD=wish` (a second hold point, after the wish is sent and before its end): SIGTERM and SIGINT give exit code 1, `untilNoProcess(folder)` is empty, and the fake process (the Claude child) is gone. Each case has an expected time that a measured run gives (a constant in the file). Each wait limit is at least 3 times it and less than the test timeout. The limits `EXIT_MS` and `TEST_MS` of the file are checked against the large run. Each case ends with `untilNoProcess(folder)`.

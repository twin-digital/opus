# Tasks

All paths are under `nodejs/wishem/` unless they start with `openspec/` or `.changeset/`.

## Task 1: The time record holds the tokens, the tools, and the code bytes

Read: design.md "Context", D2, D3, "Interfaces", "Tests and fixtures"; spec `wishem/agent/claude-adapter` "A turn event holds the input tokens and the tools of its line"; spec `wishem/agent/tool-server` "The row of a read holds the bytes of its code"; spec `wishem/agent/agent-subsystem` "The rows of the time record hold the tokens, the tools, and the code bytes"

Files: `agent/src/adapters/types.ts`, `agent/src/adapters/claude-stream.ts`, `agent/src/adapters/claude-stream.test.ts`, `agent/tests/claude-stream/turn-tokens.ndjson` (new), `agent/src/runner/attach.ts`, `agent/src/runner/attach.test.ts`, `agent/src/runner/times.ts`, `agent/src/runner/times.test.ts`, `agent/src/tools/types.ts`, `agent/src/mcp.ts`, `agent/src/tool-server.times.test.ts`, `agent/README.md` (the section of the time record)
Interfaces: produces `TurnTime.inputTokens`, `TurnTime.tools`, `CallTime.codeBytes`, `CallRow.codeBytes`, and the `turn` event fields of design "Interfaces"

- [x] 1.1 Write the failing tests of the stream (`turn-tokens.ndjson`: input tokens 19204, tools without prefix, no `usage` gives no field), of `attach.ts` (two events of one ID), of `times.ts` (copy of the fields), and of the tool server (`codeBytes` 15 for `const a = 'é'\n`, none for a refused read and a write). Verify that each fails with `heavy.mjs pnpm --filter @thrashplay/wishem-agent exec vitest run <files>`.
- [x] 1.2 Implement D2 and D3 and verify that the tests of 1.1 and the existing tests of `claude-stream.test.ts`, `claude.test.ts`, `attach.test.ts`, `times.test.ts`, `tool-server.times.test.ts`, and `sessions.test.ts` pass.
- [x] 1.3 Add the new fields to the time record section of `agent/README.md`, and verify `heavy.mjs pnpm --filter @thrashplay/wishem-agent typecheck` and `lint` pass.

## Task 2: The large fixture game

Read: design.md "Context", D4, "Interfaces", "Tests and fixtures"; spec `wishem/bench/wish-time-bench` "The bench case builds a large fixture game"

Files: `agent/src/fixtures/large-game.ts` (new), `agent/src/fixtures/large-game.test.ts` (new), `agent/.gitignore` (new), `agent/README.md` (a short section on the subpath `fixtures/large-game`)
Interfaces: produces `LARGE_GAME_NAMES`, `LARGE_GAME_WISH`, `largeGameFiles`, `largeGameDefinitions`, `largeGameAnswer`, `largeGameHandSave`, `largeGameCalls`, `writeLargeGame` at `@thrashplay/wishem-agent/fixtures/large-game`

- [x] 2.1 Write the failing test of the size and shape: 20 definitions, 20 scripts and 20 views of 140 to 160 lines each, a sidecar for each, `scripts/math.ts` and `views/format.ts` imported by each script and each view, `views/Hero.input.json`, two builds equal, `largeGameCalls()` with 20 `readScript`, 20 `readView`, then 1 `writeScript` of `Trap` whose code has `{ damage: 5 }`, and `largeGameHandSave(k)` with `damage` 1000 + k. Verify that it fails.
- [x] 2.2 Implement the generator of D4 and verify that the test of 2.1 passes.
- [x] 2.3 Add the check test: `writeLargeGame` into `agent/.large-game-test/<pid>`, `checkCode` of each script and view with one real checker passes, and `inputMapProblems` of the input map is empty. Add `.large-game-test/` to `agent/.gitignore`. Verify that the test passes, and that a broken helper export (for example `clamp` renamed) makes it fail.
- [x] 2.4 Run `heavy.mjs pnpm --filter @thrashplay/wishem-agent exec vitest run src/fixtures/large-game.test.ts` 5 times: 3 plain runs and 2 runs under load with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node nodejs/wishem/docs/flow-scripts/under-load.mjs <the same command>`. All 5 pass, and `agent/.large-game-test/` is gone after each run. Set the timeouts as design "Tests and fixtures" says.
- [x] 2.5 Verify `heavy.mjs pnpm --filter @thrashplay/wishem-agent build` emits `dist/fixtures/large-game.js`, and `typecheck` and `lint` pass.

## Task 3: The large fixture and the real-model mode of bench:wish

Read: design.md "Context", D1, D5, D6, "Interfaces", "Examples", "Failure Modes", "The test guide", "Tests and fixtures"; spec `wishem/bench/wish-time-bench` "The bench case gives a result file", "The bench case replays a wish on the large fixture", "The bench case runs one real-model wish", "The bench case gives the share of the reads", "The bench case gives the share of the turns after a read", "The bench case times a hand save"

Files: `workbench-app/src/bench/read-share.ts` (new), `workbench-app/src/bench/read-share.test.ts` (new), `workbench-app/scripts/bench-wish.ts`, `workbench-app/src/bench-wish.test.ts`, `workbench-app/README.md` (the section of `bench:wish`)
Interfaces: consumes the record fields of Task 1 and the exports of `@thrashplay/wishem-agent/fixtures/large-game` of Task 2; produces `readShare`, `readCodeBytes`, and the options `--fixture` and `--adapter`

- [ ] 3.1 Write the failing unit tests of `readShare` and `readCodeBytes` (the spec scenarios with the after-read shares, a turn with no tokens, a call that ends after the next turn, the median) and verify that they fail.
- [ ] 3.2 Implement `read-share.ts` (D1) and verify that the tests of 3.1 pass.
- [ ] 3.3 Write the failing cases of `bench-wish.test.ts`: the three option errors with their lines and exit code 2, one run with `--fixture large --runs 1 --keep` (exit code 0, `41 calls`, `read share: no turns`, 5 hand saves, `codeBytes` on each read row of the record, `fixture: "large"` and `adapter: "scripted"` in the result file, `untilNoProcess(folder)` empty), the three cases of the fake Claude command (case b: no hand-save line, `damage` 5 in the `Trap` of the kept folder), and the signal case with `WISHEM_BENCH_HOLD=wish` (design "Tests and fixtures"). Give each case its expected time from a measured run and its own wait limits (3 times the expected time at least, below the test timeout). Verify that they fail.
- [ ] 3.4 Implement D5 in `bench-wish.ts` (the env `WISHEM_BENCH_CLAUDE_COMMAND`, the hold point `WISHEM_BENCH_HOLD=wish`, the hand saves of `Trap` with the scripted adapter only) and verify that the cases of 3.3 and the existing cases of `bench-wish.test.ts` pass, with the `test` fixture output the same as before.
- [ ] 3.5 Write the README text of D6 (the options, the share, the use of `--keep` for work by hand) and verify that each command in it runs as written with the scripted adapter. Verify `typecheck` and `lint` of the package pass.
- [ ] 3.6 Run `src/bench-wish.test.ts` and `src/bench/read-share.test.ts` 5 times each: 3 plain runs and 2 runs under load with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node nodejs/wishem/docs/flow-scripts/under-load.mjs <the same command>`. All 5 pass, and no process of the test is left. For each new case of 3.3, break the code, show that the case fails, and restore the code.

## Task 4: The measurement of the share of the reads

Read: design.md D1, D6, "Examples", "Failure Modes", "Risks / Trade-offs", "The test guide"; spec `wishem/bench/wish-time-bench` "The bench case runs one real-model wish", "The bench case gives the share of the reads"

Files: `docs/measurements/read-share.md` (new), `docs/README.md` (the `measurements/` line)
Interfaces: consumes the command of Task 3

- [ ] 4.1 Build the packages, then run `pnpm --filter @thrashplay/wishem-workbench-app bench:wish --fixture large --adapter claude --runs 3 --out $W/.superpowers/read-share` through `heavy.mjs`, in the foreground. On exit code 124, run `--runs 1` three times into the same `--out` folder and take the median of the three result files. Verify exit code 0 and a result file. When the Claude command has no login or reaches a usage limit, stop and report it.
- [ ] 4.2 Write `docs/measurements/read-share.md` from the result file (the run, the table of each run and the median, what the numbers say, the limits of D1 and "Risks / Trade-offs") and name it in `docs/README.md`. Verify that each number in the note is in the result file.
- [ ] 4.3 Post one comment on #1432 (`GH_ORG=twin-digital gh api repos/twin-digital/opus/issues/1432/comments -f body=...`) with the four median shares (time and input tokens, decide and after-read) as the "no map" number of #2149, the read bytes against the project bytes, and a link to the note. Verify that the comment URL is in the report.
- [ ] 4.4 Apply the stop rule of D1: when BOTH median time shares (decide and after-read) are under 20 %, the report says `stop rule met: <share>` in its first line. Verify the line is in the report either way (`stop rule met` or `stop rule not met`).

## Workflow follow-up

- Add a changeset for `@thrashplay/wishem-agent` (minor) and `@thrashplay/wishem-workbench-app` (minor).
- Archive the change after the final review.

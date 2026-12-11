# Tasks

Task 2 needs Task 1. Task 3 needs Task 2. Task 4 needs Task 3. Task 5 needs Task 4. Task 6 needs Task 5. Task 7 needs Task 6. Task 8 needs Task 7 and is blocked by #2002.

Heavy commands run through `node nodejs/wishem/docs/flow-scripts/heavy.mjs`. The changesets follow `~/.claude/rules/changesets.md`. `PKG` is `nodejs/wishem/art-judge`. A test with real processes keeps the margin rule (each limit at least 3 times the expected time, each wait below the test timeout, no process left behind). The expected time and the timeout of each `cli` test are in the last paragraph of "The test guide", and the implementer runs it 5 times (3 plain, 2 with `under-load.mjs`) and gives the 5 result lines.

## Task 1: The package and its inputs

Read: "Context", D1, D2, D3, "Interfaces", "Package Impact"; spec wishem/asset-trial/art-judge "The judge reads a set, a manifest, and a brief".

Files: `$PKG/package.json`, `$PKG/bin/wishem-art-judge.js`, `$PKG/src/index.ts`, `$PKG/src/inputs.ts`, `$PKG/src/inputs.test.ts`, `$PKG/src/png.ts`, `$PKG/src/png.test.ts`, `$PKG/src/colour.ts`, `$PKG/src/colour.test.ts`, `$PKG/src/test-images.ts`, `$PKG/fixtures/asset-slots.json`, `$PKG/fixtures/brief.json`, `$PKG/README.md`, `README.md`, `nodejs/wishem/CLAUDE.md`, `nodejs/wishem/docs-check/package.json`, `nodejs/wishem/docs-check/src/wishem-dependencies.test.ts`, `nodejs/wishem/docs/architecture/render.mjs`, `nodejs/wishem/docs/architecture/README.md`, `nodejs/wishem/docs/architecture/packages-*.svg`, `pnpm-lock.yaml`, `.changeset/2003-01-art-judge-package.md`, `.changeset/2003-02-docs-check-art-judge.md`
Interfaces: produces `Slot`, `Brief`, `Image`, `InputError`, `readManifest`, `readBrief`, `readSet`, `readPng`, `writePng`, the OKLab helpers of D3, and the test helper that makes RGBA images from a grid of colour letters (Tasks 2 to 7 use it).

- [x] 1.1 Make the package as D1 says (`package.json`, `bin/`, `src/index.ts`), then `pnpm install && pnpm sync`. Verify `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-art-judge build` passes.
- [x] 1.2 Write failing tests: `readManifest` and `readBrief` give each fault text of D2 (no palette colour, a bad `#rrggbb`, a duplicate slot name, a slot with no width, a slot with no words, a `background` that is no slot, an unknown `light`); `readSet` gives `missing` and `ignored` (spec scenarios "A slot with no file" and "A file that is not a slot"); `readPng` converts grey, grey-alpha, RGB, palette, and 16-bit PNG files to RGBA 8-bit, and a file that is not a PNG gives `<file>: not a PNG file`; OKLab of `#ffffff` has L 1 and of `#000000` has L 0. Verify they fail.
- [x] 1.3 Implement `inputs.ts`, `png.ts`, `colour.ts`, and `test-images.ts`, and add the fixtures of D2. Verify the tests of 1.2 pass.
- [x] 1.4 Add `art-judge` to `docs-check` (development dependency, `TOOLS`, the test names), to the layer "Checks and releases" of `render.mjs`, to the package table and line 328 of `docs/architecture/README.md`. Run `node nodejs/wishem/docs/architecture/render.mjs`, look at `packages-light.svg` and `packages-dark.svg`, and verify `node nodejs/wishem/docs/architecture/render.mjs --check` passes. Run `pnpm update-readme` and verify the root `README.md` lists `@thrashplay/wishem-art-judge`. In `nodejs/wishem/CLAUDE.md`, add an `art-judge` item (the package, the bin `wishem-art-judge`, "It is private.") and add `art-judge` to the list of packages that `workbench-archive` does not depend on.
- [x] 1.5 Write the README start: what the judge is, the inputs of D2 with the fixture as the example. Add changesets `2003-01` (art-judge, minor, new package) and `2003-02` (docs-check, patch). Verify `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run build typecheck lint test --filter @thrashplay/wishem-art-judge --filter @thrashplay/wishem-docs-check` passes.

## Task 2: The floors

Read: D3, D4, "Interfaces"; spec wishem/asset-trial/art-judge "The palette floor", "The pixel grid floor", "The size floor".

Files: `$PKG/src/measures/floors.ts`, `$PKG/src/measures/floors.test.ts`, `$PKG/src/index.ts`
Interfaces: consumes the inputs and the test helper of Task 1; produces `paletteMeasure`, `gridMeasure`, `sizeMeasure` (each a pure function of an `Image`, a `Slot`, and the `Brief`, with the floor pass), used by `measure` in Task 3.

- [x] 2.1 Write failing tests with generated images for each scenario of the three requirements, and these edges: an image with no opaque pixel has the palette share 1; a blend between two opaque neighbours is counted, and the same colour with a transparent neighbour is not; a palette colour between two neighbours is not a blend; `permit.blend` permits the blend count only; a `missing` slot fails the size floor. Verify they fail.
- [x] 2.2 Implement D4. Verify the tests of 2.1 pass with `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-art-judge test`.

## Task 3: The other measures and `measure`

Read: D3, D5, D7, "Interfaces"; spec wishem/asset-trial/art-judge "The scale measure", "The outline measure", "The contrast measure", "The silhouette measure", "The light measure", "The set spread", "Part H is deterministic".

Files: `$PKG/src/measures/scale.ts`, `$PKG/src/measures/outline.ts`, `$PKG/src/measures/contrast.ts`, `$PKG/src/measures/silhouette.ts`, `$PKG/src/measures/light.ts`, `$PKG/src/measures/spread.ts`, `$PKG/src/measure.ts`, a `*.test.ts` for each, `$PKG/src/index.ts`
Interfaces: consumes the floor functions of Task 2 and `JudgePack` (Task 3 defines the type; Task 4 loads the file); produces `measure` and `HResult` (with `h` from the weights of the pack argument).

- [x] 3.1 Write failing tests with generated images for each scenario of the seven requirements, and these edges: a scale of 3 on a 16 by 16 image is not found (3 does not divide 16); an outline tie gives the lower `#rrggbb`; a hole that reaches the canvas edge is not a hole; each of the 8 light directions matches its own test sprite; a two-pixel sprite gives `flat`; the spec scenario "A set with one odd sprite" (7 equal colour counts and one of 3 times: spread 0.25); a median of 0 gives the mean absolute deviation as the spread; a 2 by 8 sprite of one colour, and a 2 by 8 sprite whose pixels are all outline, have the scale 1 with the brief pixel scale 1; the background slot has `null` for each sprite measure. Verify they fail.
- [x] 3.2 Implement D5 and `measure` (the floors of Task 2, the measures, `floors.failed` by floor name, and `h` of D7). Verify the tests of 3.1 pass, and that `JSON.stringify(measure(x))` is equal for two calls on copies of the same input.

## Task 4: The result, the contact sheet, and the `measure` command

Read: D6, D7, D14, "Examples", "Failure Modes", "The test guide"; spec wishem/asset-trial/art-judge "The result file and the judge version", "The contact sheet", "Part H is deterministic".

Files: `$PKG/judge/judge.json`, `$PKG/judge/rubric.md`, `$PKG/src/version.ts`, `$PKG/src/pack.ts`, `$PKG/src/pack.test.ts`, `$PKG/src/result.ts`, `$PKG/src/result.test.ts`, `$PKG/src/sheet.ts`, `$PKG/src/sheet.test.ts`, `$PKG/src/cli.ts`, `$PKG/src/cli.test.ts`, `$PKG/package.json` (`files` holds `judge`), `$PKG/README.md`, `.changeset/2003-03-art-judge-measure.md`
Interfaces: consumes `measure`; produces `loadPack`, `judgeVersion`, `renderSheet`, `JudgeResult`, the write of `result.json` and `sheet.png`, and `cli.ts` with the verb `measure` (Tasks 5 to 7 add verbs).

- [x] 4.1 Write failing tests: the judge version changes when the model ID, a threshold, or the rubric text changes, and is equal for equal input (spec scenario "A change of the model ID"); `result.json` has the fixed key order and no time or absolute path; the sheet of 10 slots has 9 cells of 72 by 72 on the background, each sprite pixel is a source pixel, and a missing slot gives an empty cell; `cli.test.ts` runs the built command as a real process for the steps 3 to 5 of "The test guide" with sets from the test helper (a good set, a set with one wrong size), checks the summary line, the exit codes 0, 1, and 2, and that two runs give equal bytes. Verify they fail.
- [x] 4.2 Write `judge/judge.json` (the defaults of D4 to D6; the `model` value is set in Task 5) and `judge/rubric.md` (the five criteria of D9, one sentence for each level 0 to 4). Implement D6, D7, and the `measure` verb of D14, with the write through a temporary file and a rename. Verify the tests of 4.1 pass.
- [x] 4.3 Add the README section "Measure a set", with the command and a real output. Add changeset `2003-03` (art-judge, minor). Verify `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run build typecheck lint test --filter @thrashplay/wishem-art-judge` passes, and the 5 runs of `cli.test.ts`.

## Task 5: The rubric judge and the `judge` command

Read: D8, D9, D13, D14, "Sequence", "Failure Modes"; spec wishem/asset-trial/art-judge "The rubric scores", "The model runs through the Claude command".

Files: `$PKG/src/runner.ts`, `$PKG/src/runner.test.ts`, `$PKG/src/absolute.ts`, `$PKG/src/absolute.test.ts`, `$PKG/fake/fake-claude.mjs`, `$PKG/src/cli.ts`, `$PKG/src/cli.test.ts`, `$PKG/judge/judge.json`, `$PKG/README.md`, `.changeset/2003-04-art-judge-judge.md`
Interfaces: consumes `renderSheet`, `loadPack`, `JudgeResult`, and for the fake the scale, blend, and light functions of Tasks 2 and 3; produces `ModelRunner`, `createClaudeRunner`, `ClaudeMissingError`, `scoreAbsolute`, the fake command (Tasks 6 and 7 use it), and the verb `judge` with `--no-pairwise` as the only mode until Task 6.

- [x] 5.1 Write failing tests: `createClaudeRunner` with the fake gives the arguments of D8 (the fake writes them to `FAKE_CLAUDE_STATE`), runs in a temporary folder that holds only `a.png` …, and removes that folder on a pass, on a timeout, and on a non-zero exit; a program that does not exist gives `ClaudeMissingError`; a runner that sleeps past `timeoutMs` (100 ms in the test, with `stopMs` 100) is killed and leaves no process. `scoreAbsolute` with a stub runner: the spec scenario "Five samples" (mean 3, population sd 0.63), one retry on garbage and then invalid, `no-result` below 3 valid samples, equal order for an equal seed. `cli.test.ts`: step 7 of "The test guide" with `--no-pairwise`, and step 10 (no `claude` on the path: exit 1, no `result.json`). Verify they fail.
- [x] 5.2 Implement D8, D9, D13, and the `judge` verb. Verify the tests of 5.1 pass.
- [x] 5.3 Set `model` in `judge/judge.json` to the full ID of the current Sonnet model. Verify it with one real call: `claude -p --model <id> --output-format json "Answer ok"` gives a result. Give the command and the output in the report.
- [x] 5.4 Add the README section "Judge a set" (the command, the environment variable `WISHEM_ART_JUDGE_CLAUDE`, the login need, the fake). Add changeset `2003-04` (art-judge, minor). Verify the build, type check, lint, and tests of the package pass, and the 5 runs of `runner.test.ts` and `cli.test.ts`.

## Task 6: The anchor ladder and the rating

Read: D10, D11, D14, "Interfaces"; spec wishem/asset-trial/art-judge "The comparison against the anchor ladder", "The anchor ladder is generated".

Files: `$PKG/src/ladder.ts`, `$PKG/src/ladder.test.ts`, `$PKG/src/pairwise.ts`, `$PKG/src/pairwise.test.ts`, `$PKG/src/version.ts`, `$PKG/src/cli.ts`, `$PKG/src/cli.test.ts`, `$PKG/README.md`, `.changeset/2003-05-art-judge-ladder.md`
Interfaces: consumes `ModelRunner`, `renderSheet`, `measure`; produces `generateLadder`, `rateAgainstLadder`, `fitRating`, the verb `anchors`, and the pairwise part of `judge` (`totals.rating`, `s.comparisons`).

- [x] 6.1 Write failing tests: two `generateLadder` calls give equal bytes; level 0 of the fixture passes each floor; level 4 fails the palette and grid floors; the `measure` H total falls from level 0 to level 4; `fitRating` gives 1500 for all ties with the level 1500 only, and at least 1750 for the spec scenario "A set equal to the top anchor"; two different answers of one pair give a tie; an invalid answer gives a tie. `cli.test.ts`: steps 2 and 3 of "The test guide", and step 7 with the rating. Verify they fail.
- [x] 6.2 Implement D10, D11, the `anchors` verb, and the pairwise part of `judge`. Verify the tests of 6.1 pass.
- [x] 6.3 Add the README section "The anchor ladder". Add changeset `2003-05` (art-judge, minor). Verify the build, type check, lint, and tests of the package pass, and the 5 runs of `cli.test.ts`.

## Task 7: The health check and the compare

Read: D5, D12, D13, D14, "Examples", "The test guide"; spec wishem/asset-trial/art-judge "The health check", "The compare reports no change below the noise".

Files: `$PKG/src/health.ts`, `$PKG/src/health.test.ts`, `$PKG/src/compare.ts`, `$PKG/src/compare.test.ts`, `$PKG/src/cli.ts`, `$PKG/src/cli.test.ts`, `$PKG/src/cli.health.test.ts`, `$PKG/fake/fake-claude.mjs`, `$PKG/src/fake-claude.test.ts`, `$PKG/README.md`, `.changeset/2003-06-art-judge-health.md`
Interfaces: consumes `generateLadder`, `scoreAbsolute`, `rateAgainstLadder`, `measure`; produces `runHealth`, `kendallTau`, `compareResults`, and the verbs `health` and `compare`.

- [x] 7.1 Write failing tests: `kendallTau` (tau-b) of equal orders is 1, of reversed orders is −1, and a tie of two levels counts 0; `runHealth` with a stub runner that always orders by damage gives `rankStability` 1, `hSpread` 0, and the `minDiff` and `ratingMinDiff` of D12 from known variances; `compareResults` gives each line of the spec scenarios "A small change" and "Two judge versions", and a `Rating:` line with `ratingMinDiff` as the noise; the fake of D13 gives a strictly falling q for the level pairs 0>1, 1>3, and 2>3 of the fixture ladder, for the sprite renders and for the sheets. `cli.test.ts`: step 9 of "The test guide". `cli.health.test.ts`: step 8 in the short form. Verify they fail.
- [x] 7.2 Implement D12 and the two verbs. When the fake test of 7.1 fails, correct the fake to D13. Verify the tests of 7.1 pass.
- [x] 7.3 Add the README sections "The health check" and "Compare two results", each with a real output. Add changeset `2003-06` (art-judge, minor). Verify `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run build typecheck lint test --filter @thrashplay/wishem-art-judge --filter @thrashplay/wishem-docs-check` passes, and the 5 runs of `cli.test.ts` and `cli.health.test.ts`.

## Task 8: A run on the placeholder art and the tool guide

Blocked by #2002: the manifest `asset-slots.json` and the placeholder art of the trial game must be on `main`. Do not start this task before #2002 is merged.

Read: D2, "The test guide", "Other work and open bugs"; spec wishem/asset-trial/art-judge "The tool guide", "The judge reads a set, a manifest, and a brief".

Files: `$PKG/README.md`, `$PKG/fixtures/asset-slots.json`, `openspec/changes/2003-art-judge/design.md` (step 12 of "The test guide")
Interfaces: consumes the command of Tasks 4 to 7 and the fresh-copy script of #2002.

- [ ] 8.1 Merge `main` into the branch. Compare the manifest of #2002 with D2. When the shape differs, stop with a question to the lead agent. Else make `fixtures/asset-slots.json` equal to the slots of #2002, and verify that the tests of the package pass.
- [ ] 8.2 Make a fresh copy of the trial game with the script of #2002, and run step 12 of "The test guide" on it. Verify `floors fail` with the palette floor failed for each slot whose colour is not in the brief palette. Write the exact paths and the output into step 12.
- [ ] 8.3 Run step 11 of "The test guide" (real model) once, and give the time and the output in the report.
- [ ] 8.4 Add the README section "Judge the trial game" (fresh copy, measure, judge, health, compare), and verify that each command of the README, run from the root, gives the output that the README shows.

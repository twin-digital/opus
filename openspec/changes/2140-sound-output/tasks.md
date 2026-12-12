# Tasks

Each implementer writes each test before its code and shows the failing run. Run each build, lint, type check, and test with `node nodejs/wishem/docs/flow-scripts/heavy.mjs`, with a turbo filter for the packages of the task. Use no port from 4771 to 4773 and no port of `docs/flow/ports.md`. Commit and push with `--no-verify`. Follow the rules of `@thrashplay/wishem-lint-rules`: each doc comment on more than one line, each inline comment on one line, no fixed wait, and the time limits of each test below its timeout. Each test with a browser or a real process keeps the margin rule of "Tests and fixtures", and the implementer runs it 5 times (3 plain, 2 with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node nodejs/wishem/docs/flow-scripts/under-load.mjs <command>`) and reports the 5 result lines. Merge `main` before each task and report each conflict. Add one changeset for each task, with each package of the task and each dependent that `check-change.mjs` names. No audio file is committed. The apply starts only after the merge of #1448.

Order: Task 1, 2, 3, 4, 5, 6, 7. Task 2 needs Task 1. Task 3 needs Task 1. Task 4 needs Task 3. Task 5 needs Task 2 and Task 4. Task 6 needs Task 4 and the fixture of Task 5. Task 7 needs Task 5. Task 5, Task 6, and Task 7 need a UI test run.

## Task 1: The mark sound of a component type

Read: design.md "Context", D1, "Interfaces", "Data model", "Tests and fixtures"; spec `wishem/core/model` "A component type can have the mark sound"; spec `wishem/agent/tool-server` "addComponentType takes the mark sound"

Files: `core`: `src/model.ts` (`SoundMark`, `SOUND_MARKS`, `sound?`), `src/validate-model.ts`, `src/validate-model.test.ts`, `src/index.ts`, `README.md` (the mark); `host-nodejs`: the round-trip test of the definition files (`src/model-folder.test.ts` or the test that writes and reads a definition file); `agent`: `src/tools/schemas.ts`, `src/tools/definitions.ts`, `src/tools/definitions.test.ts`; `.changeset/2140-01-sound-mark.md`
Interfaces: produces `SoundMark`, `SOUND_MARKS`, and `ComponentTypeDefinition.sound` in `@thrashplay/wishem-core` (Task 2, Task 3, and Task 7 use them), and the argument `sound` of `addComponentType`.

- [ ] 1.1 Write the tests first: each scenario of the two requirements, with the three error texts of D1 and their paths. Show the failing run.
- [ ] 1.2 Write D1 in `model.ts`, `validate-model.ts`, `schemas.ts`, and `definitions.ts`. Verify: the tests of 1.1 and each existing test of `validate-model.test.ts` and `definitions.test.ts` pass.
- [ ] 1.3 Write the README text and the changeset (minor of `@thrashplay/wishem-core` and `@thrashplay/wishem-agent`, and each dependent that `check-change.mjs` names). Verify: build, typecheck, lint, and test of `core`, `agent`, and `host-nodejs` pass.

## Task 2: A new project has the types Music and Sound effect

Read: design.md "Context", D2, D8, "Open work in the same files", "Tests and fixtures"; spec `wishem/distribution/project` "A new project has the starter types and no entity"

Files: `workbench-archive`: `src/launcher/new-project.ts`, its unit test, `tests/project.guide.test.ts`, `README.md` (the starter types); `sample-product`: `fixtures/sound-new/` (the four definition files of D2, `state.json` with the entity `Level`, the asset `theme`), `src/sound-new-fixture.test.ts`; `.changeset/2140-02-starter-sound-types.md`
Interfaces: consumes `ComponentTypeDefinition.sound` (Task 1). Produces the four definition files of a new project and the fixture `sound-new` (Task 7 uses it). The asset file of `sound-new` comes from `write-audio.mjs` of Task 5: until Task 5, the fixture holds the model only, and its test checks the definitions only.

- [ ] 2.1 Write the tests first: four files with the IDs and the text of D2, the line `wishem: product: 4 component types, 0 entities`, and the definition files of a new project equal byte for byte to `sample-product/fixtures/sound-new/model/definitions/`. Show the failing run.
- [ ] 2.2 Write D2 in `new-project.ts` and the fixture. Verify: the tests of 2.1 and each existing test of `workbench-archive` pass, and the four files of a new project load with no problem.
- [ ] 2.3 Write the README text and the changeset (minor of `@thrashplay/wishem-workbench-archive` and `@thrashplay/wishem-sample-product`, and each dependent that `check-change.mjs` names). Verify: build, typecheck, lint, and test of the two packages pass.

## Task 3: The rules of the sound output and its problems

Read: design.md "Context", D3, D4, "Interfaces", "Examples", "Package Impact", "Architecture", "Open work in the same files", "Tests and fixtures"; spec `wishem/sound/sound-output` "The sound output finds sound components by the mark", "The audio bytes of an asset", "The music of the state", "A change of the track", "A sound effect plays at a request", "Two requests of the same sound in one state", "A sound of the past does not play", "A problem names an asset that is not audio"

Files: `nodejs/wishem/sound-web/` (new: `package.json` with `name`, `description`, `type: module`, `exports` of `.` and `./testing`, `private: true`; `src/index.ts`, `src/sound-components.ts`, `src/observe-sound.ts`, `src/observe-sound.test.ts`, `src/sound-problems.ts`, `src/sound-problems.test.ts`, `README.md`); `package.json` of the package also with the devDependency `@thrashplay/wishem-lint-rules: workspace:*`; `sound-web/eslint.config.d/20-wishem-rules.js` and `sound-web/turbo.json` (the lint inputs, as in `renderer-react`); `workbench-archive/package.json` (dependency `@thrashplay/wishem-sound-web: workspace:*`); `nodejs/wishem/CLAUDE.md` ("Packages": the line of `sound-web`); `.repo-kit.yml` (the entry of the package), the root `README.md` (`pnpm update-readme`), `pnpm-lock.yaml`; the files of the package dependency view (render script); `nodejs/wishem/docs/architecture/README.md` (the row of the package view); `.changeset/2140-03-sound-rules.md`
Interfaces: consumes `ComponentTypeDefinition.sound` (Task 1). Produces `observeSound`, `Observation`, `SoundPlan`, `SoundRef`, and `soundProblems` (Task 4, Task 5, and Task 6 use them).

- [ ] 3.1 Make the package: `package.json`, the lint files, and the dependency of `workbench-archive`, then `pnpm install && pnpm sync`, then `pnpm update-readme`. Build `workbench-archive` before its lint (open Bug #1761). Verify: `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm build --filter @thrashplay/wishem-sound-web` passes with an empty `src/index.ts`.
- [ ] 3.2 Write the tests first: each scenario of the eight requirements with hand-made joined states (D4 steps 1–6), and the two problem texts of "Examples" with their problem thing. Show the failing run.
- [ ] 3.3 Write D4 and `soundProblems`. Verify: the tests of 3.2 pass.
- [ ] 3.4 Run the render script of the package dependency view. Write the README of the package (the rules, in STE) and the changeset (minor of `@thrashplay/wishem-sound-web`). Verify: `render.mjs --check` passes; build, typecheck, lint, and test of `sound-web` and `@thrashplay/wishem-docs-check` pass.

## Task 4: The audio engine of the sound output and the fake audio interface

Read: design.md D3, D5, D6, "Interfaces", "Data model", "The flow of a sound", "Failure Modes", "Tests and fixtures"; spec `wishem/sound/sound-output` "Pause, step, and stop", "The gesture of the player", "Bytes that do not play", "The sound output writes nothing", "A sound of the past does not play"

Files: `sound-web`: `src/attach-sound-output.ts`, `src/attach-sound-output.test.ts`, `src/audio-context.ts` (`AudioContextLike`), `src/testing.ts` (`createFakeAudio`, `FAKE_AUDIO_SCRIPT`, `AudioCall`), `src/testing.test.ts`, `src/index.ts`, `package.json` (dev dependencies for the hub test: `@thrashplay/wishem-clock` and others as `workspace:*`), `README.md` (attach, detach, the fake); `.changeset/2140-04-sound-engine.md`
Interfaces: consumes `observeSound` (Task 3). Produces `attachSoundOutput`, `SoundPort`, `SoundOutputOptions`, `createFakeAudio`, and `FAKE_AUDIO_SCRIPT` (Task 5, Task 6, and Task 7 use them).

- [ ] 4.1 Write the tests first, with `createFakeAudio` and a port of a real hub with the `core` store and the clock: music start and loop, a change of the track, the same track, an effect at a tick, pause and resume, a step while paused, a rewind with `hub/rewind`, a replay with the hub option `record`, a refused resume and the gesture, effects before the gesture, a bytes failure with one warning, detach, a second detach, and two constructs with and without the output whose states are equal after each input. A test of `FAKE_AUDIO_SCRIPT` runs the text in a new context of `node:vm` and checks `AudioContext` and `__wishemAudioLog`. Show the failing run.
- [ ] 4.2 Write D5 and D6. Verify: the tests of 4.1 pass, and the console has no line in the tests with no failure.
- [ ] 4.3 Write the README text and the changeset (minor of `@thrashplay/wishem-sound-web`). Verify: build, typecheck, lint, and test of `sound-web` pass.

## Task 5: The stage plays the sound

Read: design.md "Context", D2, D5, D6, D7, D8, D9, "Examples", "UI", "Architecture", "Open work in the same files", "Tests and fixtures", "The test guide"; spec `wishem/workbench/stage` "The stage plays the sound of the product construct"; spec `wishem/sound/sound-output` "A problem names an asset that is not audio", "Pause, step, and stop", "A sound of the past does not play"

Files: `sample-product`: `fixtures/sound/` (model, scripts `Level music` and `Pickup` with their sidecars and generated files, `write-audio.mjs`, `expected-calls.json`, `expected-stage-tail.json`), `fixtures/sound-new/` (the asset file of `theme`, by `write-audio.mjs`), `src/sound-fixture.test.ts`; `workbench-app`: `package.json` (dependency `@thrashplay/wishem-sound-web: workspace:*`), `src/tools/RunTool.tsx`, `src/tools/RunTool.sound.test.tsx`, the page list of the sound problems where `useProblems` gets the view problems, its test, `scripts/e2e-server.ts` (the mode `--sound`, with the fixture `sound` and the WAV files written at the start), `tests/sound-stage.guide.spec.ts`, `tests/sound-by-hand.guide.spec.ts`, `tests/fixtures/sound-wish/expected-calls.json`, `README.md` (the sound of the stage); the files of the package dependency view; `nodejs/wishem/docs/architecture/README.md` (the row of the workbench page, and the component "Sound output" of "Component diagram: the page of the workbench") and its diagram files; `.changeset/2140-05-stage-sound.md`
Interfaces: consumes `attachSoundOutput`, `soundProblems`, `FAKE_AUDIO_SCRIPT` (Task 3, Task 4) and the starter types (Task 2). Produces the fixture `sound` and `expected-calls.json` (Task 6 uses them) and the expected log of the by-hand spec (Task 7 uses it).

- [ ] 5.1 Write the fixture `sound` of D8 and `write-audio.mjs`. Write its test: the three files have the byte lengths of "Examples", and their hashes are the hashes of the model. Verify: the test passes, and the model loads with no problem.
- [ ] 5.2 Write the tests first: `RunTool.sound.test.tsx` (attach at `Running` and `Paused`, detach at `Stopped`, `Failed`, a new port, and unmount), the page list of the sound problems (shown while `play` is stopped), and the two Playwright specs of "Tests and fixtures". Show the failing run of the unit tests and of the two specs.
- [ ] 5.3 Write D7 for the stage and the problems, and the e2e mode `--sound`. Verify: the tests of 5.2 pass; each spec passes 5 times (3 plain, 2 with `under-load.mjs`).
- [ ] 5.4 Write the README text and the changeset (minor of `@thrashplay/wishem-workbench-app` and `@thrashplay/wishem-sample-product`, and each dependent that `check-change.mjs` names). Run the render script. Verify: `render.mjs --check`, build, typecheck, lint, and test of the two packages and of `@thrashplay/wishem-docs-check` pass; the implementer looks at the changed component diagram in each theme (the `diagrams` skill).

## Task 6: The page of a build plays the sound

Read: design.md "Context", D6, D7, D8, D9, "Examples", "Failure Modes", "Architecture", "Tests and fixtures"; spec `wishem/distribution/product-page` "The page of a build plays the sound of the construct"; spec `wishem/sound/sound-output` "The gesture of the player"

Files: `product-build`: `package.json` (dependency `@thrashplay/wishem-sound-web: workspace:*`), `src/page/ProductPage.tsx`, `src/page/ProductPage.test.tsx`, `tests/sound.page.ui.test.ts` (new; the pattern of `tests/start.page.ui.test.ts`), the script `test:ui` (the new file in its list), `README.md` (the sound of the page); the files of the package dependency view; `nodejs/wishem/docs/architecture/README.md` (the row of the product page); `.changeset/2140-06-page-sound.md`
Interfaces: consumes `attachSoundOutput`, `soundProblems`, `FAKE_AUDIO_SCRIPT` (Task 3, Task 4), and the fixture `sound` with `expected-calls.json` (Task 5).

- [ ] 6.1 Write the tests first: `ProductPage.test.tsx` (attach at `linked`, detach at `down` and at unmount, one console warning for each problem text, with `createFakeAudio`), and `tests/sound.page.ui.test.ts` (a build of the fixture with `--paused`, no console error before `Start`, `Start`, the steps R1–R3 of D9 (no `time/advance`; the clock runs), the log equal to `expected-calls.json`). Show the failing run.
- [ ] 6.2 Write D7 for the build. Verify: the tests of 6.1 pass; the UI test passes 5 times (3 plain, 2 with `under-load.mjs`); each existing test of `ProductPage.test.tsx` passes.
- [ ] 6.3 Write the README text and the changeset (minor of `@thrashplay/wishem-product-build`, and each dependent that `check-change.mjs` names). Run the render script. Verify: `render.mjs --check`, build, typecheck, lint, and test of `product-build` and of `@thrashplay/wishem-docs-check` pass.

## Task 7: The same sound by a wish, and the guides

Read: design.md D1, D2, D6, D7, D8, "Tests and fixtures", "The test guide", "Architecture", "Migration Plan"; spec `wishem/workbench/stage` "The stage plays the sound of the product construct"; spec `wishem/agent/tool-server` "addComponentType takes the mark sound"

Files: `workbench-app`: `scripts/e2e-server.ts` (the mode `--sound-wish`: the fixture `sound-new`, the scripted adapter with `tests/fixtures/sound-wish/scripts.json`), `tests/fixtures/sound-wish/scripts.json`, `tests/sound-by-wish.guide.spec.ts`; `docs/designer-guide.md` (a section "Sound": the starter types, by hand, by a wish, the rules of pause, stop, step back, and the gesture, and the copy of the two files for an earlier project), `docs/concepts.md` ("Subsystems": the sound output and the mark), `docs/glossary.md` (the four terms of "Architecture"), `docs/milestones/sound-and-music.md` (new: "The test guide"), `docs/milestones/README.md` (the row); `.changeset/2140-07-sound-by-wish.md`
Interfaces: consumes the fixture `sound-new` (Task 2, Task 5), the expected log of the by-hand spec (Task 5), and `FAKE_AUDIO_SCRIPT` (Task 4).

- [ ] 7.1 Write the spec first: the e2e mode `--sound-wish`, a wish whose scripted script calls `addComponent` (`Music` on `Level`) and `setField` (`track` = `theme`), `Run`, a key, and the log equal to `tests/fixtures/sound-wish/expected-calls.json`. Show the failing run.
- [ ] 7.2 Write the e2e mode. Verify: the spec passes 5 times (3 plain, 2 with `under-load.mjs`), and `sound-by-hand.guide.spec.ts` still passes.
- [ ] 7.3 Write the guides in STE. Verify: `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-docs-check test` passes, and each command of steps 1, 2, and 8 of the test guide runs as written.
- [ ] 7.4 Write the changeset (minor of `@thrashplay/wishem-workbench-app`, and each dependent that `check-change.mjs` names). Verify: build, typecheck, lint, and test of `workbench-app` pass.

## Workflow follow-up

- Run the break-test of `core` (other packages depend on it) and of `sound-web` (a new package that other packages depend on) before the final review.
- Run the test guide, then archive the change after the review. The archive needs the archive of #1448 first (the delta of `wishem/distribution/project`).

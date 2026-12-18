# Tasks

Task 1 and Task 2 can start at once. Task 3 and Task 4 start after the change of #2664 merges: they read `animations` and `floor` of the manifest. One change holds the four tasks, because Task 1 and Task 2 share the fake service and the init flag, and Task 3 and Task 4 share `baseline.ts`.

## Task 1: The open vision of a run

Read: design.md "Context", D1, D2, D3, D4, D11, D12, "Interfaces", "Examples", "Rules of the tests", "The test guide"; specs `wishem/asset-trial/image-trial-run` ("init makes the run folder", "An open vision", "An open vision needs the leak check off"), `wishem/asset-trial/designer-session` ("designer starts the designer agent"), `wishem/asset-trial/image-trial-procedure`, `wishem/asset-trial/image-trial-measures` ("The evaluation of a run", "The compare of runs", "The baseline arm")

Files: `nodejs/wishem/image-trial/src/run.ts`, `nodejs/wishem/image-trial/src/run.test.ts`, `nodejs/wishem/image-trial/src/cli.ts`, `nodejs/wishem/image-trial/src/designer.ts`, `nodejs/wishem/image-trial/src/designer.test.ts`, `nodejs/wishem/image-trial/src/baseline.ts` (only the art text), `nodejs/wishem/image-trial/src/baseline.test.ts`, `nodejs/wishem/image-trial/src/evaluate.ts`, `nodejs/wishem/image-trial/src/evaluate.test.ts`, `nodejs/wishem/image-trial/src/compare.ts`, `nodejs/wishem/image-trial/src/compare.test.ts`, `nodejs/wishem/image-trial/run-config.example.json`, `nodejs/wishem/image-trial/src/examples.test.ts`, `nodejs/wishem/image-trial/README.md`
Interfaces: produces `InitOptions.vision`, `RunFacts.visionSha256`, `readVision`, and `designerPrompt(brief, paths, vision?)`; Task 3 consumes `readVision`

- [x] 1.1 Add tests and show the failing run: in `run.test.ts`, test guide steps 1 and 2, the scenario "A vision inside the copy", and a refused read of the folder of the vision file in `designer-settings.json`; in `designer.test.ts`, test guide step 3 and the scenario "The prompt of a run with a hidden vision"; in `baseline.test.ts`, the scenarios "A baseline of a run with an open vision" and "A vision that is too long"; in `evaluate.test.ts` and `compare.test.ts`, test guide step 6; in `examples.test.ts`, the scenario "The open vision of image trial 2"
- [x] 1.2 Change `run.ts` and `cli.ts` (D1, D2: `--vision`, `private/vision.md`, `visionSha256`, `kit`, the refusal), `designer.ts` (D3), the art text of `baseline.ts` (D4), `evaluate.ts` and `compare.ts` (D11), and `run-config.example.json` (D12); verify each test of `image-trial` passes (`heavy.mjs`)
- [x] 1.3 Change `image-trial/README.md`: `init` with `--vision`, the open vision and the leak check, the prompt of `designer`, the art text of `baseline`, the report line, the part `vision` of `compare`, and the procedure of trial 2; run Prettier on each changed file, and the type check and lint of `image-trial` (`heavy.mjs`)

## Task 2: The fake image service answers the animate and the tileset endpoints

Read: design.md "Context", D6, D7, D8, "Interfaces", "Rules of the tests"

Files: `nodejs/wishem/fake-image-service/src/service.ts`, `nodejs/wishem/fake-image-service/src/check-body.ts` (only when the body checks live there), `nodejs/wishem/fake-image-service/src/service.test.ts`, `nodejs/wishem/fake-image-service/src/index.ts`, `nodejs/wishem/fake-image-service/src/cli.ts` (only when an option needs a bin option), `nodejs/wishem/fake-image-service/README.md`
Interfaces: produces `FAKE_ANIMATE_PATH`, `FAKE_TILESET_PATH`, `FAKE_TILESETS_PATH`, and the options `frames`, `dropTile`, and `jobEnd` for Task 3 and Task 4

- [x] 2.1 Add tests to `service.test.ts` and show the failing run: an animate request gets 202 and a job; the job gives `processing` for the first `job` reads, then `completed` with `frames` pictures (default 4); a tileset request gets 202 with `background_job_id` and `tileset_id`; `GET /v2/tilesets/<id>` gives the 16 patterns in index order with `corners`, and 15 with `dropTile`; `jobEnd` `failed`; the 422 of an animate body with no `action` and of a tileset body with no `upper_description`; a read of an unknown tileset gives 404; each request and read is in `requests()` with no key
- [x] 2.2 Add the paths and options to `service.ts` and export them from `index.ts`; verify each test of `fake-image-service` passes (`heavy.mjs`)
- [x] 2.3 Change `fake-image-service/README.md` (the paths, the options, the answers, the order of the checks); run Prettier on each changed file, and the type check and lint of `fake-image-service` (`heavy.mjs`)

## Task 3: The baseline arm animates each animation

Read: design.md "Context", D5, D6, D8, D9, D10, "Interfaces", "Examples", "The flow of an animation option", "Failure Modes", "Rules of the tests", "The test guide"; spec `wishem/asset-trial/image-trial-measures` ("The baseline arm", "The baseline arm animates each animation", "The action text of an animation", "The baseline arm waits for a background job", "The pick of a unit", "The report names the endpoint of a slot")

Files: `nodejs/wishem/image-trial/src/baseline.ts`, `nodejs/wishem/image-trial/src/baseline.test.ts`, `nodejs/wishem/image-trial/src/baseline.fixture.ts`, `nodejs/wishem/image-trial/README.md`
Interfaces: consumes `readVision` of Task 1, the fake paths and options of Task 2, and `AssetSlots.animations` of #2664; produces `BaselineEndpoint`, `BaselineLine.endpoint`, `BaselinePick.via`, `BaselineOptions.jobWaitMs`, `actionText`, the units of D5, and `requestService` for Task 4

- [x] 3.1 Add tests to `baseline.test.ts` with a manifest of one plain slot and one animation, and show the failing run: the scenarios "An animation of four frames", "An answer with three frames", "The action of the explosion", "A job that fails", "A job that does not end", "The frames come from one option", and "A run with one frame of an animation"; the body of each animate request (D6); a repeated `baseline` that sends only the animate request when `<n>.first.png` exists (test guide step 5); a record line of each request with `endpoint`; the report line with `via animate-with-text-v3`
- [x] 3.2 Change `baseline.ts` (D5, D6, D8, D9, D10: the units, `requestService` with the wait of a job, the animate request, the pick of a unit, `endpoint`, `via`); verify each test of `image-trial` passes (`heavy.mjs`)
- [x] 3.3 Change the section `baseline` of `image-trial/README.md` (the units, the animate request, the jobs, the pick, the record, the report); run Prettier on each changed file, and the type check and lint of `image-trial` (`heavy.mjs`)

## Task 4: The baseline arm makes the floor as one tileset

Read: design.md "Context", D5, D7, D8, D9, D10, "Interfaces", "Failure Modes", "Rules of the tests", "The test guide"; spec `wishem/asset-trial/image-trial-measures` ("The baseline arm", "The baseline arm makes the floor as one tileset", "The baseline arm waits for a background job", "The pick of a unit", "The report names the endpoint of a slot")

Files: `nodejs/wishem/image-trial/src/baseline.ts`, `nodejs/wishem/image-trial/src/baseline.test.ts`, `nodejs/wishem/image-trial/README.md`
Interfaces: consumes the units and `requestService` of Task 3, the fake tileset paths and `dropTile` of Task 2, and `AssetSlots.floor` and `floorSlotAt` of #2664; produces `floorCorners`, `Corners`, and `Terrain`

- [x] 4.1 Add tests and show the failing run: `floorCorners` of a manifest object with the layout of #2664 gives the table of D7, and a slot with two corner patterns throws; in `baseline.test.ts`, the scenarios "The tiles of the floor", "A tileset with a missing tile", "A floor tile size that the service does not take", and "The line of a floor tile"; the body of each tileset request (D7); test guide step 4 with one plain slot, one animation, and the floor
- [x] 4.2 Change `baseline.ts` (D7: the floor unit, the tileset request, the read of the tileset, `floorCorners`, the tile of each slot); verify each test of `image-trial` passes (`heavy.mjs`)
- [x] 4.3 Change the section `baseline` of `image-trial/README.md` (the tileset request, the corners of each floor slot, the second base and patch tiles); run Prettier on each changed file, and the type check and lint of `image-trial` (`heavy.mjs`)

## Workflow follow-up

- Add one changeset for each distinct change: `@thrashplay/wishem-image-trial` minor (an open vision: `init --vision`, the vision in the designer prompt and in the baseline arm), `@thrashplay/wishem-image-trial` minor (the baseline arm uses the animate and the tileset endpoints), and `@thrashplay/wishem-fake-image-service` minor (the animate path, the tileset path, and the read of a tileset).
- The owner step of the test guide is the work of #2671. The lead adds its text as a comment on #2671 and to the PR body.
- Archive the change after the final review.

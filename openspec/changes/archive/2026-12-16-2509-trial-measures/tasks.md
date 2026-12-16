# Tasks

## Task 1: The command log of the driver

Read: design.md "Context", D6, "Rules of the tests"; spec `wishem/asset-trial/designer-driver` requirement "Each command goes to the command log"

Files: `nodejs/wishem/designer-driver/src/session-file.ts`, `nodejs/wishem/designer-driver/src/cli.ts`, `nodejs/wishem/designer-driver/src/cli.test.ts`, `nodejs/wishem/designer-driver/README.md`, `nodejs/wishem/docs/architecture/README.md`
Interfaces: produces `.wishem/driver/commands.jsonl` and `appendCommand`

- [x] 1.1 Write the test of the scenario, of a failed command (its exit code), and of a write that fails; show the failing run
- [x] 1.2 Implement `appendCommand` and the call after each command (D6); verify the tests pass; document the file in the README
- [x] 1.3 Add `commands.jsonl` to the row "Driver session files" of the architecture README and to the long alt text of the container diagram; verify `render.mjs --check` passes

## Task 2: The operator token and the measures

Read: design.md "Context", D1, D2, "Interfaces", "Examples", "Failure Modes", "Rules of the tests"; spec `wishem/asset-trial/trial-gateway` requirement "The operator token of the model command"; spec `wishem/asset-trial/image-trial-measures` requirement "The measures of a run"

Files: `nodejs/wishem/image-trial/src/model-command.ts`, `nodejs/wishem/image-trial/src/model-command.test.ts`, `nodejs/wishem/image-trial/src/measures.ts` (new), `nodejs/wishem/image-trial/src/measures.test.ts` (new), `nodejs/wishem/image-trial/src/cli.ts`, `nodejs/wishem/image-trial/README.md`
Interfaces: consumes `readGatewayRecord`, `readModelRecord`, `runModelCommand`, `readRun` (#2506), the records of #2508, `commands.jsonl` (Task 1); produces `measureRun`, `Measure`, the operator token

- [x] 2.1 Write the tests of the operator token (each scenario, a kept token, a wrong token, no count against `modelCalls`); show the failing run; implement it; verify the tests pass
- [x] 2.2 Write the tests of each scenario of "The measures of a run" and of each source of D1 (also the count of `criteria-refused` lines), with a recorded run folder and copy; show the failing run
- [x] 2.3 Implement `measureRun` and the command `measures`; verify the tests pass; write the README section "measures"

## Task 3: The evaluation and the report

Read: design.md D2, D3, "Interfaces", "Data Model", "Examples", "Failure Modes", "Rules of the tests", "The test guide"; spec `wishem/asset-trial/image-trial-measures` requirement "The evaluation of a run"; spec `wishem/architecture/diagrams` requirement "The entity diagram of the image trial run folder"

Files: `nodejs/wishem/image-trial/src/evaluate.ts` (new), `nodejs/wishem/image-trial/src/sheet.ts` (new), `nodejs/wishem/image-trial/src/evaluate.test.ts` (new), `nodejs/wishem/image-trial/src/cli.ts`, `nodejs/wishem/image-trial/README.md`, `nodejs/wishem/docs/architecture/render.mjs`, `nodejs/wishem/docs/architecture/README.md`, `nodejs/wishem/docs/architecture/entities-trial-run-*.svg`
Interfaces: consumes `finalCheck` (#2508), `measureRun` (Task 2); produces `evaluateRun`

- [x] 3.1 Write the tests of each scenario of the requirement and of a second `evaluate`; check that the report holds no fake criteria and no fake brief text, and that it gives the mark `criteria reachable` of a copy with a wished stage that declares `model: true`; show the failing run
- [x] 3.2 Implement `evaluateRun`, the report, and the sheets; verify the tests pass; write the README section "evaluate"
- [x] 3.3 Add `Evaluation` to the entity diagram; run `render.mjs`; look at the diagram in each theme; verify `render.mjs --check` passes

## Task 4: The compare and the calibration

Read: design.md D4, D5, "Interfaces", "Examples", "Rules of the tests"; spec `wishem/asset-trial/image-trial-measures` requirement "The compare of runs"; spec `wishem/asset-trial/image-trial-measures` requirement "The calibration of the thresholds"

Files: `nodejs/wishem/image-trial/src/compare.ts` (new), `nodejs/wishem/image-trial/src/compare.test.ts` (new), `nodejs/wishem/image-trial/src/calibrate.ts` (new), `nodejs/wishem/image-trial/src/calibrate.test.ts` (new), `nodejs/wishem/image-trial/src/cli.ts`, `nodejs/wishem/image-trial/README.md`
Interfaces: consumes `readRun`, `measureRun`, `loadJudge`; produces `compareRuns`, `calibrate`

- [x] 4.1 Write the tests of each scenario of the two requirements; show the failing run
- [x] 4.2 Implement `compareRuns` and `calibrate` and their commands; verify the tests pass; write the README sections "compare" and "calibrate"

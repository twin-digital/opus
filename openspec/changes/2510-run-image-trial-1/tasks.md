# Tasks

## Task 1: The procedure, the example files, and scan

Read: design.md "Context", D1, D2, D3, D4, "Interfaces", "Examples", "Rules of the tests", "The test guide"; spec `wishem/asset-trial/image-trial-procedure` requirement "The procedure names each step in order"; spec `wishem/asset-trial/image-trial-procedure` requirement "The example configuration holds no private text"; spec `wishem/asset-trial/image-trial-procedure` requirement "The designer agent sees only what it may see"

Files: `nodejs/wishem/image-trial/README.md`, `nodejs/wishem/image-trial/run-config.example.json` (new), `nodejs/wishem/image-trial/designer-settings.example.json` (new), `nodejs/wishem/image-trial/src/scan.ts` (new), `nodejs/wishem/image-trial/src/scan.test.ts` (new), `nodejs/wishem/image-trial/src/examples.test.ts` (new), `nodejs/wishem/image-trial/src/evaluate.ts`, `nodejs/wishem/image-trial/src/cli.ts`, `nodejs/wishem/image-trial/package.json` (`files`)
Interfaces: consumes `initRun` checks (#2506), `evaluateRun` (#2509); produces `scanTranscript`, the command `scan`

- [ ] 1.1 Write the tests of the example files and of `scan` (and the count in the report of `evaluate`); show the failing run
- [ ] 1.2 Write the two example files with no private text; implement `scan` and the line of the report; verify the tests pass
- [ ] 1.3 Write the section "The procedure of a trial" of the README with each step of D2, marked `owner` or `agent`

## Task 2: Pin and calibrate (agent steps and owner steps)

Read: design.md D1, D2, D3

Files: none in the repository (the pin folder, the calibration run, and the pictures are outside it)
Interfaces: none

- [ ] 2.1 Agent: pin `image-trial-1` from `origin/main` after the merge of Task 1; push the tag
- [ ] 2.2 Owner: set the image budget of the calibration (the plan proposes $3)
- [ ] 2.3 Agent: make the calibration pictures through a calibration run (D2 step 2); report the cost
- [ ] 2.4 Owner: approve the calibration pictures
- [ ] 2.5 Agent: run `calibrate`; report the proposed thresholds
- [ ] 2.6 Owner: approve the thresholds

## Task 3: The dry run (agent steps and owner steps)

Read: design.md D2, D3

Files: none in the repository
Interfaces: none

- [ ] 3.1 Agent: prepare the dry run (D2 step 6)
- [ ] 3.2 Owner: approve the start of the dry run
- [ ] 3.3 Agent: run the dry run with the designer agent; then `evaluate`, `measures`, and `scan`; report the outcome and the numbers of the model calls
- [ ] 3.4 Owner: review the dry run; set `modelCalls` for the runs

## Task 4: The three runs (agent steps and owner steps)

Read: design.md D1, D2, D3

Files: none in the repository
Interfaces: none

- [ ] 4.1 Agent: prepare run 1; Owner: approve the start; Agent: run 1, `evaluate`, `measures`, `scan`; Owner: review run 1 and decide what may change
- [ ] 4.2 Agent: prepare run 2; Owner: approve the start; Agent: run 2, `evaluate`, `measures`, `scan`, `compare` with run 1; Owner: review run 2
- [ ] 4.3 Agent: prepare run 3; Owner: approve the start; Agent: run 3, `evaluate`, `measures`, `scan`, `compare` with runs 1 and 2; Owner: review run 3

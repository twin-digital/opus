# Tasks

## Task 1: The procedure, the example files, and scan

Read: design.md "Context", D1, D2, D3, D4, "Interfaces", "Examples", "Rules of the tests", "The test guide"; spec `wishem/asset-trial/image-trial-procedure` requirement "The procedure names each step in order"; spec `wishem/asset-trial/image-trial-procedure` requirement "The example configuration holds no private text"; spec `wishem/asset-trial/image-trial-procedure` requirement "The designer agent sees only what it may see"

Files: `nodejs/wishem/image-trial/README.md`, `nodejs/wishem/image-trial/run-config.example.json` (new), `nodejs/wishem/image-trial/designer-settings.example.json` (new), `nodejs/wishem/image-trial/src/scan.ts` (new), `nodejs/wishem/image-trial/src/scan.test.ts` (new), `nodejs/wishem/image-trial/src/examples.test.ts` (new), `nodejs/wishem/image-trial/src/evaluate.ts`, `nodejs/wishem/image-trial/src/cli.ts`, `nodejs/wishem/image-trial/package.json` (`files`)
Interfaces: consumes `initRun` checks (#2506), `evaluateRun` (#2509); produces `scanTranscript`, the command `scan`

- [ ] 1.1 Write the tests of the example files and of `scan` (and the count in the report of `evaluate`); show the failing run
- [ ] 1.2 Write the two example files with no private text; implement `scan` and the line of the report; verify the tests pass
- [ ] 1.3 Write the section "The procedure of a trial" of the README with each step of D2, marked `owner` or `agent`, and with the size gap of the image service (#2507 Risks): the image service cannot make `player-shot`, `enemy-shot`, `shield-block` 1-3 (a side below 32) or `background` (sides above 400, area above 65,536) at slot size; the Pipeline crops or pads; Wishem has no built-in scale stage, so the designer reaches these slots with a wished stage that scales its input, which the made-in-Wishem check allows; the designer brief does not tell this, and the reviewer records the designer's way as a finding of the trial

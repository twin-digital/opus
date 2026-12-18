# Tasks

## Task 1: The lines gate

Read: design.md "Context", D1 to D4, "Interfaces"; spec `wishem/asset-trial/image-trial-submit` requirement "The lines gate"; spec `wishem/asset-trial/image-trial-submit` requirement "The final check"

Files: `nodejs/wishem/image-pipeline/stages/image-checks.ts`, `nodejs/wishem/image-pipeline/src/node.ts`, `nodejs/wishem/image-pipeline/src/image-lines.test.ts` (new), `nodejs/wishem/image-pipeline/README.md`, `nodejs/wishem/image-trial/src/final-check.ts`, `nodejs/wishem/image-trial/run-config.example.json`, `nodejs/wishem/image-trial/README.md`, `nodejs/wishem/image-trial/src/final-check.test.ts`, and the other tests of `nodejs/wishem/image-trial/src` that hold the gate set
Interfaces: produces `lines`, `linesFrames`, `LinesSettings` (`./node`)

- [x] 1.1 Write the tests of each scenario of "The lines gate" with synthetic pictures
- [x] 1.2 Implement the checks `lines` and `linesFrames`
- [x] 1.3 Add the gate to `final-check.ts`, the example configuration, the READMEs, and the fixtures

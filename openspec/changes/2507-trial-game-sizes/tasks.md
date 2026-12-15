# Tasks

## Task 1: The fixture game at the new sizes

Read: design.md "Context", D1, D2, D3, "Rules of the tests", "The test guide"; spec `wishem/asset-trial/trial-game` requirement "The slots of the fixture game"; spec `wishem/asset-trial/trial-game` requirement "The formation fits the stage"; spec `wishem/asset-trial/trial-game` requirement "The kept play-tests pass at the new sizes"

Files: `nodejs/wishem/trial-game/project/asset-slots.json`, `nodejs/wishem/trial-game/project/product/scripts/rules.ts`, `nodejs/wishem/trial-game/project/product/model/state.json`, `nodejs/wishem/trial-game/project/product/model/asset-files.json`, `nodejs/wishem/trial-game/project/product/model/assets/*.png`, `nodejs/wishem/trial-game/project/product/tests/*.playtest.json`, `nodejs/wishem/trial-game/src/*.test.ts`, `nodejs/wishem/trial-game/README.md`, `nodejs/wishem/art-judge/src/inputs.test.ts` and each other test of `art-judge` that reads the fixture manifest
Interfaces: produces the slot sizes that #2508 and #2510 read from the manifest

- [ ] 1.1 Change the expected sizes in `asset-slots.test.ts` and add a test that no enemy leaves the stage at an edge; show the failing run
- [ ] 1.2 Change the manifest, `rules.ts` (D1), the model, and the placeholders (D2); show the play-tests that fail at the new sizes
- [ ] 1.3 Correct the numbers of each failing play-test (D3); verify all tests of `trial-game` pass
- [ ] 1.4 Correct the tests of `art-judge` that read the fixture manifest; verify they pass
- [ ] 1.5 Change the sizes and the stage in the README tables

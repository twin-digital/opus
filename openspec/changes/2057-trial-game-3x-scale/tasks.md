# Tasks

## Task 1: The manifest and the placeholder art

Read: D5, D3, "Package Impact"

Files: `nodejs/wishem/trial-game/project/asset-slots.json`, `nodejs/wishem/trial-game/project/product/model/assets/*.png`, `nodejs/wishem/trial-game/project/product/model/state.json` (the hashes of the assets only), `nodejs/wishem/trial-game/src/asset-slots.test.ts`, `nodejs/wishem/trial-game/README.md` (section "The art slots"), `.changeset/`

Interfaces: produces the slot sizes and the new hashes that Task 2 and Task 3 read.

- [ ] 1.1 Change the expected sizes in `src/asset-slots.test.ts` to the new sizes: 48 x 48 for `player-ship`, `enemy-a`, `enemy-b`, `enemy-c`, and `explosion`; 4 x 16 for `player-shot`; 8 x 16 for `enemy-shot`; 16 x 16 for `shield-block`; 24 x 24 for `lives-icon`; 448 x 512 for `background`. Run the test. Verify that it fails on the sizes.
- [ ] 1.2 Write the new sizes in `asset-slots.json`. Write the ten PNG files and the hashes in `state.json` (D5, D3). Verify that `src/asset-slots.test.ts` and `src/art-swap.test.ts` pass.
- [ ] 1.3 Update the table and the text of the section "The art slots" of `README.md` for the new sizes.
- [ ] 1.4 Add a changeset for `@thrashplay/wishem-trial-game` (minor), as in "Package Impact".

## Task 2: The game at the new scale

Read: D1, D2, D3, D4, D6

Files: `nodejs/wishem/trial-game/project/product/scripts/rules.ts`, `nodejs/wishem/trial-game/project/product/views/react/*.tsx`, `nodejs/wishem/trial-game/project/product/model/state.json` (the start places only), `nodejs/wishem/trial-game/project/product/tests/*.playtest.json`, `nodejs/wishem/trial-game/src/views.test.ts`, `nodejs/wishem/trial-game/README.md` (section "The game"), `nodejs/wishem/trial-game/project/README.txt`

Interfaces: consumes the slot sizes of Task 1.

- [ ] 2.1 Change `src/views.test.ts` for D1 and D4: `SCALE` 1, the new places (the player at 200, 448; the first enemy at 32, 48; the first shield block at 76, 376), the new slot sizes, and the lives icons at 408 and 376. Change the numbers of the nine kept play-tests (D6). Run the tests. Verify that they fail.
- [ ] 2.2 Change `rules.ts` (D2), `picture.tsx` and `Game.tsx` (D1, D4), and each other view (D4). Change the start places in `state.json` (D3). Verify that `src/play-tests.test.ts`, `src/views.test.ts`, and `src/input-map.test.ts` pass, and that each comment gives the new sizes.
- [ ] 2.3 Update the section "The game" of `README.md` (the stage size, one screen pixel for each pixel of the art, the speeds, the formation steps) and each number of `project/README.txt`. Verify with `grep -n -E "224|256|2 by 2" nodejs/wishem/trial-game/README.md nodejs/wishem/trial-game/project/README.txt` that no old number stays.
- [ ] 2.4 Run all tests of `@thrashplay/wishem-trial-game`, also `src/fresh-copy.test.ts`. Verify that they pass.

## Task 3: The art judge and the trial game

Read: D7, "Package Impact", test guide

Files: `nodejs/wishem/art-judge/fixtures/asset-slots.json`, `nodejs/wishem/art-judge/src/inputs.test.ts`, `nodejs/wishem/art-judge/src/sheet.ts`, `nodejs/wishem/art-judge/src/sheet.test.ts`, `nodejs/wishem/art-judge/src/cli.test.ts`, the other tests of `nodejs/wishem/art-judge/src/` that name a fixture size, `nodejs/wishem/art-judge/README.md` (section "Judge the trial game"), `.changeset/`

Interfaces: consumes the manifest and the PNG files of Task 1.

- [ ] 3.1 Change `src/inputs.test.ts` to expect the new sizes. Run it. Verify that it fails.
- [ ] 3.2 Copy the trial manifest to `fixtures/asset-slots.json`. Run all tests of `@thrashplay/wishem-art-judge`. Correct each expectation that comes from a fixture size (D7). Verify that all tests pass, and that no file of `src/` other than tests and `sheet.ts` changes. Change the factor of `sheet.ts` and `src/sheet.test.ts` as in D7. Measure the time of `src/cli.test.ts` and `src/cli.health.test.ts` before and after the fixture change. Each wait stays at least 3 times the measured time of its step and less than its test timeout; raise a limit that does not. Run the two files 5 times after the change; each run passes.
- [ ] 3.3 Run steps 1, 2, and 4 of the test guide. Verify that `result.json` gives each slot a `size` equal to its `expected` size.
- [ ] 3.3a Add a test 'measures the placeholder set of the trial game' in `nodejs/wishem/art-judge/src/cli.test.ts`. It expects that `fixtures/asset-slots.json` equals `../trial-game/project/asset-slots.json` byte for byte. It runs `measure --set ../trial-game/project/product/model/assets --manifest fixtures/asset-slots.json --brief fixtures/brief.json --out <temp>` with the `run` helper and `SHORT` (wait 8 s, timeout 10 s: at least 3 times the measured time; measure the time first and raise both if the measured time is above 2.6 s). It expects exit 0, the first line `floors fail (palette: 10 slots) · H ...`, and in `result.json` each slot `size` equal to its `expected`. The temp folder is removed in `afterAll`, on a pass and on a failure. Run the file 5 times; each run passes. Show a failing run first (for example with one expected size changed).
- [ ] 3.4 Run each command of steps 1 to 5 of "Judge the trial game" of `README.md` on a fresh copy, and write each new output line in the guide.
- [ ] 3.5 Add a changeset for `@thrashplay/wishem-art-judge` (patch), as in "Package Impact".

# Tasks

All paths are under `nodejs/wishem/` unless they start with `openspec/` or `.changeset/`. Run each test, type check, and lint command through `node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>` from the root of the worktree.

## Task 1: The file table gives a path to each value

Read: design.md "Context", D1, "Interfaces", "Failure Modes"; spec `wishem/host-nodejs/byte-storage` "Each bytes value of an asset has an asset file", "The name of an asset file is unique and stays", "The map of the asset files ties each file to its values", "Two entries of the map have different paths", "The write order of the asset files", "A value with no map entry is found by its hash"

Files: `host-nodejs/src/asset-files.ts`, `host-nodejs/src/asset-files.test.ts`
Interfaces: produces `AssetPlan.paths` keyed by the value key (design "Interfaces"), and one entry path for each value

- [x] 1.1 Write the failing unit tests of `createFileTable().plan` in `asset-files.test.ts`: two values of `H1` with the name `Iron Ring` get `assets/iron-ring.png` and `assets/iron-ring-2.png` and two writes; a value that gets the hash of a different value keeps its path, gets one write, and the other path gets no write and no removal; a new hash keeps the path also when a different value holds the old hash; a new media type changes only the extension; a map with one path in two entries gives the path to the first value in model order and another path to the second; with no map, two values of `H1` and the files `a.png` and `b.png` of `H1` take one file each, in model order; a removal removes only the path that no entry names; a rewind gives the value its old path, with a history where the old path is not the path of rule (b): two values of `H1` at `assets/ring.png` and `assets/b-art.png` (renamed in the map), the second value is removed, then it comes back, and its path is `assets/b-art.png` (rule (b) would give `assets/ring-2.png`); `groupPaths` of two entries of one asset with two paths gives both paths. Replace the test "gives one path and two entries to two values with the same hash". Verify that the new tests fail with `pnpm --filter @thrashplay/wishem-host-nodejs exec vitest run src/asset-files.test.ts`.
- [x] 1.2 Implement D1 in `plan` and `commit`. Verify that `asset-files.test.ts` passes, and run `src/model-folder-storage.assets.test.ts`, `src/start-construct.asset-files.test.ts`, and `src/start-construct.bytes.test.ts`. List each test of these files that fails only because it expects a shared file; Task 2 and Task 4 replace them. Do not change those tests in this task.
- [x] 1.3 Verify `pnpm --filter @thrashplay/wishem-host-nodejs typecheck` and `lint` pass.

## Task 2: The start keeps each file of a hash

Read: design.md "Context", D2, D3; spec `wishem/host-nodejs/byte-storage` "At the start, state.json is the truth", "A missing asset file is written again from the hidden store", "The content of a part of the asset files", "The part of the asset files follows the map", "A removed asset file is written again", "A moved asset file is found by its hash", "A value with no map entry is found by its hash", "Two asset files with the same bytes", "A map with one path in two entries"

Files: `host-nodejs/src/model-bytes.ts`, `host-nodejs/src/model-bytes.test.ts`, `host-nodejs/src/start-construct.bytes.test.ts`, `host-nodejs/src/start-construct.asset-files.test.ts`
Interfaces: consumes the plan of Task 1; `ModelBytes` gets `held` (design.md "Interfaces")

- [x] 2.1 Write the failing tests: in `model-bytes.test.ts`, no map with two values of `H1` and the files `a.png` and `b.png` claims both files; a missing entry whose hash the file of a different entry holds is a restore and claims no file of the other entry (replace "uses the file of an entry of another value for a missing file of the map"); a missing entry with an unnamed file of its hash gives `map` with the path of that file. In `start-construct.bytes.test.ts`: scenario "Two values with the same hash" of "At the start, state.json is the truth" (a second file after the first write job; replace "shares one file between two values with the same hash"); scenario "Two asset files with the same bytes" (both files stay; replace "removes the second asset file of two files with the same bytes"); scenario "A map with one path in two entries". In `start-construct.asset-files.test.ts`, replace "gets a new path for the asset that cannot keep a shared file" with the scenario "A new version that cannot keep the shared file" (new text) of "The part of the asset files follows the map": two assets hold `H1` in `assets/ring.png` and `assets/ring-2.png`, the second gets a PNG that `put` got with no name, and the part maps the first asset to `["assets/ring.png"]` and the second to `["assets/ring-2.png"]`. In the same file, add the scenario "Two values of one asset with the same hash" of "The content of a part of the asset files" (the list holds two paths). Add a test of the order of D3: two values and one unnamed file of `H1`, where one value has a missing entry and one has no entry, give the file to the missing entry. Verify that each new test fails.
- [x] 2.2 Implement D2 and D3 in `readModelBytes`. Verify that the tests of 2.1 and each other test of `model-bytes.test.ts`, `start-construct.bytes.test.ts`, `start-construct.asset-files.test.ts`, and `read-model-folder.test.ts` pass.
- [x] 2.3 Verify `pnpm --filter @thrashplay/wishem-host-nodejs typecheck` and `lint` pass.

## Task 3: A save changes only the values of its file

Read: design.md D4; spec `wishem/host-nodejs/byte-storage` "A save of an asset file changes only the values of that file"

Files: `host-nodejs/src/model-folder-storage.ts` (the function `scan`), `host-nodejs/src/model-folder-storage.watch-assets.test.ts`
Interfaces: consumes `FileTable.pathOf`

- [x] 3.1 Replace the test "sends one set-field for each value of a shared file" with the scenario "A save of one of two equal files": two assets of `H1` in two files, a save of the second file with `H2` gives one `product-bytes/add` and one `product/set-field` for the value of that file, the other value keeps `H1`, and its file does not change. Verify that it fails.
- [x] 3.2 Implement D4. Verify that `model-folder-storage.watch-assets.test.ts`, `model-folder-storage.asset-races.test.ts`, and `model-folder-storage.races.test.ts` pass.
- [x] 3.3 Verify `pnpm --filter @thrashplay/wishem-host-nodejs typecheck` and `lint` pass.

## Task 4: The tests of the issue in the storage subsystem

Read: design.md D1, "The test guide"; spec `wishem/host-nodejs/byte-storage` "A copy of a picture to a different asset", "A second asset with the same bytes", "A removed asset with the hash of a different asset"; spec `wishem/workbench/import` "The same file two times"

Files: `host-nodejs/src/model-folder-storage.assets.test.ts`
Interfaces: consumes Tasks 1 to 3

- [x] 4.1 Add the tests: "copies the picture of asset A to asset B" (B keeps `assets/shield-block-3.png` with the bytes of A, the bytes of `assets/shield-block.png` do not change, and no `-2` file is in `assets/`); "two imports with equal bytes give two files" (`put` with the name `Iron Ring` two times with equal bytes and two `add-asset` inputs give `assets/iron-ring.png` and `assets/iron-ring-2.png` with equal bytes); "removes only the file of the removed asset" of two assets with equal bytes. Replace "writes no new file for a second asset with the same hash, and two entries with one path". To see each new test fail, put the old file table in place with `git show origin/main:nodejs/wishem/host-nodejs/src/asset-files.ts > nodejs/wishem/host-nodejs/src/asset-files.ts`, run the tests, keep the failing lines for the report, and then restore the file with `git checkout -- nodejs/wishem/host-nodejs/src/asset-files.ts`. Each wait of a test has its own limit of at least 3 times its expected time and less than the test timeout, and `afterEach` stops each construct and watch. Verify that each new test passes, 3 times plain and 2 times under load.
- [x] 4.2 Verify that each test file of `host-nodejs/src` passes with `pnpm --filter @thrashplay/wishem-host-nodejs test` (divide it by file when it takes more than 150 seconds).

## Task 5: The docs and the entity diagram

Read: design.md D5, "Data Model"; spec `wishem/architecture/diagrams` "An asset file holds the current bytes of a value"; spec `wishem/host-nodejs/byte-storage` "Each bytes value of an asset has an asset file"

Files: `docs/concepts.md`, `docs/architecture/README.md`, `docs/architecture/render.mjs`, `docs/architecture/entities-model-folder-light.svg`, `docs/architecture/entities-model-folder-dark.svg`, `docs/designer-guide.md`, `docs/glossary.md`, `command/README.md`, `agent/guide/assets.md`, `host-nodejs/README.md`
Interfaces: none

- [x] 5.1 Change the link from `FieldValue` to `AssetFile` in `render.mjs` to the mark `one` at `FieldValue`. Run `node nodejs/wishem/docs/architecture/render.mjs`, then `node nodejs/wishem/docs/architecture/render.mjs --check`. Look at both SVG files, per the `diagrams` skill.
- [x] 5.2 Change the text of D5 in `concepts.md`, `glossary.md` ("Asset file" and "Asset file map"), `architecture/README.md`, `designer-guide.md`, `command/README.md`, `agent/guide/assets.md` (the text of `name`), and `host-nodejs/README.md` (the asset file list, the watch, and the start steps). Use ASD-STE100. Verify with `grep -n "share one file\|uses that file\|holds the old hash\|one hash\|for each hash\|no new asset file"` that each remaining hit is about byte files only.
- [x] 5.3 Verify that the tests of `@thrashplay/wishem-docs-check` pass.

## Task 6: The UI guide test of the import

Read: design.md "The test guide"; spec `wishem/workbench/import` "The same file two times"

Files: `workbench-app/tests/import-files.guide.spec.ts`
Interfaces: consumes Tasks 1 to 4

- [x] 6.1 Change step 5 of `import-files.guide.spec.ts` (the loop of two rounds, around line 53): after round 1 the test expects `[file]`, and after round 2 it expects `[file, \`button-${STAMP}-2.png\`]`. Change the comment to "Each import has its own asset file." Keep the margin rule: each wait has its own limit of at least 3 times its expected time, below the test timeout, and no process stays after a pass or a failure. Show the failure with the old file table (as in 4.1), and restore it. Run the spec 5 times: 3 plain with `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm --filter @thrashplay/wishem-workbench-app test:ui -- tests/import-files.guide.spec.ts`, and 2 under load with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node nodejs/wishem/docs/flow-scripts/under-load.mjs pnpm --filter @thrashplay/wishem-workbench-app test:ui -- tests/import-files.guide.spec.ts`. The report gives the 5 result lines.

## Workflow follow-up

- Add the changesets: `host-nodejs` minor (one file for each value), `host-nodejs` patch (a save changes one value), a patch for each dependent package, and an `agent` and `command` patch (docs).
- Archive the change after the final review.

# Tasks

Each implementer writes each test before its code and shows the failing run. Run each build, lint, type check, and test with `node nodejs/wishem/docs/flow-scripts/heavy.mjs`, with a turbo filter for the packages of the task. Use no port from 4771 to 4773. Commit and push with `--no-verify`.

Order: Task 1, 2, 3, 4, 5. Task 3 and Task 4 need Task 2. Task 5 runs last, after Task 4. The owner permits Godot in Docker for Task 5 only (#1478). The GDScript tests and step 7 of the test guide run in Docker. No other task runs Godot.

## Task 1: The patch functions and their examples

Read: design.md "Context", D2, D3, D4, D7, "Tests and fixtures"; spec `wishem/hub/link` "A patch holds the changes of one part", "The keys and the indexes of a patch", "A remote port keeps each object that a message did not change", "A remote port closes the connection for a patch that it cannot apply", "The document of the protocol gives the patch"

Files: `hub`: `src/link/patch.ts` (new), `src/link/patch.test.ts` (new), `src/link/examples.ts` (`patchExamples`, `malformedPatches`), `src/link/examples.test.ts`, `LINK.md` (the new section "A patch" with each example), `package.json` only through `pnpm sync` when the subpath `link/patch` needs it; `.changeset/1447-01-link-patch.md`
Interfaces: produces `Patch`, `diffValue`, `applyPatch`, `PatchError`, `patchExamples`, and `malformedPatches` (Task 2 and Task 3 use them).

- [x] 1.1 Write `patch.test.ts` first: each scenario of "A patch holds the changes of one part" and of "The keys and the indexes of a patch", each malformed case of "A remote port closes the connection for a patch that it cannot apply" as a `PatchError`, the identity and the frozen values of "A remote port keeps each object that a message did not change", each rule of D3 for `diffValue`, the key `__proto__`, and the round trip of 2,000 seeded random pairs. Show the failing run.
- [x] 1.2 Write `patch.ts` (D2, D3, D4). Remove rule 3 of D3 for a moment, show that the test of the key order fails, and restore it.
- [x] 1.3 Add `patchExamples` and `malformedPatches` to `examples.ts` (D7), and the section "A patch" to `LINK.md`. Extend `examples.test.ts` so that each JSON block of the section is one of the examples, and the scenario "The examples of a patch" passes.
- [x] 1.4 Add the changeset (minor of `@thrashplay/wishem-hub`). Run build, typecheck, lint, and test of `@thrashplay/wishem-hub`. The test `no-node-types.test.ts` still passes.

## Task 2: Version 2 in hub

Read: design.md "Context", D1, D3, D4, D5, D7, "Failure Modes", "Examples", "Tests and fixtures"; spec `wishem/hub/link` "The client starts a link with a hello message", "The hub side refuses a hello that it cannot serve", "The hub side supports only version 2", "An applied message holds the input and the parts that changed", "A remote port reports the end of its link", "The protocol has a document for a client in a different language", "The state of a remote port has the JSON text of the state of the hub", "A remote port keeps each object that a message did not change", "A remote port closes the connection for a patch that it cannot apply"

Files: `hub`: `src/link/messages.ts`, `src/link/messages.test.ts`, `src/link/serve-link.ts`, `src/link/open-link.ts`, `src/link/serve-link.patch.test.ts` (new), each test of `src/` that holds a version or an `applied` message, `src/link/examples.ts`, `src/index.ts`, `LINK.md` (each message and each text of version 1), `README.md`; `.changeset/1447-02-link-version-2.md`
Interfaces: consumes Task 1. Produces the protocol of version 2 (Task 3, 4, and 5 use it).

- [x] 2.1 Write the tests first, and show the failing run: `messages.test.ts` (an `applied` message needs `parts` and `patches`), `serve-link.patch.test.ts` (each scenario of the modified and the added requirements of the delta spec, with "1,000 random inputs" as "Tests and fixtures" says), the refusal of version 1 with its text, and "A hub side with the old protocol".
- [x] 2.2 Change `messages.ts` (D1, D5), `serve-link.ts` (D3), and `open-link.ts` (D4). Correct each test of `hub` that holds version 1 or a whole part.
- [x] 2.3 Add the changeset (minor of `@thrashplay/wishem-hub`). Run build, typecheck, lint, and test of `@thrashplay/wishem-hub`.

## Task 3: Each client and document of the repository uses version 2

Read: design.md "Context", D1, D5, "Examples", "Package Impact", "Tests and fixtures", "The test guide", "Open work in the same files"; spec `wishem/hub/link` "The client starts a link with a hello message", "The hub side refuses a hello that it cannot serve", "The hub side supports only version 2", "An applied message holds the input and the parts that changed"

Files: `docs/milestones/a1-construct/raw-link.mjs`; `docs/milestones/a1-construct.md`, `a2-time.md`, `a5-renderers.md`, `w2-scripts.md`, `w3-component-references.md` (each `hello` and each `applied` line that they show); `docs/concepts.md` (the line "it sends the parts that changed"); `docs/architecture/README.md` (the line "the process sends each changed part"); each raw `hello` and each `applied` message with `parts` in the tests of `host-nodejs`, `construct-manager`, `three-renderers`, `product-build`, `workbench-app` (`tests/import-support.ts`, `src/test/start-bytes-guide.ts`, and the unit tests), `command` (`src/test/bytes-guide.ts`), `core`, `agent`, and `update`; `three-renderers/src/sample-construct.test.ts` (the two tests of the guide); `.changeset/1447-03-link-clients.md`
Interfaces: consumes Task 2.

- [ ] 3.1 Find each raw client and each literal message in `nodejs/wishem` (`grep -rn "protocol: 1\|\"protocol\": 1\|\"protocol\":1\|protocol version 1\|t: 'applied'"`), and correct each one, except the GDScript files (Task 5). Change `raw-link.mjs`, the milestone guides, `concepts.md`, and the architecture text. Report the list of the files that the search gave and what you did with each.
- [ ] 3.2 Add the two tests of the guide to `three-renderers/src/sample-construct.test.ts` (steps 2 and 3 of the test guide, with a real WebSocket, a port that the system selects, and a limit for each wait). Run each of the two 5 times (3 plain, 2 with `under-load.mjs`) and report the result lines.
- [ ] 3.3 Add the changeset: a patch of each dependent of `hub` that the change touches or that the changeset rule needs ("Package Impact"). Run build, typecheck, lint, and test of the dependents of `hub`, in parts that each end in less than 150 seconds (one package for each command where necessary). Run no test of `@thrashplay/wishem-renderer-godot` (Task 5).

## Task 4: The package bench with the model of the full size and the size tests

Read: design.md "The measurement before the change", D8, "The plan set", "Package Impact", "Tests and fixtures", "The test guide"; spec `wishem/bench/full-size-model` (all); spec `wishem/hub/link` "The state of a remote port has the JSON text of the state of the hub"

Files: `nodejs/wishem/bench/` (new): `package.json` (`name`, `description`, `private`, `type`, `exports` with `source`), `README.md`, `src/index.ts`, `src/full-size.ts`, `src/full-size.test.ts`, `src/link-size.ts`, `src/link-size.test.ts`, `scripts/link-size.ts` (the package script `link-size`), `src/link-state.test.ts`, and the files that `pnpm sync` writes; `.repo-kit.yml` (only when the package needs an entry); the root `README.md` through `pnpm update-readme`; `pnpm-lock.yaml`; `nodejs/wishem/bench/eslint.config.d/20-wishem-rules.js`, `nodejs/wishem/bench/turbo.json` (the lint inputs), and the development dependency `@thrashplay/wishem-lint-rules`, as each Wishem package has; `docs-check/src/wishem-dependencies.test.ts` (the exception for `@thrashplay/wishem-bench`, in the same list as the exception for `@thrashplay/wishem-lint-rules`); `docs-check/package.json` (the development dependency `@thrashplay/wishem-bench`); `docs/architecture/render.mjs` (`packageLayers`: `bench` in "Checks and releases"); `docs/architecture/README.md` (the row of the package table); `workbench-archive/README.md` (the text "except `docs-check`"); `nodejs/wishem/CLAUDE.md` (the package list and the text "except `docs-check`"); `docs/architecture/` (the package dependency view and the text, through `node nodejs/wishem/docs/architecture/render.mjs`); `.changeset/1447-04-bench.md`
Interfaces: produces `fullSizeModel`, `moverScript`, and the IDs of the model (#1441 uses them).

- [ ] 4.1 Make the package: `package.json` with the lint files, then `pnpm install` and `pnpm sync`. Write `full-size.test.ts` first (each requirement of the spec except the last one), show the failing run, then write `full-size.ts`.
- [ ] 4.2 Write `link-size.test.ts`, `link-size.ts`, and the script `link-size` (the requirement "The link message of a tick of the full size is small": 9 movers and 3 fields, at 50, 33, and 16 ms, each of 101 ticks and a tick after an `update/send` with the name `ping`, one output line of the script for each case with the largest message) and `link-state.test.ts` ("Tests and fixtures"). In `hub/src/link/serve-link.ts`, send each part whole for a moment, show that the two size tests fail, and restore the file. When a message of 3 fields is not below 1,000 bytes, stop and report the number. The lead agent asks the owner.
- [ ] 4.3 Write the table of the results in `bench/README.md`: the numbers of "The measurement before the change" and the numbers of this run for each case. Say in the report whether each number is below its limit.
- [ ] 4.4 Add the exception, the layer, the development dependency, and the two texts of "Files". Run `node nodejs/wishem/docs/architecture/render.mjs` and look at the rendered package dependency view in each theme, per the `diagrams` skill. `render.mjs --check` passes. Add the package to the list of `nodejs/wishem/CLAUDE.md` and to the architecture text. Run `pnpm update-readme`.
- [ ] 4.5 Add the changeset (minor of `@thrashplay/wishem-bench`; patch of `@thrashplay/wishem-docs-check` and `@thrashplay/wishem`). Run build, typecheck, lint, and test of `@thrashplay/wishem-bench` and `@thrashplay/wishem-docs-check`.

## Task 5: The Godot remote port uses version 2

Read: design.md "Context", D2, D4, D6, D7, "Failure Modes", "Tests and fixtures", "The test guide", "Open work in the same files"; spec `wishem/renderer-godot/remote-port` (all); spec `wishem/hub/link` "A patch holds the changes of one part", "The keys and the indexes of a patch", "A remote port closes the connection for a patch that it cannot apply"

Files: `renderer-godot`: `godot/wishem/link_messages.gd`, `godot/wishem/link_patch.gd` (new), `godot/wishem/link_client.gd`, `godot/tests/test_link_patch.gd` (new), `godot/tests/test_link_client.gd`, `godot/tests/test_link_messages.gd`, `godot/tests/test_remote_port.gd`, `godot/tests/test_main.gd` (its GDScript literal `applied()` needs `patches`), `godot/tests/fake_socket.gd`, `godot/tests/fixtures/` (written by `scripts/link-examples.ts`), `scripts/link-examples.ts`, `README.md`; `.changeset/1447-05-godot-version-2.md`
Interfaces: consumes `patchExamples` and `malformedPatches` of Task 1 and the hub side of Task 2.

- [ ] 5.1 Change `scripts/link-examples.ts` so that it also writes the patch examples, and run it. Write `test_link_patch.gd` and the new cases of `test_link_client.gd` first (each scenario of the delta spec), and show the failing run of the GDScript tests in Docker.
- [ ] 5.2 Write `link_patch.gd`, and change `link_messages.gd` and `link_client.gd` (D6). `link_patch.gd` and `link_client.gd` check each case of the list of D4. A patch changes no dictionary and no array that a reader holds: a test keeps the old part and compares it after the patch.
- [ ] 5.3 Run `test:ui` of `@thrashplay/wishem-renderer-godot` (step 7 of the test guide). Run each new or changed test with real processes 5 times (3 plain, 2 with `under-load.mjs`) and report the result lines. Report a failure that has the signature of #1426 or #1305, and do not correct it.
- [ ] 5.4 Update the README. Add the changeset (minor of `@thrashplay/wishem-renderer-godot`). Run build, typecheck, lint, and test of the package.

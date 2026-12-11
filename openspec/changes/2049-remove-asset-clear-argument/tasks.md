# Tasks

## Task 1: The tool removeAsset takes clear

Read: design.md "Context", D1, D2, "Interfaces", "Rules of the tests"; spec `wishem/agent/tool-server` requirement "removeAsset can clear the uses of an asset"

Files: `agent`: `src/tools/schemas.ts`, `src/tools/assets.ts`, `src/mcp.ts`, `README.md`, `src/tools/assets.test.ts`, `src/tool-server.test.ts`; `.changeset/2049-01-agent-remove-asset-clear.md`
Interfaces: consumes `storeInputs(id).removeAsset(asset, options?)` of `@thrashplay/wishem-core`; produces `removeAssetSchema` with `clear?: boolean`

- [ ] 1.1 In `describe('removeAsset')` of `src/tools/assets.test.ts`, write the tests first: "A removal with clear of a used asset" (`USED`, which `HOLDER_ENTITY` names; add an `asset-list` use when the fixture model has a field for it, or extend the model in the test), "A removal with no clear" (the payload of the `remove-asset` input equals `{ asset }` and has no key `clear`), "A removal with clear false of a used asset", and "A rewind restores the cleared uses" (after the removal with `clear: true`, rewind to the sequence number before the input; the asset `ring` and the field of `hero` that names `ring` are back, and the values differ from the current values). Show the failing run, then write D1. Verify that the tests pass.
- [ ] 1.2 Write the test of "A clear that is not a boolean" in `src/tool-server.test.ts`: call `removeAsset` through the MCP client with `clear: "yes"`; expect `isError` true, the text names `clear`, and `fixture.hub.record()` has no new input. Use the form of `describe('arguments that the schema refuses')` of `src/tools/change.test.ts`. In `src/tool-server.test.ts`, extend `it('name the asset-list field in addField, addComponentType, and removeAsset')` or add a test for "The description names clear" (the description names `clear`; the input schema has the property `clear` of the type `boolean`, not in `required`). Show the failing run, then write D2 in `src/mcp.ts`. Verify that the existing matches `item of a list` and `candidate of an item` still pass.
- [ ] 1.3 Change the README row of `removeAsset` to `` `asset`, `clear?` ``. Run Prettier on the changed files.
- [ ] 1.4 Add the changeset (minor of `@thrashplay/wishem-agent`: the tool `removeAsset` takes `clear` and clears each use of the asset before the removal). Run build, typecheck, lint, and test with the filter `...@thrashplay/wishem-agent`, each in a slot.

## Task 2: The guide and the system prompt name clear

Read: design.md D3, "Rules of the tests"; spec `wishem/agent/guide` requirement "The guide and the system prompt give the removal of a used asset"

Files: `agent`: `guide/assets.md`, `guide/model-contract.md`, `prompt/system.md`, `src/guide-topics.test.ts`, `src/system-prompt.test.ts`; `.changeset/2049-02-agent-guide-remove-asset-clear.md`

- [ ] 2.1 In `src/guide-topics.test.ts`, write the test of "The topic assets names clear": the topic has the section `Remove an asset`, which names `clear: true`, an `asset` value, an `asset-list` item, and `candidate`. In `src/system-prompt.test.ts`, write the test of "The system prompt names clear": the line of `removeAsset` names `clear: true`. Show the failing run, then write the text of D3. Verify that the tests pass and that each other test of the guide and of the system prompt passes (for example, the JSON example of the topic `assets` and the tool list of the system prompt).
- [ ] 2.2 Add the changeset (patch of `@thrashplay/wishem-agent`: the topic `assets` and the system prompt tell the agent how to remove a used asset with `clear: true`). Run Prettier on the changed files. In `guide/model-contract.md`, change the sentence of the candidate as D3 says, and check that `src/guide-image-list.test.ts` passes. Run lint and test with the filter `...@thrashplay/wishem-agent`, each in a slot.

## Task 3: The test guide and the dependents

Read: design.md "The test guide", "Package Impact"; spec `wishem/agent/tool-server` scenarios "A removal with clear of a used asset" and "A rewind restores the cleared uses"

Files: `workbench-app`: `src/remove-asset-clear.guide.test.ts`; `.changeset/2049-03-dependents.md`

- [ ] 3.1 Write the test "removeAsset with clear" in `workbench-app/src/remove-asset-clear.guide.test.ts`, beside `start.image-list.guide.test.ts`, for steps 1 to 3 of the test guide, with the margin rule of the test guide. Show the failing run with the code of Task 1 broken, then restore it. Run it 5 times: 3 plain, 2 under load.
- [ ] 3.2 Add `.changeset/2049-03-dependents.md`: patch for `@thrashplay/wishem`, `@thrashplay/wishem-docs-check`, `@thrashplay/wishem-three-renderers`, and `@thrashplay/wishem-workbench-app` (the tool `removeAsset` takes `clear`). Run Prettier on the changed files.

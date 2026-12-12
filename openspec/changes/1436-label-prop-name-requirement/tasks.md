# Tasks

## Task 1: A requirement item matches the prop name of a label

Read: design.md "Context", D1, D2, D3, "Interfaces", "Rules of the tests"; spec `wishem/core/model` requirement "A component meets a requirement by the names and the types of its fields"

Files: `core`: `src/references.ts`, `src/model.ts`, `src/references.test.ts`, `src/validate-model.test.ts`; `update`: `src/refs.test.ts`, `src/through.test.ts`; `workbench-app`: `src/components/component-field.test.ts`; `nodejs/wishem/core/README.md` (line 85), `nodejs/wishem/docs/glossary.md` (line 133), `nodejs/wishem/docs/concepts.md` (Agreed text, line 134 and the sentence on the case of the label); `.changeset/1436-01-core-label-prop-name.md`
Interfaces: produces the behavior of `meetsRequirement(definition, requires)` of `@thrashplay/wishem-core` (D1); the signature does not change

- [ ] 1.1 In `describe('meetsRequirement')` of `core/src/references.test.ts`, write the tests first: "A label with a space" (the props map `tileSize` to the ID of the field `Tile size`), "A label in a different case" (change the test `does not meet a label in a different case` to the result `ok: true`), "A name that is not the prop name of the label", "An equal label comes before a prop name", and "Two fields with one prop name". Show the failing run, then write D1 and the doc comments of D1. Verify that each test of `references.test.ts` passes.
- [ ] 1.2 In `core/src/validate-model.test.ts`, beside the tests of a reference that is not valid, write the test: a `component` field that requires `tileSize` of the type `number`, and a target with the field `Tile size` of the type `number`, gives no warning. In `update/src/refs.test.ts`, write the test: a handler reads `ref('target')?.tileSize` of a target field with the label `Tile size` and gets its value. In `update/src/through.test.ts`, write the test: `through: { target: { tileSize: 4 } }` writes the field `Tile size` of the target. In `workbench-app/src/components/component-field.test.ts`, write the test: `componentFieldView` gives the option text and no problem for a target whose field `Tile size` meets the item `tileSize`. Show the failing run of each test with the change of 1.1 reverted, then restore it. Verify that the tests pass.
- [ ] 1.3 Change the three documents with the exact old and new text of D3 (the record of the change of the Agreed text of `concepts.md`). Run `rg -n "exactly" nodejs/wishem --glob "*.md"` and check that no other text states the old rule.
- [ ] 1.4 Add the changeset `.changeset/1436-01-core-label-prop-name.md` (minor of `@thrashplay/wishem-core`: a requirement item matches the first field whose label is its name, and else the first field whose prop name is its name). Run Prettier on the changed files. Run build, typecheck, lint, and test with the filters `@thrashplay/wishem-core`, `@thrashplay/wishem-update`, and `@thrashplay/wishem-workbench-app`, one package for each command, each in a slot.

## Task 2: The guide and the tool descriptions give the rule

Read: design.md D4, D5, "Rules of the tests"; spec `wishem/agent/guide` requirement "The guide gives the requirement name of a label with a space"

Files: `agent`: `guide/model-contract.md`, `guide/script-api.md`, `src/mcp.ts`, `src/guide-topics.test.ts`, `src/tool-server.test.ts`; `.changeset/1436-02-agent-guide-label-prop-name.md`

- [ ] 2.1 Write the tests of D5 in `src/guide-topics.test.ts` and `src/tool-server.test.ts`. Show the failing run, then write the text of D4. Verify that the tests pass, and that each other test of the guide passes (the check of the code examples of the guide, `guide-image-list.test.ts`, and the tests of the descriptions of `addField` and `addComponentType`).
- [ ] 2.2 Add the changeset `.changeset/1436-02-agent-guide-label-prop-name.md` (patch of `@thrashplay/wishem-agent`: the topics `model-contract` and `script-api` and the tool descriptions give the requirement name of a label with a space, and say that a target needs no script). Run Prettier on the changed files. Run lint and test with the filter `@thrashplay/wishem-agent`, each in a slot.

## Task 3: The test guide and the dependents

Read: design.md "The test guide", "Package Impact", "Rules of the tests"; spec `wishem/core/model` scenarios "A label with a space"

Files: `workbench-app`: `src/label-prop-name.guide.test.ts`; `.changeset/1436-03-dependents.md`

- [ ] 3.1 Write the test "A requirement names a label with a space" in `workbench-app/src/label-prop-name.guide.test.ts`, in the form of `play-test.guide.test.ts`, for steps 2 and 3 of the test guide: the `warnings` of `query` have no line about the reference, `writeScript` writes no script for `Room`, and `playTest` gives `size: 32`. Show the failing run with the code of Task 1 reverted, then restore it. Run it 5 times: 3 plain, 2 under load.
- [ ] 3.2 Add `.changeset/1436-03-dependents.md`: patch for each dependent of `@thrashplay/wishem-core` that the changesets of Tasks 1 and 2 do not name (use the list of `review-gate.mjs`, for example `@thrashplay/wishem`, `@thrashplay/wishem-docs-check`, `@thrashplay/wishem-three-renderers`). Run Prettier on the changed files. Run test with the filter `@thrashplay/wishem-workbench-app` in a slot.

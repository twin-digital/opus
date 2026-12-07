# Design record

Text that no implementer needs. The design refers to it.

## D1

Rejected alternatives: to commit `.wishem/blobs/` (it holds each earlier version, and `.wishem/` holds `replaced/` too); to give item images asset files with readable names and map entries (an item has no asset and no field key of its own, a person must not edit a derived image, and an asset file changes on a hand edit, so an item that shares its hash loses its bytes).

## Other open work

- #1264 (PR #1347): `docs/concepts.md` and `docs/glossary.md`. Text merge.
- The open pull requests of the milestone `[WSH] CI Stability` that touch nearby files: #1331 (#1308: `model-folder-storage.test.ts`, `model-folder-storage.controlled.test.ts`, `start-construct.test.ts`), #1322 (#1301: `workbench-app/README.md`). This change edits none of these test files. Text merge of the README.
- Open bugs: #1297 (a removal of an asset file can delete a save of a person): not changed, because a byte file is not for a hand edit and a removal removes only a hash that no value needs. #1213: see PR #1296 above. #1183 (a test of the asset watch reads the wrong write): the new keys keep `written` for asset files only, so the test does not change; the new tests wait for the write that holds their file, not for the next write.

# Design record

No implementer needs this file. It records how the plan reconciles the four requirements of #895 (commit 2baa653b) with `main` at ba91ab97.

## The four #895 texts and main

#895 wrote the four requirements as ADDED requirements. #874 merged after 2baa653b, so this change writes each one as a MODIFIED requirement of #874. Each MODIFIED requirement copies the full text of `main` with each scenario, also the scenarios that #874 added for an asset.

1. "An input adds a component to an asset" into "An input adds a component to an entity".
   - `main` already refuses a new ID that a component of an asset has, and its scenario "A second component of one type" says that the list of the assets is the same object. Both stay.
   - The #895 scenario said "each entity is the same object as before". The plan says "the list of the entities and each other asset are the same objects as before", the form of `main`.
   - Kept with no change: "An asset that does not exist" (`No asset has the ID "<ID>"`, the pattern of `remove-asset` on `main`) and "Two owners".
   - Added: "A component at the first position of an asset", so that `index` has a scenario for an asset.
2. "An input removes a component of an asset" into "An input removes a component".
   - `main` has the scenario "A component of an asset", which refuses the input with `No entity has a component with the ID "<ID>"`. It is contrary to #906. The scenario keeps its name (OpenSpec does not let a MODIFIED requirement drop a scenario), and gets the text of the #895 scenario "A component of an asset is removed".
   - `main` "A component that does not exist" gives `No entity has a component with the ID "<ID>"`. #895 gave no text for it. The plan uses `No component has the ID "<ID>"` (D2), the text of the field inputs.
   - #895 "A component that a use requires" said "a problem that names the entity, the field, and the label `Image`". The plan gives the exact text of `validateModel`, from a probe on `main` (replace-model of the same model with no `Image` component).
   - Added: "A rewind restores the component of an asset" (#895 step 9.2 asked for it as a test; the plan makes it a scenario).
3. "An input removes a field also from the components of the assets" into "An input removes a field from a component type".
   - `main` has the scenario "A field with a value in an asset", which refuses the input. It is contrary to #906. The scenario keeps its name and gets the text of the #895 scenario "The bytes field of Image".
   - "A rewind restores the hash" is not on `main` by that name. `main` has "A rewind restores the field and its value" for an entity. The plan keeps that one and adds the #895 one.
4. "An input removes no component type that a component of an asset has" into "An input removes a component type".
   - `main` has the scenario "A component type that only an asset has", which refuses with the problem of the validation. The scenario keeps its name and gets the text of the #895 scenario, with its exact problem text.
   - `main` added "A component type that a field requires" after 2baa653b. It stays.
   - Added: "A component type that an entity and an asset have" for the order of the problems (D4).

## The README of core

`main` has the paragraph "The inputs `add-component`, `remove-component`, `remove-field`, and `remove-component-type` act only on the components of the entities ...". Task 1 removes it, and changes the rows of the four inputs in the table "The store applies eighteen inputs." The count stays eighteen.

## The agent

#874 wrote, in `guide/model-contract.md`, that the tools act on the components of the entities only. After this change, `removeComponent` acts on the assets too, and `setField`, `clearField`, and `setEnabled` already did on `main` (D7 of #895). D6 corrects the text. The `addComponent` tool keeps `entity` only: the asset argument is in the scope of #901.

## Rejected

- One input for each owner kind (`add-asset-component`): against the **Agreed** item of #894 that the inputs are the same for both.
- Keep `No entity has a component with the ID` for an unknown ID: false after the change.
- Rejected for D6: no text change in the agent files. The guide must not tell the agent a false rule (#874 D14 checks the examples, not the prose).
- The old refusal text is not part of a contract of a different package: no test outside `core` reads it.

## Moved from the design

- On `main` (ba91ab97), step 2 of the test guide gives `No entity has a component with the ID "c_9d8c…"` and step 3 gives `The payload has no string "entity" key` (a probe of the store on `main`). The text of step 2 after the change comes from `validateModel`; a probe on `main` gave it for the same model with no `Image` component (`replace-model`).
- The storage subsystem removes a file that no value holds, and a rewind that restores the value writes the file again with the same name.
- The construct manager sends `replace-model` to a product construct when the IDs of the components of an asset change (D12 of #895).
- Other open Bug issues (#1062 `describeBytes`, #1085 a pause behind a rewind) touch no file of this change.

## Risks and trade-offs

- [The refusal text of D2 changes for an ID that no component has] → It is a text of an error; no code reads it. The README and the spec give the new text.
- [The agent can now remove a component of an asset with no tool to see it] → `query` gives no asset until #901; the agent gets an asset component ID only from a person or a view. The removal is an input with an undo.

## Migration plan

No migration. A model folder keeps its form. Rollback: revert the commit; no file of a model folder holds a thing that only this change can read.

## Changes and issues of the same files (moved from the design)

- #1013 (branch `1013-code-in-state`, draft PR #1059) changes `core/README.md` and `core/src/index.ts` (the code part), not `store.ts`. The change that merges second merges `main` and keeps both texts of the README. The count "eighteen inputs" is of the store only.
- #1065 (Bug, blocked by #1013) changes the write job of `model-folder-storage.ts`. This change does not touch it. Task 3 reads only the results of the write job (the files and the test lines), so it stays true when #1065 merges first.

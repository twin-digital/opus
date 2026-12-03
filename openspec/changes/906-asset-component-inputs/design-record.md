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

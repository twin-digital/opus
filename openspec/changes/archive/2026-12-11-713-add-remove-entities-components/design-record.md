# Design record

The reasons and the alternatives of the decisions of `design.md`. No implementer needs this file.

## D2: an empty entity

An editor such as Unity makes an empty object first. A first step that asks for a type is one more step for each entity, and an entity can have many components.

## D6: no `Remove` when a field blocks the removal

- The store refuses `remove-entity` while a `reference` value or a `reference-list` item names the entity, so a `Remove` button cannot succeed.
- Alternative: a `Remove` that first clears each reference. It sends many inputs that are not atomic: one can fail after the others apply, and a rewind needs one step for each. Rejected.
- Alternative: a `remove-entity` of `core` that clears the references. It changes a contract that the agent and `productChanges` use. Rejected.
- The check names each field and selects its owner, so the person clears the fields with the controls that exist.

## D10: both parts in the scope of the check

A script of the workbench names a product component through a `component` field (`refs-write`). So the removal of a product component breaks a workbench value, and the check must read the part `store` also with the model `Product`.

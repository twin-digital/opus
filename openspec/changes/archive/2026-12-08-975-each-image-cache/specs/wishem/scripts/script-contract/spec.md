## ADDED Requirements

### Requirement: The types of eachImage

`@thrashplay/wishem-scripts` SHALL export the types `ImageListItem`, `ImageResult`, `EachImageOptions`, and `EachImage` of the design. `TaskContext` SHALL have the member `eachImage` of the type `EachImage`. `ImageListItem` SHALL be the item type of the generated `Props` of an `image-list` field, so a prop of that type is a valid first argument, and the result is a valid value of an `image-list` field in a write through a reference. The context of a pure handler SHALL have no `eachImage`.

#### Scenario: A task that pushes a list

- **WHEN** a script has `changed: task(async ({ images }, { eachImage }) => ({ through: { target: { images: await eachImage(images, () => ({ notes: { seen: true } })) } } }))` with `Script<Props, never, Refs>`, where `images` and `target.images` have the list type of the items
- **THEN** the type check passes

#### Scenario: A result with a hash for an image

- **WHEN** the function of `eachImage` returns `{ image: 'H1' }`
- **THEN** the type check fails

#### Scenario: A pure handler

- **WHEN** a handler that is not a task reads `eachImage` of its context
- **THEN** the type check fails

# Spec Delta

## ADDED Requirements

### Requirement: The stage draws images

The stage SHALL draw the image of the asset of each `Sprite` component of `play` with the React views of the product, from the bytes that the product construct gives through the workbench address.

#### Scenario: The first image

- **WHEN** `play` runs, and a `Sprite` component of the product names an asset with the 2 by 2 image `RING`
- **THEN** the stage shows an `img` element with the natural size 2 by 2 and the URL `/constructs/play/bytes/<hash of RING>` of the address of the page

#### Scenario: A new version while play runs

- **WHEN** a person replaces the file of the asset with the 3 by 1 image `RING2` while `play` runs
- **THEN** the stage shows the image with the natural size 3 by 1, with no reload and no new start of `play`

#### Scenario: A change that is undone

- **WHEN** the hub of the workbench goes back to the event before the new version
- **THEN** the stage shows the image with the natural size 2 by 2

#### Scenario: A step back of play

- **WHEN** `play` is paused and advances one tick with `RING`, the file becomes `RING2`, and `play` goes one tick back
- **THEN** the count of `play` is the count before the tick, and the stage shows `RING2`, because a step back keeps the authored changes

#### Scenario: A stop and a start of play

- **WHEN** the stage shows `RING2`, and the designer stops `play` and starts it again
- **THEN** the stage shows no image while `play` is stopped, and `RING2` after the start

#### Scenario: A new start of the workbench

- **WHEN** the workbench stops and starts again with the same folders, and the page connects again
- **THEN** after the start of `play` the stage shows the image of the model, with no reload by hand

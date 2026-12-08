# Spec Delta

## ADDED Requirements

### Requirement: A product view file that cannot be loaded shows an error state

A view file of the product that the page server cannot transform, or that the page cannot load, SHALL show `ViewError` in the place of its view. The stage SHALL draw each other view, and each other part of the page SHALL stay usable. After a repair of the file, the stage SHALL draw the view with no action of the person.

#### Scenario: A view file with a syntax error

- **WHEN** play is paused, and a person saves a `Count.tsx` with a syntax error
- **THEN** the stage shows `The view Count.tsx cannot be drawn.`, the views `Sprite` and `ClearColor` draw, and the button `Step` works

#### Scenario: The repair of a syntax error

- **WHEN** the stage shows the error state of `Count` for a syntax error, and a person saves the original `Count.tsx`
- **THEN** the stage draws the view `Count` with no action of the person

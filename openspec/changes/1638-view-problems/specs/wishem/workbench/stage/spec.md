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

## MODIFIED Requirements

### Requirement: The React views of the product follow their files

The page SHALL load the React views of the product that the workbench page server gives. A saved change to a view file of the product SHALL show on the stage with no reload by hand. A sidecar that `collectViews` refuses SHALL give a message in the console of the browser, and the stage SHALL show `The views of the product are not correct.` A sidecar that the page server cannot transform SHALL leave its pair out of the stage, and the problems panel SHALL show the row of the process that names the sidecar.

#### Scenario: An edit of a product view

- **WHEN** `play` runs on the stage, and a person saves a change to `nodejs/wishem/sample-product/views/react/Count.tsx`
- **THEN** the stage shows the change, and the controls keep their state

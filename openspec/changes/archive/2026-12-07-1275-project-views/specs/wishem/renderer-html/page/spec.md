# Spec Delta

## ADDED Requirements

### Requirement: The page draws the workbench views of a project

The page SHALL load each view of the list of the workbench views of the project, and SHALL draw each component of its component type with it, as it draws a built-in view of `src/views/`. Until the list is loaded, the page SHALL draw with the built-in views.

#### Scenario: A view of the project

- **WHEN** the workbench runs with `--views /tmp/t1275/views`, the folder holds the view `Note` for the component type `Note`, and the model has one `Note` component with the text `First note`
- **THEN** the page shows the app bar and the view `Note` with `First note`

### Requirement: A view of a project replaces the built-in view of its component type

When a view of the project and a built-in view of `src/views/` have the same component type, the page SHALL draw that component type with the view of the project only, and SHALL report no error.

#### Scenario: A project view of the app bar

- **WHEN** the folder of `--views` holds `AppBar.tsx` that draws `Project bar`, with a sidecar for the component type of the app bar
- **THEN** the page shows `Project bar` in the place of the app bar, and the console has no error about two views

### Requirement: A view that throws shows an error state

When a view throws while it draws, the page SHALL show `ViewError` with the file of the view and the message in the place of that component, SHALL write one `wishem:` error line to the browser console for each view file and message, and SHALL draw each other component. This SHALL apply to a view of a project and to a built-in view.

#### Scenario: A view of the project throws

- **WHEN** `Note.tsx` throws `The note is broken.` while it draws
- **THEN** the place of the `Note` component shows `The view Note.tsx cannot be drawn.` and `The note is broken.`, and the app bar still shows and still sends a rename of the title

#### Scenario: A view that stays broken

- **WHEN** `Note.tsx` throws at each draw, and a person renames the title in the app bar three times
- **THEN** the console has one `wishem:` error line for `Note.tsx` and that message, and no second line

#### Scenario: A built-in view throws

- **WHEN** the built-in view `AppBar.tsx` throws while it draws
- **THEN** the place of the app bar shows `The view AppBar.tsx cannot be drawn.`, and the rest of the page shows and works

### Requirement: A view of a project that cannot be loaded shows an error state

When the view file of a project view cannot be imported, has no default export that is a function, or is missing or refused, or its sidecar is not correct but names a component type, the page SHALL show `ViewError` in the place of each component of that type, and SHALL draw each other view.

#### Scenario: An import that fails

- **WHEN** `Note.tsx` imports `not-a-package`
- **THEN** the place of the `Note` component shows `The view Note.tsx cannot be drawn.`, and the app bar still shows

#### Scenario: A sidecar with no view file

- **WHEN** the folder of `--views` holds `Lamp.view.json` for the component type `Lamp` and no `Lamp.tsx`
- **THEN** the place of each `Lamp` component shows `The view Lamp.tsx cannot be drawn.` with the reason that names `Lamp.tsx`

#### Scenario: A sidecar with no component type

- **WHEN** the folder of `--views` holds `Odd.view.json` with no `componentType`
- **THEN** the browser console has an error that names `Odd.view.json`, and the page draws each other view

### Requirement: The error state goes after a correction

The page SHALL draw a view again in the place of its error state when its view file or its sidecar changes, and when the fields of its component change.

#### Scenario: A corrected view file

- **WHEN** the place of `Note` shows the error state, and a person saves a `Note.tsx` that draws
- **THEN** the page draws the view `Note` with no reload by hand

#### Scenario: A field that the view needs

- **WHEN** a view throws for an empty text, and a person sets the text of its component in the product panel
- **THEN** the page draws the view with the new text

### Requirement: The page announces a view that cannot be drawn

The page SHALL have one hidden element with `role="status"` that says `The view <file> cannot be drawn.` once for each new failure of a view, with the file of the view. `ViewError` SHALL have no live region.

#### Scenario: A render error after a save

- **WHEN** a person saves a `Note.tsx` that throws while the page shows the view `Note`
- **THEN** the status element says `The view Note.tsx cannot be drawn.` once, and it says nothing more while the view stays broken

### Requirement: A view of a project imports the toolkit

A workbench view of a project SHALL import the general components of the catalog from `@thrashplay/wishem-ui`. The page SHALL give that import the module that the page itself uses, so that the view and the page share one React and one copy of the styles. The page SHALL map no subpath of that name, no other package name, and no import of a product view.

#### Scenario: A badge in a view of a project

- **WHEN** `Note.tsx` of the folder of `--views` imports `Badge` from `@thrashplay/wishem-ui` and draws `<Badge variant='info'>Project</Badge>`
- **THEN** the page shows the badge `Project` with the look of the `info` badge of the style guide

#### Scenario: A product view imports the toolkit

- **WHEN** a view of the folder of `--product-views` imports `Badge` from `@thrashplay/wishem-ui`
- **THEN** the import fails as it fails with no toolkit, and the stage shows `The views of the product are not correct.`

#### Scenario: A subpath of the toolkit

- **WHEN** `Note.tsx` imports `Badge` from `@thrashplay/wishem-ui/src/index.ts`
- **THEN** the place of the `Note` component shows `The view Note.tsx cannot be drawn.`, and the app bar still shows

### Requirement: The styles of the page cover the views of a project

When the start has a workbench views folder of a project, the CSS of the page SHALL hold each utility class that a view file of that folder uses, also when the folder is git-ignored or is outside the workspace. A class that a saved or a new view file adds SHALL show with no restart.

#### Scenario: A class that only a view of the project uses

- **WHEN** `Note.tsx` gives its text the class `tracking-[0.37em]`, and no file of the page uses that class
- **THEN** the computed letter spacing of the text is `0.37em`

#### Scenario: A new class after a save

- **WHEN** a person saves `Note.tsx` with the class `tracking-[0.41em]` in place of `tracking-[0.37em]`
- **THEN** the computed letter spacing of the text is `0.41em`, and the page does not load again

#### Scenario: A class in a new view file

- **WHEN** a person adds `Lamp.view.json` and a `Lamp.tsx` that has a class which no other file uses
- **THEN** after the page loads again, the CSS of the page holds that class

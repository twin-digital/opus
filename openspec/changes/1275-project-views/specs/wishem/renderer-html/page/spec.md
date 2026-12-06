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

When a view throws while it draws, the page SHALL show `ViewError` with the file of the view and the message in the place of that component, SHALL write one error line to the browser console, and SHALL draw each other component. This SHALL apply to a view of a project and to a built-in view.

#### Scenario: A view of the project throws

- **WHEN** `Note.tsx` throws `The note is broken.` while it draws
- **THEN** the place of the `Note` component shows `The view Note.tsx cannot be drawn.` and `The note is broken.`, and the app bar still shows and still sends a rename of the title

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

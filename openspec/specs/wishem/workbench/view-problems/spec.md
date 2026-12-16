# wishem/workbench/view-problems Specification

## Purpose

Defines the problems of the product views in the problems panel of the workbench: a refused view file, a file that the page server cannot transform, a sidecar that is not correct, a component type that does not exist, a view file that cannot be loaded, and a view that throws.

## Requirements

### Requirement: The workbench process reports a refused view file

The workbench process SHALL keep a row with the source `view`, the severity `warning`, the file, and the reason in the key `views` of the part `problems` for each file of the product views folder that the code part does not hold as state. The row SHALL leave when the file leaves the folder or becomes correct. The terminal lines SHALL not change.

#### Scenario: A refused view file

- **WHEN** the product views folder holds a symbolic link `Leak.tsx`, and the workbench starts
- **THEN** the part `problems` has a row with the severity `warning` and the file `Leak.tsx`, and the terminal prints the line of the refused file as before

#### Scenario: The refused file leaves

- **WHEN** a person removes the link `Leak.tsx`
- **THEN** the key `views` leaves the part

### Requirement: The workbench process reports a view file that cannot be transformed

For each file of the product views folder that `isCodeFileName('views', name)` accepts, that is not a test file, and that the page server cannot transform, the key `views` SHALL hold a row with the source `view`, the severity `error`, the file, the message of the page server, and the line and the column when the page server gives them. A save, an add, and a remove of a file SHALL give the rows of the new state, also with no page open.

#### Scenario: A view with a syntax error

- **WHEN** a person saves a `Count.tsx` whose line 3 is `  return <div>{x</div>`
- **THEN** the key `views` has a row with the severity `error`, the file `Count.tsx`, the message `Unterminated regular expression`, line 3, and column 18

#### Scenario: A repair

- **WHEN** a person saves the original `Count.tsx` after a syntax error
- **THEN** the key `views` leaves the part

### Requirement: The page shows no error overlay for a product view

The page server SHALL answer a request of a file of the product views folder that it cannot transform with the status `500` and the text `The file has an error. See the problems panel.`, and SHALL send no error payload for it. A file of the workbench itself SHALL keep the behavior of the page server.

#### Scenario: A view with a syntax error on the page

- **WHEN** the page shows the stage, and a person saves a `Count.tsx` with a syntax error
- **THEN** the page has no element `vite-error-overlay` and no absolute path, and the other parts of the page stay usable

#### Scenario: A workbench view with a syntax error

- **WHEN** a file of the workbench views has a syntax error
- **THEN** the page server answers for it as before this change

### Requirement: The page reports a sidecar that is not correct

When the page cannot collect the product views because a sidecar is not correct, the page SHALL show one row with the source `view`, the severity `error`, the sidecar file, and the message for each sidecar of the error. The stage SHALL show `The views of the product are not correct.`

#### Scenario: A sidecar with a prop map that is not a map

- **WHEN** a person saves a `Count.view.json` whose `props` is `5`
- **THEN** the stage shows `The views of the product are not correct.`, and the panel shows a row with the severity `error`, the file `Count.view.json`, and the message of the sidecar

### Requirement: The page reports a component type that does not exist

For each sidecar of a product view that names a component type that the product does not have, the page SHALL show one row with the source `view`, the severity `error`, the sidecar file, and the message `The sidecar <sidecar> names the component type <ID>, which does not exist.` The other views SHALL draw.

#### Scenario: A component type that does not exist

- **WHEN** a person saves a `Count.view.json` with the component type `ct_missing`
- **THEN** the panel shows a row with the message `The sidecar Count.view.json names the component type ct_missing, which does not exist.`, and the views `Sprite` and `ClearColor` draw

### Requirement: The page reports a view file that it cannot load

For each view file of the product that the page cannot load, and that the list does not mark as failed, the page SHALL show one row with the source `view`, the severity `error`, the view file, and the message `The view file cannot be loaded: <error>`. The other views SHALL draw.

#### Scenario: A view file that throws when it loads

- **WHEN** a person saves a `Count.tsx` whose module throws `Error('boom')` when it loads, and the page loads again
- **THEN** the panel shows a row with the file `Count.tsx` and the message `The view file cannot be loaded: boom`, and the views `Sprite` and `ClearColor` draw

#### Scenario: The repair of a view file that throws when it loads

- **WHEN** the panel shows the row of a `Count.tsx` that throws when it loads, and a person saves the original `Count.tsx`
- **THEN** the page loads again, the row leaves, and the stage draws the view `Count`

### Requirement: A view that throws is a problem while it fails

While a boundary of a product view shows the error state, the page SHALL show one row with the severity `error`, the view file, the message of the error, and the thing of the kind `view` with the component type. The page SHALL show one row for each distinct view file, component type, and message. The row SHALL leave when no boundary shows that error: the view draws again, its component leaves the stage, or the stage has no picture.

#### Scenario: A view throws

- **WHEN** play is paused, and a person saves a `Count.tsx` that reads a property of `undefined`
- **THEN** the stage shows `The view Count.tsx cannot be drawn.`, and the panel shows a row with the file `Count.tsx`, the thing `View Count · Counter`, and the message

#### Scenario: The repair of a view that threw

- **WHEN** a person saves the original `Count.tsx`
- **THEN** the row leaves when the stage draws the view `Count`

### Requirement: No row of a view holds an absolute path

Each row of the views SHALL name its file relative to the product views folder. No text of a row SHALL hold the absolute path of the folder, or the `/@fs` address of a file.

#### Scenario: A file that cannot be loaded

- **WHEN** the import of `Count.tsx` fails with a message that holds its `/@fs` address
- **THEN** the message of the row names `Count.tsx` and holds no path of a folder

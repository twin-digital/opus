# wishem/workbench/new-code Specification

## Purpose

Lets a person make the script and the view of a product component type, and add the props of new fields to their prop maps, in the tab `Code` of the component type panel, with no hand-written sidecar.

## Requirements

### Requirement: The controls New script and New view

The tab `Code` of a component type of the product SHALL show the button `New script` when no script sidecar of the code part names the type, and the button `New view` when no view sidecar names the type. The buttons SHALL be above the select `File`. The tab `Code` of a type of the workbench SHALL show neither button.

#### Scenario: A type with no script and no view

- **WHEN** a person opens the tab `Code` of the product type `Player`, which has no script and no view
- **THEN** the tab shows `New script` and `New view`

#### Scenario: A type with a script

- **WHEN** a person opens the tab `Code` of `Counter` of the sample product, which has the script `Count` and the view `Count`
- **THEN** the tab shows no `New script` and no `New view`

#### Scenario: A type of the workbench

- **WHEN** a person opens the tab `Code` of a workbench type with no script
- **THEN** the tab shows no `New script`

### Requirement: The file name comes from the label of the type

The name of the new files SHALL come from the label of the type: the workbench SHALL split the label at each character that is not a letter or a digit, SHALL make the first character of each part a capital letter, and SHALL join the parts. A name SHALL match `^[A-Za-z][A-Za-z0-9]*$`.

#### Scenario: Health bar

- **WHEN** a person selects `New script` for the type `Health bar`, and the scripts folder has no file with the name `HealthBar`
- **THEN** the files are `scripts/HealthBar.ts` and `scripts/HealthBar.script.json`

### Requirement: The question for a name

When the name of the label is in use, or the label gives no name, `New script` and `New view` SHALL write nothing and SHALL show the question for a name: the field `Name` with the name of the label, the buttons `Create` and `Cancel`, and an error line. A name is in use when a file directly in the folder has that name before its first dot, in any case. `Create` SHALL send only a name that is not in use and matches the rule.

#### Scenario: A name in use

- **WHEN** the scripts folder has `HealthBar.ts`, and a person selects `New script` for a different type with the label `Health bar`
- **THEN** no file changes, the question shows with the focus in `Name`, and the error line is `The name HealthBar is in use in the scripts folder.`

#### Scenario: A new name

- **WHEN** the person types `HealthBar2` in `Name` and presses `Create`
- **THEN** the files are `scripts/HealthBar2.ts` and `scripts/HealthBar2.script.json`

### Requirement: The error lines and the close of the question

The error line of the question SHALL be `The name <name> is in use in the <scripts|views> folder.`, `The label gives no file name.`, or `A name starts with a letter and has only letters and digits.` `Cancel` and Esc SHALL close the question and move the focus to the button that opened it.

#### Scenario: A label with no name

- **WHEN** a person selects `New view` for a type with the label `123`
- **THEN** the question shows `The label gives no file name.`, and Esc closes it and moves the focus to `New view`

### Requirement: New script writes the code file and the sidecar

`New script` SHALL write `scripts/<Name>.ts` and `scripts/<Name>.script.json` as one input of the source `code-new`, after the code check. The code SHALL import its types from `./<Name>.script.gen.js` and SHALL have one handler `start` that returns `undefined`. The sidecar SHALL have `componentType` and the prop map `props` with one prop for each field of the type, by the rule of `wishem/agent/code-write`.

#### Scenario: A type with x and score

- **WHEN** the type `Player` has the fields `x` and `score` and no script, and a person selects `New script`
- **THEN** the scripts folder has `Player.ts` and `Player.script.json`, the sidecar has the props `x` and `score` with the IDs of the fields, and the code check of the file finds no problem

#### Scenario: The product runs with the new script

- **WHEN** the product runs, and the person selects `New script` for `Player`
- **THEN** the run state stays `Running`, no fault shows, and the panel shows the status `Hand-written`

### Requirement: New view writes the view file and the sidecar

`New view` SHALL write `views/<Name>.tsx` and `views/<Name>.view.json` as one input of the source `code-new`, after the code check. The sidecar SHALL have `kind` `react`, `componentType`, and the prop map with one prop for each field. The view SHALL import `Props` from `./<Name>.view.gen.js` and SHALL draw the label of the type, then one line `<field label>: <value>` for each prop of the map.

#### Scenario: The view of Player

- **WHEN** two entities have a `Player` component with `x` 10 and 20 and `score` 3 and 4, and a person selects `New view`
- **THEN** the stage shows `Player`, `x: 10`, and `score: 3` for the first entity, and `Player`, `x: 20`, and `score: 4` for the second, after the reload of the page

### Requirement: The status line of New script and New view

While a new file is written, the button SHALL be busy and disabled. After the write, the status line of the controls SHALL be `Made <code path>.`, `Made <code path>. The check found <n> problem(s).`, or `Made <code path>. The check did not run: <reason>`. After a refusal, it SHALL be `Not made. <reason>`.

#### Scenario: A refusal

- **WHEN** the workbench does not answer the request of `New script`
- **THEN** the status line is `Not made. The workbench did not answer.`, and `New script` is enabled

### Requirement: The new code file opens in the editor

After a written `New script` or `New view`, the tab `Code` SHALL show the new code file in the editor, and the focus SHALL move into the editor, when the code part holds the file.

#### Scenario: The editor shows the code

- **WHEN** a person selects `New script` for `Player`
- **THEN** `File` shows `scripts/Player.ts`, the editor shows its code, and the editor has the focus

### Requirement: The tab Code keeps its place through a reload of the views folder

The page SHALL reload after a new, removed, or changed view file or view sidecar of the product. While the tab `Code` of a component type panel is open, the page SHALL keep the open panel, the tab `Code`, the shown file, and the status line in the session storage of the browser tab, and SHALL show them again after the reload. When the reload comes before the answer, the status line SHALL show the result that the code part holds. After `New view`, the focus SHALL be in the editor.

#### Scenario: New view reloads the page

- **WHEN** a person selects `New view` for `Player`
- **THEN** the page reloads, the panel of `Player` shows the tab `Code`, `File` shows `views/Player.tsx`, the status line is `Made views/Player.tsx.`, and the editor has the focus

#### Scenario: Add to the prop map reloads the page

- **WHEN** a person selects `Add to the prop map` for `views/Player.view.json`, and the page reloads before the answer
- **THEN** the panel shows the tab `Code`, the status line is `Added to the prop map: lives.`, and the select `File` has the focus

### Requirement: The focus moves one time after a make or an add

After `Add to the prop map` adds the props, also after a reload, the focus SHALL be in the select `File`. The editor SHALL take the focus one time for each make, and SHALL NOT take it again when it mounts again.

#### Scenario: A new editor keeps the place of the focus

- **WHEN** a person makes a file, then selects a different file in `File` and the first file again, or opens the tab `Wish` and the tab `Code`
- **THEN** the focus stays on the control in use

### Requirement: A draft stops a write that reloads the page

While a file has text that is not saved, `New view` and `Add to the prop map` for a view sidecar SHALL send nothing, and the status line SHALL be `Not made. Save each file first: a new view reloads the page.` or `Not added. Save each file first: a change of a view sidecar reloads the page.`

#### Scenario: A draft stops New view

- **WHEN** `scripts/Player.ts` has text that is not saved, and the person selects `New view`
- **THEN** no file is written, the page does not reload, and the status line is `Not made. Save each file first: a new view reloads the page.`

### Requirement: Add to the prop map shows the fields with no prop

When the shown file of the tab `Code` is the code file or the sidecar of a script or a view of a product type, and the prop map of that sidecar names no prop for one or more fields of the type, the tab SHALL show an `info` callout with the text `The prop map of <sidecar path> has no prop for <labels>.` and the button `Add to the prop map`. The labels SHALL be in the order of the fields, joined with `, `.

#### Scenario: A new field

- **WHEN** `Player` has the view `Player` with the props `x` and `score`, a person adds the number field `lives`, and selects `views/Player.tsx` in `File`
- **THEN** the callout says `The prop map of views/Player.view.json has no prop for lives.`

### Requirement: Add to the prop map adds the props

`Add to the prop map` SHALL add one prop for each field of the callout to the sidecar, as one input of the source `code-new`, and SHALL change no other entry of the sidecar. While it runs, the button SHALL be busy and disabled. The status line SHALL be `Added to the prop map: <names>.` or `Not added. <reason>`. After the write, the code check SHALL know the new props.

#### Scenario: Add lives to the view

- **WHEN** the person selects `Add to the prop map` for `views/Player.view.json`
- **THEN** the sidecar has the prop `lives` with the ID of the field, the callout goes, and a save of the view that reads the prop `lives` gives no problem

### Requirement: An undo removes the new files

The button `Undo` of the bar `Changes` SHALL remove the two files of the last `New script` or `New view`, and SHALL remove the props of the last `Add to the prop map`. A rewind of the hub to the input before them SHALL do the same. The tab `Code` SHALL then show the files of the code part, and the editor SHALL keep no draft of a removed file.

#### Scenario: Undo of New script

- **WHEN** a person selects `New script` for `Player`, and then presses `Undo: new scripts/Player.ts`
- **THEN** `Player.ts` and `Player.script.json` are gone from the scripts folder, the tab shows `New script` again, and `File` does not name `scripts/Player.ts`

#### Scenario: A draft of a removed file

- **WHEN** a person types one character in the new `scripts/Player.ts`, and a rewind removes the file
- **THEN** the check before a close does not name `scripts/Player.ts`

### Requirement: The routes of new code

The workbench process SHALL answer `POST /@wishem/code/new` with the body `{ "kind": "script" | "view", "componentType", "name" }` and `POST /@wishem/code/props` with the body `{ "path", "fields" }` (a list of field IDs). Each route SHALL have the rules of the route of a save: only the exact origin and host of the page, `POST` only (405 with `Allow: POST`), a body of at most 2 MiB (413), a body of the shape (else 400), and 200 with the outcome as JSON. A refusal SHALL write nothing.

#### Scenario: A foreign origin

- **WHEN** a request to `POST /@wishem/code/new` has the origin `http://example.com`
- **THEN** the answer is 403, and no file changes

### Requirement: The test guide gives the controls

The test guide of the milestone `[WSH] Manual game creation R1` SHALL have the section `Make a script and a view in the workbench`, with each step, its result, and the browser test that does the steps.

#### Scenario: The section of the guide

- **WHEN** a person follows the section with a copy of the sample product
- **THEN** each step gives its result, and the project `new-code` of `test:ui` passes

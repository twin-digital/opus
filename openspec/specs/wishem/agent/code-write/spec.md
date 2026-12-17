# wishem/agent/code-write Specification

## Purpose

Defines the tools `writeScript` and `writeView` of the tool server: what they take, the check before each write, the one input of a write, the sidecar that they write, the refusals, and the results.

## Requirements

### Requirement: writeScript and writeView write checked code as one input of the wish

`writeScript` and `writeView` SHALL take `target`, `name`, `code`, and the optional `sidecar`. A write SHALL be one `set-files` input of the code part of the target (`code` or `product-code`), with the source of the wish session, that holds `scripts/<name>.ts` and `scripts/<name>.script.json`, or `views/<name>.tsx` and `views/<name>.view.json`. The input SHALL hold only the files whose text changes. A script sidecar that a write writes SHALL hold `wishCode`.

#### Scenario: A script of the product

- **WHEN** a client of the session `wish-3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73` calls `writeScript` for the target `product` with the name `Count` and code that adds 10 at each tick
- **THEN** the result holds `ok: true`, the `seq` of the input, and `files: ["scripts/Count.ts", "scripts/Count.script.json"]`, the record holds one `product-code/set-files` input with the source of the wish, the part `product-code` holds the new code, and `Count.script.json` holds `wishCode` with the code mark of its stored wish (empty here) and the new code

#### Scenario: A new view with its sidecar

- **WHEN** a client calls `writeView` for the target `product` with the name `Pulse`, which the state does not have, and a `sidecar` with the component type `Image` (no other view of `Image` exists in the sample product)
- **THEN** one input holds `views/Pulse.tsx` and `views/Pulse.view.json`, and after the write the views folder of the product has both files

#### Scenario: Code that is equal to the state

- **WHEN** a client calls `writeScript` with the code and the sidecar that the state has, and the sidecar of the state holds `wishCode` with the code mark of its stored wish and that code
- **THEN** the result holds `ok: true` and `unchanged: true`, and the record holds no new input

#### Scenario: Code that is equal to the state, with no code mark

- **WHEN** a client calls `writeScript` for `Count` with the code of `Count.ts` of the state, and `Count.script.json` of the state has no `wishCode`
- **THEN** the input holds only `scripts/Count.script.json`, which now holds `wishCode` with the code mark of its stored wish and that code

#### Scenario: The same code after a new stored wish

- **WHEN** the start of a wish of the panel of `Color` wrote a new stored wish into `Color.script.json` and kept its `wishCode`, and the agent calls `writeScript` for `Color` with the code of `Color.ts` of the state
- **THEN** the input holds only `scripts/Color.script.json`, whose `wishCode` is the code mark of the new stored wish and that code

#### Scenario: A view that is equal to the state

- **WHEN** a client calls `writeView` for the target `product` with the name `Count`, the code of `Count.tsx` of the state, and a `sidecar` with the `componentType` and the `props` of `Count.view.json` of the state
- **THEN** the result holds `ok: true` and `unchanged: true`, the record holds no new input, and `Count.view.json` keeps its text

### Requirement: Code that does not pass the check is not written

Before a write, the tool SHALL check the code as `checkScript` or `checkView` does, with the sidecar of the write and the files of the state. When the check gives a problem, or ends at a limit, the tool SHALL send no input and SHALL give an error result. The text SHALL start with `The check found problems, so the script <name> was not written.` (or `the view`), and SHALL give one line for each problem.

#### Scenario: A wrong type

- **WHEN** a client calls `writeScript` for `Color` with code whose handler of `time/advance` returns `{ color: 1 }`
- **THEN** the result is an error result whose text starts with `The check found problems, so the script Color was not written.` and has a line with `Color.ts`, the line number, and `TS2322`, the value holds `passes: false` and the problems, the record holds no new input, and `Color.ts` does not change

#### Scenario: A view that does not pass

- **WHEN** a client calls `writeView` for `Count` with code that calls `wishem.setField('count', 'ten')`
- **THEN** the result is an error result that starts with `The check found problems, so the view Count was not written.`, and no file changes

#### Scenario: A check that ends at its limit

- **WHEN** a client calls `writeScript` with code whose types need more time than the limit of the check
- **THEN** the result is the error result of the limit of `checkScript`, and the record holds no new input

### Requirement: The sidecar of a write always has a prop map

With the argument `sidecar`, the tool SHALL write a sidecar with its `componentType` and its `props`, and SHALL keep each other key of the sidecar of the state, except `secrets` when the argument has `secrets`. With no `props`, the map SHALL be the prop map of the check. With no argument `sidecar`, the tool SHALL use the sidecar of the state, and SHALL add the prop map of the check when it has none. A view sidecar SHALL have the kind `react`. A script sidecar SHALL also get `wishCode`.

#### Scenario: A sidecar with no props

- **WHEN** a client calls `writeScript` with the name `Hold` and `sidecar: { "componentType": <Sprite> }`
- **THEN** the written `Hold.script.json` holds the component type and `props` that maps `image` to the field `image`, and the result holds the same `props`

#### Scenario: No sidecar argument for a script that has one

- **WHEN** a client calls `writeScript` with the name `Count`, new code, and no `sidecar`
- **THEN** the input holds `Count.script.json` with the `componentType` and the `props` of the state and the new `wishCode`

#### Scenario: No sidecar anywhere

- **WHEN** a client calls `writeScript` with the name `Flicker`, which the state does not have, and no `sidecar`
- **THEN** the result is an error result with the text `The script Flicker has no sidecar. Give the argument sidecar with the ID of its component type.`, and no check runs

#### Scenario: A key that the tool does not set

- **WHEN** the sidecar of the state has a key `wish`, and a client calls `writeScript` with a `sidecar` for the same name and no argument `wish`
- **THEN** the written sidecar keeps the key `wish` with its value

### Requirement: The check gets the sidecar of the write, and a sidecar that does not change keeps its text

With the argument `sidecar`, the check SHALL get the sidecar of the state with its other keys, the `componentType` of the argument, the `props` of the argument only when the argument has them, and the `secrets` of the argument only when the argument has them. With no argument, the check SHALL get the sidecar text of the state. When the sidecar to write is equal in value to the sidecar of the state, the input SHALL hold no sidecar, and the text of the state stays.

#### Scenario: A sidecar argument that is equal to the state

- **WHEN** a client calls `writeScript` for `Count` with the code of the state and a `sidecar` with the `componentType` and the `props` of `Count.script.json` of the state, and that sidecar holds `wishCode` with the code mark of its stored wish and that code
- **THEN** the input is not sent, the result holds `unchanged: true`, and `Count.script.json` keeps its text

#### Scenario: New code with a sidecar argument that is equal to the state

- **WHEN** a client calls `writeScript` for `Count` with new code and a `sidecar` with the `componentType` and the `props` of `Count.script.json` of the state
- **THEN** the input holds `scripts/Count.ts` and `scripts/Count.script.json`, and the sidecar differs from the state only in `wishCode`

#### Scenario: The same secrets as the state

- **WHEN** a client calls `writeScript` for `Fetcher` with the code of the state and a `sidecar` with the `componentType`, the `props`, and the `secrets` of `Fetcher.script.json` of the state
- **THEN** the result holds `unchanged: true`

### Requirement: A write that the storage cannot do is refused before the input

The tool SHALL send no input, and SHALL give an error result, when the target has no such folder or no product, when the name is not correct, when the folder is only read, when the name differs only in case from a name of the state, when the disk has an entry (a file, a link, also a broken link, or a folder) at the path that the state does not have (a foreign path), or when the state has the code file of the name and no sidecar of that name (a helper file).

#### Scenario: A view of the installed workbench

- **WHEN** the views folder of the workbench is only read, and a client calls `writeView` for the target `workbench` with the name `AppBar`
- **THEN** the result is an error result with the text `The views folder of the workbench is only read (the views of the installed workbench), so the view AppBar was not written.`, and no file changes

#### Scenario: A name that differs only in case

- **WHEN** the state has `scripts/Count.ts`, and a client calls `writeScript` with the name `count`
- **THEN** the result is an error result with the text `The name count differs only in case from the script Count. Use the name Count, or a different name.`

#### Scenario: A file whose suffix differs only in case

- **WHEN** the state has `scripts/Count.SCRIPT.json` and no `scripts/Count.script.json`, and a client calls `writeScript` with the name `Count`
- **THEN** the result is an error result with the text `The file scripts/Count.SCRIPT.json differs only in case from scripts/Count.script.json. Rename the file scripts/Count.SCRIPT.json to Count.script.json, or use a different name.`, and the record has no new input

#### Scenario: A file on the disk that is not state

- **WHEN** `Leak.ts` of the scripts folder of the product is a link, the code storage synced and did not take it, and a client calls `writeScript` with the name `Leak` and a `sidecar`
- **THEN** the result is an error result with the text `The file scripts/Leak.ts of the product is not in the state (for example a link, or a file that is not text or is too large), so the script Leak was not written. Remove or rename the file, and write the script again.`, the record holds no new input, the link does not change, and `Leak.script.json` does not exist

#### Scenario: A helper file

- **WHEN** the state has `scripts/Util.ts` and no `scripts/Util.script.json`, and a client calls `writeScript` with the name `Util` and a `sidecar`
- **THEN** the result is an error result with the text `The file Util.ts is a helper file (it has no sidecar), so the script Util was not written.`, and the record holds no new input

#### Scenario: The texts of the other tools

- **WHEN** a client calls `writeScript` with the name `../x`, or for the target `product` with no product, or for a target with no scripts folder
- **THEN** the result is an error result with the text of `readScript` for the same arguments: `The name "../x" is not correct. A name matches ^[A-Za-z][A-Za-z0-9]*$.`, `The workbench has no product.`, or `The workbench has no scripts folder.`

### Requirement: A write gives the result of the hub

When the hub refuses the input, the tool SHALL give the error result of a change tool with the problems of the code part. A write of a closed session SHALL give `The wish session is closed.` and SHALL send no input.

#### Scenario: A part at the limit of its files

- **WHEN** the part `product-code` holds 1000 files, and a client calls `writeScript` for a new name with a correct sidecar
- **THEN** the result is an error result whose text starts with `The store refused the change.` and holds the problem of the limit of the files, and the part does not change

#### Scenario: A close before the input

- **WHEN** a call of `writeScript` is held before it sends its input, the session closes, and the call continues
- **THEN** the result is an error result with the text `The wish session is closed.`, and the record holds no `set-files` input

### Requirement: A hand edit during the check stops the write

After the check, and before it sends the input, the tool SHALL read the code part again. When the text of a file of the write (the code file or the sidecar) differs from the text that the tool read before the check, the tool SHALL send no input and SHALL give the error result `The script <name> changed while the check ran, so it was not written. Read it again, and keep each hand edit.` (or `The view <name>`).

#### Scenario: A hand edit while the check runs

- **WHEN** a call of `writeScript` for `Count` is held after its check and before its input, the storage takes a hand edit of `Count.ts` as an input, and the call continues
- **THEN** the result is an error result with the text `The script Count changed while the check ran, so it was not written. Read it again, and keep each hand edit.`, the record holds no input of the wish, and the part holds the hand edit

### Requirement: writeScript takes the stored wish of a type

`writeScript` SHALL take the optional argument `wish`, a text of 1 to 20000 characters. The tool SHALL write it as `wish: { text, by: "agent" }`, in place of an earlier stored wish of the agent, only when the place of the wish is the wish box and the sidecar of the state has no stored wish with `by: "designer"`. Else the tool SHALL send no input and SHALL give an error result.

In a wish from the wish box, a write that changes the code file of a script SHALL need the argument `wish` when the state has no sidecar for the script, when the component type of the sidecar was added by a live input of the same wish, or when the sidecar of the state has a stored wish with `by: "agent"`. With no argument, the tool SHALL send no input and SHALL give the error result `The code of the script <name> changes, so the stored wish of its component type must describe the new code. Give the argument wish, and the script <name> was not written.`

#### Scenario: A new type with its script

- **WHEN** a wish from the wish box adds the component type `Flame` with `addComponentType`, and then calls `writeScript` with the name `Flame`, a `sidecar` with the ID of `Flame`, and `wish: "Flicker between orange and red."`
- **THEN** `Flame.script.json` holds `"wish": { "text": "Flicker between orange and red.", "by": "agent" }` and the `wishCode` of the code

#### Scenario: A first script of a type that an earlier wish added

- **WHEN** an earlier wish added the component type `Flame`, and a later wish from the wish box calls `writeScript` for the new script `Flame` with no argument `wish`
- **THEN** the result is an error result with the text `The code of the script Flame changes, so the stored wish of its component type must describe the new code. Give the argument wish, and the script Flame was not written.`, and the record holds no new input

#### Scenario: A later wish that changes the script

- **WHEN** the stored wish of `Count` has `by: "agent"`, and a wish from the wish box calls `writeScript` for `Count` with new code and `wish: "Count up by 5."`
- **THEN** `Count.script.json` holds `"wish": { "text": "Count up by 5.", "by": "agent" }` and the `wishCode` of that text and the new code

#### Scenario: New code with no argument for a stored wish of the agent

- **WHEN** the stored wish of `Count` has `by: "agent"`, and a wish from the wish box calls `writeScript` for `Count` with new code and no argument `wish`
- **THEN** the result is an error result with the text `The code of the script Count changes, so the stored wish of its component type must describe the new code. Give the argument wish, and the script Count was not written.`, and the record holds no new input

#### Scenario: New code for a stored wish of the designer

- **WHEN** the stored wish of `Color` has `by: "designer"`, and a wish from the wish box calls `writeScript` for `Color` with new code and no argument `wish`
- **THEN** the input holds the new code and a sidecar with the stored wish and the `wishCode` of the state, and the status of `Color` is `Hand-written`

#### Scenario: New code for a script with no stored wish

- **WHEN** the sidecar of `Count` has no stored wish, and a wish from the wish box calls `writeScript` for `Count` with new code and no argument `wish`
- **THEN** the input holds the new code, the sidecar holds no stored wish and keeps its `wishCode` or has none, and the status of `Count` is `Hand-written`

#### Scenario: A wish of a component type

- **WHEN** a wish with the place `component-type` calls `writeScript` with the argument `wish`
- **THEN** the result is an error result with the text `A wish from the panel of a component type keeps the stored wish of the designer, so the script <name> was not written. Leave out the argument wish.`, and the record holds no new input

#### Scenario: A stored wish of the designer

- **WHEN** a wish from the wish box added a type, a person wrote a stored wish with `by: "designer"` into its sidecar by hand, and the wish calls `writeScript` for that type with the argument `wish`
- **THEN** the result is an error result with the text `The stored wish of the script <name> was written by the designer, so the script <name> was not written. Leave out the argument wish.`, and the sidecar keeps the wish of the designer

### Requirement: A write in a wish of a component type stores the wish of the designer

In a wish with the place `component-type`, when a write of `writeScript` writes the script whose sidecar has the component type and the target of the place, the written sidecar SHALL hold `wish: { text: <the text of the wish>, by: "designer" }`. A write of a script of a different component type SHALL keep the stored wish of its sidecar.

#### Scenario: Make a wish for a type with no script

- **WHEN** the designer sends `Hold still.` from the panel of the component type `Sprite` of the product, and the agent calls `writeScript` for the target `product` with the name `Sprite` and a `sidecar` with the ID of `Sprite`
- **THEN** `Sprite.script.json` holds `"wish": { "text": "Hold still.", "by": "designer" }` and the `wishCode` of the code, in the same input as `Sprite.ts`

### Requirement: The code mark of a script write covers the stored wish and the code

`wishCode` SHALL be the code mark of the stored wish text that the written sidecar holds and the written code. A write SHALL set no `wishCode` for a script with no stored wish, and SHALL keep the `wishCode` of the state. A write of new code with no new stored wish in the write SHALL keep the `wishCode` of the state. For a script, the text of the sidecar of the state SHALL stay only when the sidecar to write, with `wishCode`, is equal in value to the sidecar of the state, also with no argument `sidecar`.

#### Scenario: A new stored wish with the same code

- **WHEN** a client calls `writeScript` for `Count` with the code of the state, and the sidecar of the state holds a `wish` that its `wishCode` does not cover
- **THEN** the input holds only `scripts/Count.script.json`, whose `wishCode` is the code mark of that stored wish and that code

### Requirement: writeScript writes the declared secrets of the argument

With `sidecar.secrets`, `writeScript` SHALL write a sidecar whose key `secrets` holds exactly those names in their order, after `props`. With `sidecar.secrets` set to `[]`, the written sidecar SHALL have no key `secrets`. With no `sidecar.secrets`, the written sidecar SHALL keep the `secrets` of the sidecar of the state. A list that the check refuses SHALL write nothing.

#### Scenario: A new script with a secret

- **WHEN** a client calls `writeScript` with the name `Fetcher`, a task script, and `sidecar: { "componentType": <Fetcher>, "secrets": ["fake-image"] }`
- **THEN** the written `Fetcher.script.json` holds `"secrets": ["fake-image"]`, and the panel of the type shows `Needs a key` when the secret store does not hold `fake-image`

#### Scenario: Remove the secrets

- **WHEN** `Fetcher.script.json` holds `"secrets": ["fake-image", "retro-diffusion"]`, and a client calls `writeScript` with `sidecar.secrets` set to `[]`
- **THEN** the written sidecar has no key `secrets`

#### Scenario: A hand edit stays

- **WHEN** a person adds `retro-diffusion` to the `secrets` of `Fetcher.script.json` by hand, and a client then calls `writeScript` for `Fetcher` with new code and a `sidecar` with no `secrets`
- **THEN** the written sidecar holds `"secrets": ["fake-image", "retro-diffusion"]`

#### Scenario: A refused list

- **WHEN** a client calls `writeScript` with `sidecar.secrets` set to `["fake-image", "fake-image"]`
- **THEN** the result holds the problem `Fetcher.script.json: the secret "fake-image" is in the list two times`, and the state does not change

### Requirement: editScript and editView change named parts of the code of the state

`editScript` and `editView` SHALL take `target`, `name`, `edits` (1 to 50 pairs `{ old, new }`, each `old` not empty), and the optional `sidecar`; `editScript` also takes the optional `wish`. The tool SHALL apply the edits in order to the code file of the state. Each edit SHALL replace the one occurrence of its `old` in the code that the edits before it gave. The tool SHALL then do what `writeScript` or `writeView` does with that code.

#### Scenario: One edit of a script

- **WHEN** the state has the `Count.ts` of the sample product, which holds `{ count: count + 1 }` one time, and a wish calls `editScript` with the name `Count` and `edits: [{ "old": "count + 1", "new": "count + 5" }]`
- **THEN** the wish sends one input with the source of the wish, `Count.ts` holds `{ count: count + 5 }`, each other line of `Count.ts` stays, and the result is `{ ok, seq, files, props, warnings }`

#### Scenario: Two edits in order

- **WHEN** a wish calls `editView` for `AppBar` with `edits: [{ "old": "<p>", "new": "<h1>" }, { "old": "</p>", "new": "</h1>" }]`, and the code of `AppBar.tsx` is `const AppBarView = ({ title }: Props) => <p>{title}</p>`, with `<p>` and `</p>` one time each
- **THEN** `AppBar.tsx` holds `<h1>{title}</h1>`, and the input holds the code file and no other change of the view

#### Scenario: A hand edit outside the edit stays

- **WHEN** a person added the line `// hand edit` to the end of `Count.ts` by hand, and the wish then calls `editScript` with the edit `{ "old": "count + 1", "new": "count + 5" }`
- **THEN** the written `Count.ts` holds the line `// hand edit` and `count + 5`

#### Scenario: A hand edit inside the text of old

- **WHEN** a person changed the line of `Count.ts` that holds `count + 1` by hand after the last read of the agent, and a wish calls `editScript` with the `old` text `count + 1`
- **THEN** the result is an error result with the text that starts `Edit 1: the text of old is not in the code`, the record holds no input of the wish, and the part keeps the hand edit

#### Scenario: Edits that give the code of the state

- **WHEN** a wish calls `editScript` for `Count` with `edits: [{ "old": "count + 1", "new": "count + 1" }]`, and the sidecar does not change
- **THEN** the result is `{ ok, unchanged: true, props, warnings }`, and the tool sends no input

### Requirement: A small edit has a small call

The arguments of `editScript` and `editView` SHALL hold the edits only. No argument SHALL hold the lines of the file that the edits do not name.

#### Scenario: One line in a script of 300 lines

- **WHEN** a script of 300 lines is in the state, and a wish calls `editScript` with one edit that changes one line
- **THEN** the arguments of the call, as JSON, are smaller than 1 KB (1024 bytes), and the result is ok

### Requirement: An edit is one change of the wish

A successful `editScript` or `editView` SHALL be one input of the wish, and one change in the change list of the wish, as a successful write is. The undo of the wish SHALL restore the code that the state had before the edit.

#### Scenario: Undo of a wish with an edit

- **WHEN** a wish changes `Count.ts` with `editScript`, and the designer undoes the wish
- **THEN** `Count.ts` holds the code that it had before the wish, and a hand edit made before the wish stays

#### Scenario: The change list shows an edit

- **WHEN** a wish makes one successful `editScript` call
- **THEN** the entry of the wish in the wish list has the tool `editScript` and `changes: 1`, as an entry with one `writeScript` has

### Requirement: An edit that does not name one part of the code is refused

The tool SHALL send no input and SHALL give an error result when the state has no code file of the name, when the `old` of an edit is not in the code, or when it occurs more than one time. The text of the result SHALL name the tool to use for a new file, or the number of the edit, counted from 1.

#### Scenario: A new script

- **WHEN** the state has no `Flame.ts`, and a wish calls `editScript` with the name `Flame`
- **THEN** the result is an error result with the text `The script Flame has no code in the state, so it was not changed. Use writeScript for a new script.`, and the record holds no new input

#### Scenario: Text that is not in the code

- **WHEN** a wish calls `editView` for `AppBar` with a first edit that matches and a second edit whose `old` is `<span>`, which `AppBar.tsx` does not have
- **THEN** the result is an error result with the text `Edit 2: the text of old is not in the code of the view AppBar, so the view AppBar was not written. Read it again.`, and the record holds no new input

#### Scenario: Text that occurs two times

- **WHEN** the `Count.ts` of the sample product has `count` in four places, and a wish calls `editScript` for `Count` with `edits: [{ "old": "count", "new": "total" }]`
- **THEN** the result is an error result with the text `Edit 1: the text of old occurs more than one time in the code of the script Count, so the script Count was not written. Give more text around it.`, and the record holds no new input

#### Scenario: Text that an earlier edit removed

- **WHEN** a wish calls `editScript` with `edits: [{ "old": "count + 1", "new": "count + 5" }, { "old": "count + 1", "new": "count + 2" }]`, and `Count.ts` has `count + 1` one time
- **THEN** the result is an error result with the text that starts `Edit 2: the text of old is not in the code`, and the record holds no new input

### Requirement: An edit has the refusals, the check, and the stored wish rules of a write

Each refusal of a write before the check, the check, the problems result, the sidecar rules, the stored wish rules of `writeScript`, the result of the hub, and the stop when a hand edit occurs while the check runs SHALL apply to `editScript` and `editView` with the same texts. The tool SHALL find the code to edit in the same read of the code part that the stop compares with.

#### Scenario: Edited code that does not pass the check

- **WHEN** a wish calls `editScript` for `Count` with the edit `{ "old": "count + 1", "new": "count + 'a'" }`, which gives a type error
- **THEN** the result is the error result of a write with the text `The check found problems, so the script Count was not written.` and the problems, and the record holds no new input

#### Scenario: A hand edit while the check runs

- **WHEN** a call of `editScript` for `Count` is held after its check and before its input, and the storage takes a hand edit of `Count.ts` as an input
- **THEN** the result is an error result with the text `The script Count changed while the check ran, so it was not written. Read it again, and keep each hand edit.`, the record holds no input of the wish, and the part holds the hand edit

#### Scenario: A stored wish of the agent

- **WHEN** the stored wish of `Count` has `by: "agent"`, and a wish from the wish box calls `editScript` for `Count` with an edit that changes the code and no argument `wish`
- **THEN** the result is an error result with the text `The code of the script Count changes, so the stored wish of its component type must describe the new code. Give the argument wish, and the script Count was not written.`

#### Scenario: A view of the installed workbench

- **WHEN** a wish calls `editView` with the target `workbench` and the views of the installed workbench
- **THEN** the result is the error result of `writeView` for a folder that is only read, and the record holds no new input

### Requirement: removeScript and removeView remove a code file as one input of the wish

`removeScript` and `removeView` SHALL take `target` and `name`, and SHALL send one `set-files` input of the code part of the target, with the source of the wish session, that sets to `null` the code file and the sidecar of the name that the state has. They SHALL send no input for each refusal of a write, a name that the state does not have, a code file that a file of its folder imports, and a hand edit before the input.

#### Scenario: Remove a test view of the workbench

- **WHEN** a wish writes the view `TryCompare` of the target `workbench` with `writeView`, and then calls `removeView` for the target `workbench` with the name `TryCompare`
- **THEN** the result holds `ok: true`, the `seq` of the input, and `files: ["views/TryCompare.tsx", "views/TryCompare.view.json"]`, the record holds one `code/set-files` input with the source of the wish whose `files` sets both paths to `null`, and the part `code` has neither file

#### Scenario: The change list shows a removal

- **WHEN** a wish makes one successful `removeScript` call and no other change
- **THEN** the entry of the wish in the wish list has the tool `removeScript` and `changes: 1`

#### Scenario: Undo of the wish

- **WHEN** the product has the script `Count`, a wish removes it with `removeScript`, and the designer undoes the wish
- **THEN** `scripts/Count.ts` and `scripts/Count.script.json` hold the texts that they had before the wish

#### Scenario: A file that another file imports

- **WHEN** the views folder of the product has the view `Badge` and the view `Panel`, `Panel.tsx` imports `./Badge.tsx`, and a client calls `removeView` for the target `product` with the name `Badge`
- **THEN** the result is the error result `The view Badge was not removed, because these files import it: Panel.tsx.`, and the record holds no new input

#### Scenario: A name that is not state

- **WHEN** the state has no `scripts/Nope.ts` and no `scripts/Nope.script.json`, the disk has no entry with these names, and a client calls `removeScript` for the target `product` with the name `Nope`
- **THEN** the result is the error result `The product has no script Nope.`, and the record holds no new input

#### Scenario: A view of the installed workbench

- **WHEN** the views folder of the workbench is only read, and a client calls `removeView` for the target `workbench` with the name `AppBar`
- **THEN** the result is the error result `The views folder of the workbench is only read (the views of the installed workbench), so the view AppBar was not removed.`, and no file changes

#### Scenario: A name that differs only in case

- **WHEN** the state has `scripts/Count.ts`, and a client calls `removeScript` with the name `count`
- **THEN** the result is the error result `The name count differs only in case from the script Count. Use the name Count.`, and the record holds no new input

#### Scenario: A file on the disk that is not state

- **WHEN** `Leak.ts` of the scripts folder of the product is a link, the code storage synced and did not take it, and a client calls `removeScript` for the target `product` with the name `Leak`
- **THEN** the result is the error result `The file scripts/Leak.ts of the product is not in the state (for example a link, or a file that is not text or is too large), so the script Leak was not removed. Ask the designer to remove or rename the file.`, the record holds no new input, and the link does not change

#### Scenario: A helper file

- **WHEN** the state has `scripts/Util.ts` and no `scripts/Util.script.json`, and a client calls `removeScript` with the name `Util`
- **THEN** the result is the error result `The file Util.ts is a helper file (it has no sidecar), so the script Util was not removed.`, and the record holds no new input

#### Scenario: A hand edit before the input

- **WHEN** a call of `removeScript` for `Count` is held before its input, the storage takes a hand edit of `Count.ts` as an input, and the call continues
- **THEN** the result is the error result `The script Count changed while the removal ran, so it was not removed. Read it again.`, the record holds no input of the wish, and the part holds the hand edit

### Requirement: saveCode writes the code of a person with its problems

The tool server SHALL have `saveCode({ target, path, code, base })`, the save of a person, for the code file of a script (`scripts/<name>.ts`) or a view (`views/<name>.tsx`) with its sidecar in the code part. It SHALL run `checkCode` with the sidecar of the state, write the code file as one input `code/setFiles` also when the check finds problems, and give `{ status: "saved", seq, problems, more }`.

#### Scenario: A save with a type error

- **WHEN** a client calls `saveCode` for `scripts/Count.ts` with code that has a type error on line 4, and the base is the text of the state
- **THEN** the part `product-code` holds the new code, the record holds one input of the source `code-editor`, and the result holds `status: "saved"` and the problem of line 4

### Requirement: saveCode writes only the code file

`saveCode` SHALL write only the code file, never the sidecar, and SHALL apply no rule of the stored wish. When the code is the text of the state, it SHALL send no input and give `{ status: "unchanged", problems, more }`.

#### Scenario: The same text

- **WHEN** a client calls `saveCode` for `scripts/Count.ts` with the text of the state
- **THEN** the result has `status: "unchanged"`, and the record holds no new input

### Requirement: saveCode writes only on the text that the person changed

`saveCode` SHALL compare the text of the file in the state with `base` before the check and after it. When they differ, it SHALL send no input and SHALL give `{ status: "changed", text: "<path> changed outside the editor." }`.

#### Scenario: A hand edit during the check

- **WHEN** a text editor changes `scripts/Count.ts` while the check of a save runs
- **THEN** the result has `status: "changed"`, and the part holds the text of the text editor

### Requirement: saveCode refuses a save that it cannot do

`saveCode` SHALL send no input and SHALL give `{ status: "refused", text }` for: a path that is not the code file of a script or a view with a sidecar; a target with no code part, or with a folder that is only read; code above the size limit of `checkSizes`; a tool server that closes; and a refusal of the hub or of the store.

#### Scenario: A sidecar path

- **WHEN** a client calls `saveCode` for `scripts/Count.script.json`
- **THEN** the result has `status: "refused"`, and the record holds no new input

### Requirement: A save writes when the check cannot run

When the check cannot run for a reason other than the size or a close (time, memory, busy, files, failed), `saveCode` SHALL write the code, and the result SHALL have `checkNote` set to the text of the check error and no problems.

#### Scenario: The check does not end in time

- **WHEN** the check of a save stops at its time limit
- **THEN** the code is written, and the result has `status: "saved"`, no problems, and the `checkNote` of the time limit

### Requirement: A save of a person is a hand edit for the agent

Each input of `saveCode` SHALL have the source `code-editor`. `readScript` and `readView` SHALL give `changedBy: "person"` after it, and the undo of a wish SHALL count it as a later change.

#### Scenario: readScript after a save

- **WHEN** a person saves `scripts/Count.ts` as the input 21, and the agent calls `readScript` for `Count`
- **THEN** the result holds `changedBy: "person"` and the warning `The script Count has a hand edit (input 21). Keep each hand edit that the wish does not change.`

### Requirement: newCode writes a new script or view of a product type

The tool server SHALL have `newCode({ kind, componentType, name })` for the product. It SHALL make the code of the template of `kind` and a sidecar with `componentType` and a prop map of each field of the type, run `checkCode` with that sidecar, and write the code file and the sidecar as one input `code/setFiles` of the source `code-new`, also when the check finds problems. It SHALL give `{ status: "made", seq, path, problems, more }`.

#### Scenario: A script of Player

- **WHEN** a client calls `newCode` with `kind: "script"`, the ID of `Player` (fields `x` and `score`), and the name `Player`
- **THEN** the part `product-code` holds `scripts/Player.ts` and `scripts/Player.script.json`, the record holds one input of the source `code-new`, and the result has `status: "made"`, `path: "scripts/Player.ts"`, and no problem

### Requirement: newCode writes when the check cannot run

When the check cannot run for a reason other than the size or a close, `newCode` SHALL write the files, and the result SHALL have `checkNote` set to the text of the check error.

#### Scenario: The check does not end in time

- **WHEN** the check of `newCode` stops at its time limit
- **THEN** the files are written, and the result has `status: "made"` and the `checkNote` of the time limit

### Requirement: The names of the props of new code and of added props

`newCode` and `addProps` SHALL make the name of a prop from the label of its field with the rule of the generator (camel case). When the name is reserved (`through` and `newAssets` for a script, `wishem` and `key` for a view) or is in the map, the name SHALL get the smallest number from 2 that gives a free name. A label whose name is empty or starts with a digit SHALL refuse the call with `The field "<label>" gives no prop name. Rename the field.`

#### Scenario: A name that the map has

- **WHEN** a view sidecar maps `lives` to a removed field, the type has a new field with the label `Lives`, and a client calls `addProps` for it
- **THEN** the sidecar maps `lives2` to the new field and keeps `lives`

### Requirement: newCode does not write over a name in use

`newCode` SHALL send no input and SHALL give `{ status: "name-used", text: "The name <name> is in use in the <scripts|views> folder." }` when a file directly in the folder of the kind has the name before its first dot, in any case, in the code part or on the disk, also when the file arrives during the check.

#### Scenario: A name in use

- **WHEN** the scripts folder has `healthbar.ts`, and a client calls `newCode` with `kind: "script"` and the name `HealthBar`
- **THEN** the result has `status: "name-used"` and the text `The name HealthBar is in use in the scripts folder.`, and the record holds no new input

### Requirement: newCode refuses a write that it cannot do

`newCode` SHALL send no input and SHALL give `{ status: "refused", text }` for: a name that does not match `^[A-Za-z][A-Za-z0-9]*$`; a type that is not in the product model; a type that has a script (`kind: "script"`) or a view (`kind: "view"`); a field label with no prop name; a folder that is only read, or no code part; a tool server that closes; and a refusal of the hub.

#### Scenario: A type with a script

- **WHEN** a client calls `newCode` with `kind: "script"` for `Counter` of the sample product
- **THEN** the result is `{ status: "refused", text: "The component type Counter has a script." }`, and the record holds no new input

### Requirement: addProps adds the props of fields to a sidecar

The tool server SHALL have `addProps({ path, fields })` for the sidecar of a script or a view of the product. It SHALL add one prop for each field of `fields` that the type has and that the prop map does not name, keep each other entry of the sidecar and its order, and write the sidecar as one input `code/setFiles` of the source `code-new`. It SHALL give `{ status: "added", seq, names }`, or `{ status: "unchanged" }` when no field needs a prop.

#### Scenario: Add lives

- **WHEN** a client calls `addProps` for `views/Player.view.json` with the ID of the field `lives`
- **THEN** the sidecar maps `lives` to the ID, keeps `kind`, `componentType`, `x`, and `score`, and the record holds one input of the source `code-new`

### Requirement: addProps refuses a write that it cannot do

`addProps` SHALL send no input and SHALL give `{ status: "refused", text }` for: a path that is not the sidecar of a script or a view in the code part; a sidecar that is not a JSON object with a text `componentType` and a correct `props`; a type that is not in the product model; a field label with no prop name; a tool server that closes; and a refusal of the hub.

#### Scenario: A code path

- **WHEN** a client calls `addProps` for `views/Player.tsx`
- **THEN** the result is `{ status: "refused", text: "views/Player.tsx is not the sidecar of a script or a view." }`

### Requirement: addProps does not write over a change of the sidecar

When the sidecar changes between the read of `addProps` and its input, `addProps` SHALL send no input and SHALL give `{ status: "refused", text: "<path> changed while the props were added. Try again." }`.

#### Scenario: A hand edit during the call

- **WHEN** a text editor changes `views/Player.view.json` while a call of `addProps` is held before its input
- **THEN** the result has `status: "refused"`, and the part holds the text of the text editor

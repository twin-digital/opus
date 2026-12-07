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

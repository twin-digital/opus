# Spec Delta

## MODIFIED Requirements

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

### Requirement: The sidecar of a write always has a prop map

With the argument `sidecar`, the tool SHALL write a sidecar with its `componentType` and its `props`, and SHALL keep each other key of the sidecar of the state. With no `props`, the map SHALL be the prop map of the check. With no argument `sidecar`, the tool SHALL use the sidecar of the state, and SHALL add the prop map of the check when it has none. A view sidecar SHALL have the kind `react`. A script sidecar SHALL also get `wishCode`.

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

With the argument `sidecar`, the check SHALL get the sidecar of the state with its other keys, the `componentType` of the argument, and the `props` of the argument only when the argument has them. With no argument, the check SHALL get the sidecar text of the state. When the sidecar to write is equal in value to the sidecar of the state, the input SHALL hold no sidecar, and the text of the state stays.

#### Scenario: A sidecar argument that is equal to the state

- **WHEN** a client calls `writeScript` for `Count` with the code of the state and a `sidecar` with the `componentType` and the `props` of `Count.script.json` of the state, and that sidecar holds `wishCode` with the code mark of its stored wish and that code
- **THEN** the input is not sent, the result holds `unchanged: true`, and `Count.script.json` keeps its text

#### Scenario: New code with a sidecar argument that is equal to the state

- **WHEN** a client calls `writeScript` for `Count` with new code and a `sidecar` with the `componentType` and the `props` of `Count.script.json` of the state
- **THEN** the input holds `scripts/Count.ts` and `scripts/Count.script.json`, and the sidecar differs from the state only in `wishCode`

## ADDED Requirements

### Requirement: writeScript takes the stored wish of a type that the wish added

`writeScript` SHALL take the optional argument `wish`, a text of 1 to 20000 characters. The tool SHALL write it as `wish: { text, by: "agent" }` only when the place of the wish is the wish box, the component type of the written sidecar was added by a live input of the same wish, and the sidecar of the state has no stored wish with `by: "designer"`. Else the tool SHALL send no input and SHALL give an error result.

#### Scenario: A new type with its script

- **WHEN** a wish from the wish box adds the component type `Flame` with `addComponentType`, and then calls `writeScript` with the name `Flame`, a `sidecar` with the ID of `Flame`, and `wish: "Flicker between orange and red."`
- **THEN** `Flame.script.json` holds `"wish": { "text": "Flicker between orange and red.", "by": "agent" }` and the `wishCode` of the code

#### Scenario: A type that the wish did not add

- **WHEN** a wish from the wish box calls `writeScript` for `Color` with `wish: "Stay blue."`
- **THEN** the result is an error result with the text `The stored wish of a component type can be written only for a type that this wish added, so the script Color was not written.`, and the record holds no new input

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

`wishCode` SHALL be the code mark of the stored wish text that the written sidecar holds (empty with none) and the written code. For a script, the text of the sidecar of the state SHALL stay only when the sidecar to write, with `wishCode`, is equal in value to the sidecar of the state, also with no argument `sidecar`.

#### Scenario: A new stored wish with the same code

- **WHEN** a client calls `writeScript` for `Count` with the code of the state, and the sidecar of the state holds a `wish` that its `wishCode` does not cover
- **THEN** the input holds only `scripts/Count.script.json`, whose `wishCode` is the code mark of that stored wish and that code

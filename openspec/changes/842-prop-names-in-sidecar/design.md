# Design

## Context

See `proposal.md` for the reason. These are the facts of `main` (commit `4a00c9f7`) that shape the design.

- A sidecar holds `kind` and `componentType`. Each renderer gets the names of the props from the current labels: `propNames(definition)` in `renderer-react/src/field-names.ts`, a copy in `renderer-pixi/src/field-names.ts`, and `Views.prop_names(definition)` in `renderer-godot/godot/wishem/views.gd`.
- `Renderer.tsx`, `view-tools.ts` (`setField`), `hold.ts` (the pictures of references), and `view-warnings.ts` of `renderer-react` each call `propNames`. `view-warnings.ts` gives the label warnings `same-name`, `reserved-name`, and `empty-name`. The PixiJS renderer and the Godot renderer give `same-name` and `empty-name`.
- `generateViewTypes` (`renderer-react/src/view-types.ts`, entry `view-types`) reads each sidecar of one folder, and writes `<name>.view.gen.ts` for each sidecar of the kind `react`. It ignores the other kinds after the parse. It never writes a sidecar. A label that gives no usable name is an error, and the generator keeps the old generated file.
- Only `workbench-app` runs the generator: its `generate` script (with `--model`, `--views`, and `--check`), and `keepViewTypesCurrent` in `scripts/start.ts`, which runs it at the start, after each change of the definitions, and after each change of a sidecar in `--views`. No product package has a generator command (#733).
- The repository has 20 sidecars: `workbench-app/src/views/AppBar.view.json`, `sample-product/views/react/ClearColor.view.json` and `Count.view.json`, `three-renderers/src/views/ClearColor.view.json`, `pixi-page/src/views/ClearColor.view.json`, `renderer-godot/godot/views/ClearColor.view.json`, and 14 test sidecars in `renderer-godot/godot/tests/views/`. Many tests write sidecars in a temporary folder (`renderer-react`, `renderer-pixi`, `workbench-app`, `product-build`, `three-renderers`, `sample-product`).
- The end-to-end test of `three-renderers` (step 17) changes the label of the field `color` to `???` and expects the fallback color in the three renderers. That expectation is the behavior that this change removes.
- #841 (planned at the same time) changes `components` of an entity to a list and addresses a component by its ID. It changes the same renderer files. This change does not depend on it (see Decision 11).

## Goals / Non-Goals

**Goals:**

- One form of the prop map that the three renderers read, and that #843 uses for the sidecar of a script.
- A change of a label never changes the name of a prop, in each renderer and in the generated types.
- Each sidecar of the repository has its prop map at the end of the change.

**Non-Goals:**

- The sidecar of a script, and the types of the props of a script (#843).
- A command of a product package that writes its prop maps and types (#733). This change gives the function; the `generate` script of `workbench-app` with `--model` and `--views` runs it on any folder.
- A prop map that the workbench keeps current for `--product-views` while it runs (see "Follow-up").
- Generated types of a Godot view or a PixiJS view (#612).
- The form of the model of #841.

## Decisions

Each decision is a decision of the planner, not of the owner. No decision is **Agreed**. The three **Agreed** items of "Prop names" in #839 bind each decision: the sidecar maps the name of each prop to the ID of a field; the generator writes the map from the labels when it makes the sidecar, and a change of a label later does not change the map; the code of a view uses only the names of the map.

### 1. The form of the prop map

The sidecar gets the entry `props`: a JSON object from the name of each prop to the ID of a field. Example: `{ "kind": "react", "componentType": "ct_…", "props": { "color": "fld_…" } }`. A name matches `^[A-Za-z][A-Za-z0-9]*$`. A value is text. The order of the names is the order of the members in the generated types. Two names can map to one field. An empty map `{}` is correct. The term is **prop map** (glossary).

- Reason: the form is the form of the issue (#842 "Scope") and of the proposed script sidecar of #839, so #843 reads the same entry. A name of this form is a TypeScript identifier and a key of a GDScript `Dictionary`, and the label rule gives this form when the name does not start with a digit.
- Alternative: a map from the field ID to the name. Rejected: a view and a script look up by name (`setField(name)`, the props object), and the issue gives the other direction.
- Alternative: a list of `{ name, field }` pairs. Rejected: more text, and JSON keys already make each name unique.
- Alternative: a looser name, such as each JavaScript identifier (`max_health`, `$x`). Rejected: one strict form is simpler to check in three languages, and the label rule never gives `_` or `$`.
- Alternative: two names for one field are an error. Rejected: it is not a fault (each name gets the same value), and a check adds code with no gain.

### 2. A renderer uses only the prop map, and a sidecar of its kind with no prop map is an error

The React renderer, the PixiJS renderer, and the Godot renderer give a view one prop for each name of the prop map. They never use a label. A field that the map does not name gives no prop. A sidecar of the kind of the renderer that has no entry `props` is an error that tells the person to run the generator, as each other sidecar that is not correct. A sidecar of a different kind with no map is ignored, as today.

The error texts, the same in the three renderers:

```text
wishem: the sidecar Count.view.json has no prop map. Run the generator to write it. No view is drawn.
wishem: the sidecar Count.view.json has an entry "props" that is not a map from names to field IDs. No view is drawn.
```

- Reason: the **Agreed** item "the code of a view uses only the names of the map". With a fallback to the labels, a sidecar with no map would break at the next change of a label, which is the fault that this change removes.
- Alternative: a sidecar with no map gets the names from the labels, with a warning. Rejected for the reason above, and because it keeps two rules alive in three renderers.
- Alternative: a sidecar with no map gives a view with no props, with a warning. Rejected: the view draws a wrong picture silently, and the fix is one command.

### 3. The generator of `renderer-react/view-types` writes the prop map, for each kind

`generateViewTypes` reads each sidecar of the folder. For a sidecar of any kind that has no entry `props` and whose component type has a definition, it adds the prop map, with one name for each field in the order of the definition (the label rule, `propNames`). It writes the sidecar again as JSON with an indent of two spaces and a newline at the end, and keeps the other entries in their order. For a sidecar of the kind `react`, it then writes `<name>.view.gen.ts` from the map. The result lists the sidecar as a file with the status `changed` (or `not-current` with `--check`) and the names in `addedProps`, so the lines of `viewTypesLines` and of the `start` script need no new form. A sidecar with no map and no definition gets no map and a warning.

The function that makes a new map (`newPropMap`) is in the root entry of `renderer-react` (it uses no Node.js API), so that #843 can use it for the sidecar of a script.

- Reason: the issue says "the generator writes the map". The generator already reads the sidecars and the definitions, and the `start` script already runs it after each change of a sidecar. The map belongs to the sidecar and not to one renderer, so the generator writes it for each kind.
- Alternative: a new command that makes a sidecar (`wishem view new`). Rejected: a person and the agent write sidecars by hand today, and a second tool for the same file is more surface. A command of a product is #733.
- Alternative: each renderer writes the map when it loads a sidecar. Rejected: the React page and the PixiJS page run in a web browser and cannot write a file, and a renderer must not change the source of a product.
- Alternative: the generator writes the map only for the kind `react`. Rejected: the PixiJS sidecar and the Godot sidecar then have no tool that writes their maps.

### 4. The generator never changes a prop map that exists

The generator does not add, remove, or change a name or a field ID of a map that exists, also for a new field and for a removed field. For each field that the map does not name, it gives a warning that tells the person to add a name:

```text
wishem: warning: AppBar.view.json: the field fld_5e6f7a8b-9c0d-4e1f-8a2b-3c4d5e6f7a8b ("subtitle") of the component type ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34 has no name in the prop map, so the view does not get it. Add a name to "props" to give it to the view.
```

- Reason: the issue says "It does not change the map of a sidecar that exists". A map that only a person changes is easy to predict: the source of a view and its map change together, in one commit.
- Alternative: the generator adds a name for each new field (add only). Rejected: the generator cannot tell a new field from a name that a person removed on purpose, so it would put back a name that the person removed. The issue also excludes it. The warning gives the person the exact entry.
- Alternative: the generator removes the name of a removed field. Rejected: the view code that uses the name then fails the type check with no warning that says why. The warning of Decision 6 says why.

### 5. The labels matter only when the generator writes a new prop map

When the generator writes a new map, the label problems of today (an empty name, a name that starts with a digit, a reserved name, two fields with one name) are errors, and the generator writes no map and no generated file for that sidecar. For a sidecar that has a map, the labels give no error and no warning.

- Reason: a new map with a hole would never get the missing name, because Decision 4 keeps the map. The person corrects the label and runs the generator again, which is the flow of today.
- Alternative: write the map with the usable names and an error for the others. Rejected for the reason above.
- Alternative: give the name `field1`, `field2` for an unusable label. Rejected: a name that says nothing.

### 6. The warnings of a view

The renderers give these warnings, with the same text in the three renderers:

| Kind                         | Renderers            | Text                                                                                                                                                              |
| ---------------------------- | -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `component-type-not-defined` | React, PixiJS, Godot | As on `main`.                                                                                                                                                     |
| `field-not-defined` (new)    | React, PixiJS, Godot | `wishem: the sidecar <sidecar>: the prop "<name>" names the field <field ID>, which the component type <component type ID> does not have. The prop has no value.` |
| `reserved-name` (new text)   | React                | `wishem: the sidecar <sidecar>: the prop map has the reserved name "<name>". The view does not get that prop.`                                                    |
| `reference-cycle`            | React                | As on `main`.                                                                                                                                                     |

The warnings `same-name` and `empty-name` leave the three renderers, and `reserved-name` of a label leaves the React renderer. The sort order stays: sidecar, component type, name, kind (and the position in Godot).

The generator gives the warning of a name whose field does not exist with the same facts: `wishem: warning: AppBar.view.json: the prop "subtitle" names the field fld_…, which the component type ct_… does not have, so the type Props has no member for it`. A reserved name in the map of a `react` sidecar and a map that is not correct are errors of the generator.

- Reason: the issue says "The warnings of a view report a name of the map whose field does not exist." A label no longer changes the props, so a warning about a label tells the person about a problem that does not exist.
- Alternative: keep the label warnings as information for the next new map. Rejected: the generator reports them at the time they matter (Decision 5).
- Alternative: a name whose field does not exist is an error. Rejected: a removed field must not stop each other view, and the type check finds the view code that uses the name.

### 7. The generated types follow the prop map

`Props` and `Values` get one member for each name of the map whose field the definition has, in the order of the map, with the type of the field. The comment of a member keeps the current label and the field ID (`/** The field "Heading" (fld_…). */`), so a change of a label changes only the comment. The `start` script then prints `wishem: changed AppBar.view.gen.ts` with no prop names.

- Reason: the comment helps the person who reads the view. The comment does not break code.
- Alternative: no label in the comment, so that a change of a label changes no generated file. Rejected: the comment is the only place where the person sees which field a name holds. The `--check` test of `workbench-app` then fails after a change of a label in its model folder until the person runs `generate`, which is the behavior of `main`.

### 8. The generator writes a sidecar only when the file did not change after it read it

The generator reads the text of the sidecar, makes the map, reads the text again just before the write, and writes only when the two texts are equal. Otherwise it reports `<sidecar>: the file changed while the generator ran, so the prop map is not written` as an error. The `start` script runs the generator again after the change of the sidecar (its watcher), so the next run writes the map.

- Reason: the generator is the only process that writes a sidecar, but a person can save the file at the same time. A lost hand edit is worse than one more run.
- Alternative: write with no check. Rejected for the reason above.

### 9. The interfaces of the three renderers

See "Interfaces". The React renderer and the PixiJS renderer each keep their own parser of a sidecar, as on `main` (the PixiJS renderer does not depend on `renderer-react`). The PixiJS renderer removes `field-names.ts`, because it no longer makes names. The Godot renderer removes `Views.field_name` and `Views.prop_names`, and `Views.props` takes the map.

### 10. The migration of each sidecar

Each sidecar of the repository gets its map from the current labels, with the generator or by hand, in the task of its renderer:

| Sidecar                                                     | Prop map                                                                                                                                           |
| ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `workbench-app/src/views/AppBar.view.json`                  | `{ "title": "fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62" }`                                                                                          |
| `sample-product/views/react/ClearColor.view.json`           | `{ "color": "fld_694d6cb2-97e8-444e-961e-aa76744837fb" }`                                                                                          |
| `sample-product/views/react/Count.view.json`                | `{ "count": "fld_ef085a2e-22ef-4409-bac4-9cd5648d0705" }`                                                                                          |
| `three-renderers/src/views/ClearColor.view.json`            | `{ "color": "fld_694d6cb2-97e8-444e-961e-aa76744837fb" }`                                                                                          |
| `pixi-page/src/views/ClearColor.view.json`                  | `{ "color": "fld_694d6cb2-97e8-444e-961e-aa76744837fb" }`                                                                                          |
| `renderer-godot/godot/views/ClearColor.view.json`           | `{ "color": "fld_694d6cb2-97e8-444e-961e-aa76744837fb" }`                                                                                          |
| `renderer-godot/godot/tests/views/*/*.view.json` (14 files) | The names that the GDScript tests of each folder use, from the definitions of those tests. The 4 sidecars of `no_type` and `other_kind` get no map |

The Godot tests get one new folder, `tests/views/no_props/`, with a sidecar of the kind `godot` and no map, for the error of Decision 2. After the change, only that sidecar and the 4 sidecars that a renderer ignores or rejects before it reads a map (`no_type/Box`, `no_type/Count`, `other_kind/Box`, `other_kind/Card`) have no entry `props` (step 2 of "The test guide").

A sidecar of a product outside the repository needs its map. The person runs, from the root of the repository: `pnpm --filter @thrashplay/wishem-workbench-app generate --model <model folder> --views <views folder>`. That command also writes a `.view.gen.ts` file for each `react` sidecar of the folder, which the person can keep or remove. The README of `renderer-react` says this.

### 11. No dependency on #841

This change does not change the model, the store, or the way a renderer finds the components of an entity (`entity.components[definition.id]` on `main`). #841 changes the same files. The change that merges second merges `main` into its branch and adapts the code of the other change: a prop of a component reads the map of the view of its type, for each component of that type.

The two changes modify one requirement of the same spec: "setField sends a set-field input for the component of the view" of `wishem/renderer-html/views` (this change: the field comes from the map; #841: the component by its ID). The change that archives second copies that requirement again from `main` before the archive, and keeps the text of the two changes.

### 12. The blueprint

- `glossary.md`: **Sidecar** (**Agreed**) changes to "A data file beside a view. It holds the kind of the view, the ID of its component type, and the prop map." This changes **Agreed** text, by the decision of the owner in #839. Add the term **Prop map** (**Agreed**, #839): "The entry `props` of a sidecar. It maps the name of each prop to the ID of a field. The generator writes it from the labels when the sidecar has none, and does not change it after that. The code of a view uses only its names." **Label** gets one sentence: "A change of a label does not change the name of a prop."
- `concepts.md` (the line about the sidecar under the renderers): the sidecar also maps the names of the props.
- #839 has the **Proposed** item "The sidecars of the views, and the generator, use the map of prop names". The issue #839 is the brief of the owner, so this change does not edit it. The change records here that it settles that item.

### 13. No question for the owner

Each decision fails at least one condition of "When to ask the owner". The **Agreed** items fix the form that a user sees (a map in the sidecar, names that a label does not change). The other choices (the error for a sidecar with no map, no change of a map that exists, the warnings) are easy to change later, because a sidecar is a small file that a command can change.

## Interfaces

`@thrashplay/wishem-renderer-react` (root entry, no Node.js API):

```ts
/** The name of each prop, mapped to the ID of a field. */
export type PropMap = Readonly<Record<string, Id>>

export interface Sidecar {
  kind: string
  componentType: Id
  /** No value: the sidecar has no entry `props`. */
  props?: PropMap
}

/** No value: not a sidecar, or an entry `props` that is not a correct prop map. */
export const parseSidecar: (value: unknown) => Sidecar | undefined

/** True for a name of the form `^[A-Za-z][A-Za-z0-9]*$`. */
export const isPropName: (name: string) => boolean

/** The prop map of a new sidecar, from the labels. A problem means: write no map. */
export const newPropMap: (definition: ComponentTypeDefinition) => { props: PropMap; problems: NameProblem[] }

export type MapProblem =
  { kind: 'field-not-defined'; name: string; field: Id } | { kind: 'reserved-name'; name: string }

/** The names of a map with their fields, in the order of the map. A name with a problem has no entry. */
export const mappedProps: (
  props: PropMap,
  definition: ComponentTypeDefinition,
) => { props: { name: string; field: FieldDefinition }[]; problems: MapProblem[] }

export interface CollectedView {
  sidecar: string
  componentType: Id
  props: PropMap
  view: ComponentType<ViewProps>
}

export interface ViewToolsTarget {
  input: InputPort | undefined
  entity: Id
  componentType: Id
  definition: ComponentTypeDefinition
  props: PropMap
}

export interface ViewWarning {
  kind: 'component-type-not-defined' | 'field-not-defined' | 'reserved-name' | 'reference-cycle'
  sidecar: string
  componentType: Id
  fields?: [Id, Id] | [Id]
  name?: string
  entities?: [Id, Id]
}
```

`fieldName`, `propNames`, `NameProblem`, `PropNames`, and `RESERVED_PROP_NAMES` stay exported, with the same signatures. `propNames` is the label rule of a new map.

`@thrashplay/wishem-renderer-react/view-types`: `generateViewTypes(options)` keeps its options and its result type. `ViewTypesFile.file` can now name a sidecar (`Header.view.json`), with the status `changed` or `not-current`.

`@thrashplay/wishem-renderer-pixi`:

```ts
export interface CollectedView {
  sidecar: string
  componentType: Id
  props: Readonly<Record<string, Id>>
  view: PixiView
}

export interface ViewWarning {
  kind: 'component-type-not-defined' | 'field-not-defined'
  sidecar: string
  componentType: Id
  fields?: [Id]
  name?: string
}
```

`renderer-godot/godot/wishem/views.gd`:

```gdscript
## Gives `{ "views": { <ID>: { "sidecar": String, "view": RefCounted, "props": Dictionary } }, "errors": [String] }`.
static func collect_views(folder: String) -> Dictionary
## One prop for each name of the map whose field holds a value in the component.
static func props(map: Dictionary, definition: Dictionary, component: Dictionary) -> Dictionary
## `[{ "kind": "field-not-defined", "name": String, "field": ID }]`, in the order of the map.
static func map_problems(map: Dictionary, definition: Dictionary) -> Array
```

## The path of a new sidecar while the workbench runs

```mermaid
sequenceDiagram
    actor P as Person
    participant F as views folder
    participant W as keepViewTypesCurrent (start script)
    participant G as generateViewTypes
    participant V as Vite (page)
    P->>F: saves Header.view.json with no "props"
    F-->>W: change of a sidecar
    F-->>V: new sidecar module
    V-->>V: page error "has no prop map"
    W->>G: run with the definitions of the hub
    G->>F: reads Header.view.json, makes the map from the labels
    G->>F: reads it again; equal, so writes the map and Header.view.gen.ts
    W-->>P: "wishem: changed Header.view.json: added title"
    F-->>W: change of a sidecar
    W->>G: run again
    G-->>W: each file is current, no write
    F-->>V: changed sidecar module, the page draws
    Note over G,F: The text changed between the two reads: no write, an error line, and the next run writes the map.
```

## Examples

A new sidecar, a new label, and the check, with the `generate` script (results after the change):

```text
$ pnpm --filter @thrashplay/wishem-workbench-app generate --model ./my-model --views ./my-views
wishem: model /work/my-model
wishem: wrote Header.view.gen.ts: added title
wishem: changed Header.view.json: added title

$ pnpm --filter @thrashplay/wishem-workbench-app generate --model ./my-model --views ./my-views
wishem: model /work/my-model
wishem: changed Header.view.gen.ts

$ pnpm --filter @thrashplay/wishem-workbench-app generate --model ./my-model --views ./my-views --check
wishem: model /work/my-model
wishem: Footer.view.gen.ts is not current: added heading
wishem: Footer.view.json is not current: added heading
wishem: run the generate script, then correct each view that the type check names
$ echo $?
1
```

An error for a new map:

```text
wishem: error: Bad.view.json: the label of the field fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62 of the component type ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34 gives an empty name
```

## Failure Modes

| Failure                                                             | Behavior                                                                                                       | Recovery                                                                     |
| ------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| A person saves the sidecar while the generator runs                 | The second read differs: no write, an error line (Decision 8)                                                  | The watcher runs the generator again. Without `start`, run `generate` again. |
| The write of the sidecar fails (permission, disk)                   | An error line `<sidecar>: the file cannot be written (<reason>)`, and no generated file of that sidecar        | Correct the cause and run the generator again.                               |
| Two runs at one time                                                | `keepViewTypesCurrent` runs one generator at a time (as on `main`)                                             | None needed.                                                                 |
| A sidecar that is not JSON                                          | An error of the generator, as on `main`; the page shows the error of Vite                                      | Correct the file.                                                            |
| A sidecar of the repository without its map after a merge of `main` | The page reports the error of Decision 2, and the `--check` test of `workbench-app` fails for its own sidecars | Run the generator on the folder.                                             |

The write of a map is idempotent: a second run finds a map and writes nothing.

## Risks / Trade-offs

- [Each sidecar of a product outside the repository fails until it has a map] → The error text names the generator, and the README of `renderer-react` gives the command (Decision 10). Wishem has no product outside the repository today.
- [A new field is not a prop until a person adds a name] → The warning of Decision 4 gives the exact entry.
- [A long-lived branch adds a sidecar with no map, and merges after this change] → Its tests fail in CI with the error of Decision 2. The person runs the generator.
- [Merge conflicts with #841 in the renderer files] → Decision 11. The two changes touch different lines of most files: this change the names of the props, #841 the list of the components.
- [The `--check` test of `workbench-app` fails after a change of a label in its model folder] → As on `main` (Decision 7).

## Package Impact

| Package                              | Published | Bump  | Why                                                                                                                                     |
| ------------------------------------ | --------- | ----- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `@thrashplay/wishem-renderer-react`  | private   | minor | The prop map in the sidecar, the props, `setField`, and the warnings; the generator writes the map. Breaking for a sidecar with no map. |
| `@thrashplay/wishem-renderer-pixi`   | private   | minor | The prop map in the sidecar, the props, and the warnings. Breaking for a sidecar with no map.                                           |
| `@thrashplay/wishem-renderer-godot`  | private   | minor | The prop map in the sidecar, the props, and the warnings. Its sidecar gets its map.                                                     |
| `@thrashplay/wishem-workbench-app`   | private   | minor | The `start` script and the `generate` script write the map of a new sidecar. `AppBar.view.json` gets its map.                           |
| `@thrashplay/wishem-sample-product`  | private   | patch | Its two sidecars get their maps.                                                                                                        |
| `@thrashplay/wishem-three-renderers` | private   | patch | Its sidecar gets its map. The end-to-end test checks that a new label keeps the color.                                                  |
| `@thrashplay/wishem-pixi-page`       | private   | patch | Its sidecar gets its map.                                                                                                               |
| `@thrashplay/wishem-product-build`   | private   | patch | The page of a build draws only views whose sidecars have maps (through `renderer-react`). Its test fixtures change.                     |

No package is published, so no published package has a breaking change.

## Changesets

One changeset for each distinct change:

1. `@thrashplay/wishem-renderer-react` minor: a React view gets its props from the prop map of its sidecar, and a change of a label does not change them.
2. `@thrashplay/wishem-renderer-react` minor: the generator writes the prop map of a sidecar that has none, and writes the types of the props from the map.
3. `@thrashplay/wishem-renderer-pixi` minor: a PixiJS view gets its props from the prop map of its sidecar.
4. `@thrashplay/wishem-renderer-godot` minor: a Godot view gets its props from the prop map of its sidecar.
5. `@thrashplay/wishem-workbench-app` minor: while the workbench runs, a new sidecar gets its prop map from the current labels.
6. Patch across `@thrashplay/wishem-sample-product`, `@thrashplay/wishem-three-renderers`, `@thrashplay/wishem-pixi-page`, `@thrashplay/wishem-product-build`, and `@thrashplay/wishem-workbench-app`: the sidecars hold their prop maps.
7. The empty changeset of the plan (already in the commit of the plan).

## Open issues of the same files or behavior

No open issue of the type `Bug` has the label `app:wishem` (search of 2026-11-28). These open issues touch the same files or behavior:

- #664 (the README of `workbench-app` omits the reserved names from the labels that give no usable name): Task 2 writes that section of the README again, with the reserved names and the empty name. The finisher closes #664 with a link to the pull request.
- #733 (the prop types can be generated only in `workbench-app`): not done. The map makes the command more useful. The finisher adds a comment to #733: the command also writes the prop maps, and #843 needs the generator for the scripts of a product.
- #612 (generated types of the props of a Godot view): not done. The map gives the names of a Godot view, and #612 can use it.
- #829 (the browser tests of the workbench cannot give the page views of their own): not done. It is the reason that step 9 of "The test guide" has no Playwright test.
- #745 (Minors of the review of A5): not done. M8 is a line of the README of `renderer-godot` that this change does not touch.
- #831 (move the Godot view `ClearColor` to the sample product): not done. The view keeps its map when it moves.

## Order with other changes

- #841: no order. See Decision 11. The two branches have conflicts in `renderer-react/src/Renderer.tsx`, `view-tools.ts`, `hold.ts`, `renderer-pixi/src/renderer.ts`, `renderer-godot/godot/wishem/renderer.gd`, `views.gd`, the tests of these files, `three-renderers/tests/three-renderers.guide.ui.test.ts`, and the spec `wishem/renderer-html/views`.
- #843: after this change. It reads the prop map of a script sidecar with the same form, and uses `newPropMap` and `isPropName`.

## Follow-up

- An issue in `[WSH] Later`: "The workbench writes the prop maps of the views of the product while it runs". With `--product-views`, the `start` script does not run the generator on the folder of the product, so a new sidecar of the product needs the `generate` command by hand. The installed workbench (`wishem start` of a project) has no generator. The designer writes the map by hand until it does.
- A comment on #733 (see "Open issues of the same files or behavior").

## The test guide

Each expected result is the result after the change. Run each command from the root of the worktree. The commands use the folder `.superpowers/guide-842`. Steps 3 to 8 and 10 to 12 have an automated test (named in each step). Step 9 needs a web browser and has no Playwright test (#829); its parts are unit tests of `renderer-react` and `workbench-app`.

### 1. Prepare

```bash
pnpm install
pnpm build --filter "@thrashplay/wishem-*"
rm -rf .superpowers/guide-842
mkdir -p .superpowers/guide-842/views
cp -r nodejs/wishem/workbench/model .superpowers/guide-842/model
G=$PWD/.superpowers/guide-842
```

Result: each command ends with exit code 0.

### 2. Each sidecar of the repository has its prop map

```bash
git ls-files -z -- 'nodejs/wishem/*.view.json' | xargs -0 grep -L '"props"'
cat nodejs/wishem/workbench-app/src/views/AppBar.view.json
```

Result: the first command prints five lines: `nodejs/wishem/renderer-godot/godot/tests/views/no_props/Box.view.json` and the four sidecars `no_type/Box`, `no_type/Count`, `other_kind/Box`, and `other_kind/Card` in the same folder. The second prints the kind `react`, the component type `ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34`, and `"props": { "title": "fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62" }`.

### 3. The generator writes the prop map of a new sidecar

```bash
printf '{ "kind": "react", "componentType": "ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34" }\n' > $G/views/Header.view.json
pnpm --filter @thrashplay/wishem-workbench-app generate --model $G/model --views $G/views; echo "exit $?"
cat $G/views/Header.view.json
```

Result: the output has `wishem: wrote Header.view.gen.ts: added title` and `wishem: changed Header.view.json: added title`, and `exit 0`. `Header.view.json` is:

```json
{
  "kind": "react",
  "componentType": "ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34",
  "props": {
    "title": "fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62"
  }
}
```

Automated: `renderer-react/src/view-types.test.ts` and `workbench-app/src/generate.test.ts`.

### 4. A new label does not change the prop map or the name of the prop

```bash
sed -i 's/"label": "title"/"label": "Heading"/' $G/model/definitions/ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34.json
pnpm --filter @thrashplay/wishem-workbench-app generate --model $G/model --views $G/views; echo "exit $?"
cat $G/views/Header.view.json
grep -n 'readonly\|Heading' $G/views/Header.view.gen.ts
```

Result: the output has `wishem: changed Header.view.gen.ts` with no prop name, and `exit 0`. `Header.view.json` is the same as in step 3. The `grep` shows `readonly title: string`, `readonly title: string | undefined`, `readonly wishem: ViewTools<Values>`, and the comments `The field "Heading"`. No line has `heading` as a member.

Automated: `renderer-react/src/view-types.test.ts`.

### 5. The check finds a sidecar with no prop map

```bash
printf '{ "kind": "react", "componentType": "ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34" }\n' > $G/views/Footer.view.json
pnpm --filter @thrashplay/wishem-workbench-app generate --model $G/model --views $G/views --check; echo "exit $?"
cat $G/views/Footer.view.json
rm $G/views/Footer.view.json
```

Result: the output has `wishem: Footer.view.json is not current: added heading` (the name comes from the new label `Heading`) and `wishem: Footer.view.gen.ts is not current: added heading`, and `exit 1`. `Footer.view.json` still holds one line with no `props`.

Automated: `workbench-app/src/generate.test.ts`.

### 6. A name whose field does not exist, and a field that the map does not name

```bash
node -e 'const f=process.argv[1];const fs=require("fs");const s=JSON.parse(fs.readFileSync(f));s.props.subtitle="fld_00000000-0000-4000-8000-000000000000";fs.writeFileSync(f,JSON.stringify(s,null,2)+"\n")' $G/views/Header.view.json
pnpm --filter @thrashplay/wishem-workbench-app generate --model $G/model --views $G/views; echo "exit $?"
grep -c subtitle $G/views/Header.view.gen.ts
```

Result: the output has `wishem: warning: Header.view.json: the prop "subtitle" names the field fld_00000000-0000-4000-8000-000000000000, which the component type ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34 does not have, so the type Props has no member for it`, and `exit 0`. The `grep` prints `0`.

Then add a field to the definition and run the generator again:

```bash
node -e 'const f=process.argv[1];const fs=require("fs");const d=JSON.parse(fs.readFileSync(f));d.fields.push({id:"fld_5e6f7a8b-9c0d-4e1f-8a2b-3c4d5e6f7a8b",label:"subtitle",type:"string"});fs.writeFileSync(f,JSON.stringify(d,null,2)+"\n")' $G/model/definitions/ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34.json
pnpm --filter @thrashplay/wishem-workbench-app generate --model $G/model --views $G/views; echo "exit $?"
```

Result: the output has the warning `wishem: warning: Header.view.json: the field fld_5e6f7a8b-9c0d-4e1f-8a2b-3c4d5e6f7a8b ("subtitle") of the component type ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34 has no name in the prop map, so the view does not get it. Add a name to "props" to give it to the view.`, the warning of step 6 for `subtitle` again, and `exit 0`. `Header.view.json` does not change.

Automated: `renderer-react/src/view-types.test.ts`.

### 7. A label that gives no usable name stops only a new prop map

```bash
sed -i 's/"label": "Heading"/"label": "???"/' $G/model/definitions/ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34.json
printf '{ "kind": "react", "componentType": "ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34" }\n' > $G/views/Bad.view.json
pnpm --filter @thrashplay/wishem-workbench-app generate --model $G/model --views $G/views; echo "exit $?"
cat $G/views/Bad.view.json
ls $G/views
```

Result: the output has `wishem: error: Bad.view.json: the label of the field fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62 of the component type ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34 gives an empty name`, no error for `Header.view.json`, and `exit 1`. `Bad.view.json` still holds one line with no `props`. `ls` shows no `Bad.view.gen.ts`.

Automated: `renderer-react/src/view-types.test.ts`.

### 8. The workbench keeps the prop map while it runs

In terminal 1:

```bash
G=$PWD/.superpowers/guide-842
mkdir -p $G/wb-views
cp -r nodejs/wishem/workbench/model $G/wb-model
cp nodejs/wishem/workbench-app/src/views/AppBar.view.json nodejs/wishem/workbench-app/src/views/AppBar.view.gen.ts $G/wb-views/
pnpm --filter @thrashplay/wishem-workbench-app start --model $G/wb-model --views $G/wb-views --port 0 --hub-port 0
```

Result: the script prints the model folder, the link, and the address of the page. It prints no line about `AppBar.view.gen.ts`, because the file is current.

Open the address of the page in a web browser. Result: the app bar shows `Wishem`.

In terminal 2:

```bash
G=$PWD/.superpowers/guide-842
sed -i 's/"label": "title"/"label": "Heading"/' $G/wb-model/definitions/ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34.json
```

Result: terminal 1 prints `wishem: changed AppBar.view.gen.ts`, with no prop name. `cat $G/wb-views/AppBar.view.json` shows the map with `title`. The page still shows `Wishem` in the app bar, and the browser console has no warning. (The page draws the views of `src/views/`, whose map also holds `title`.)

In terminal 2:

```bash
printf '{ "kind": "react", "componentType": "ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34" }\n' > $G/wb-views/Header.view.json
sleep 3; cat $G/wb-views/Header.view.json
```

Result: terminal 1 prints `wishem: changed Header.view.json: added heading` and `wishem: wrote Header.view.gen.ts: added heading` one time each, and no later line about `Header.view.json`. The map of `Header.view.json` maps `heading` to `fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62`, because the label was `Heading` when the generator made the map.

Press Ctrl+C in terminal 1. Result: the script ends with exit code 0.

Automated: `workbench-app/src/start.test.ts` (a label change, a new sidecar that the generator writes one time, and a rewind before a change of a label).

### 9. The stage reports a product sidecar with no prop map, and the generator corrects it

In terminal 1:

```bash
G=$PWD/.superpowers/guide-842
cp -r nodejs/wishem/sample-product/views/react $G/pv
printf '{ "kind": "react", "componentType": "ct_6af38bd9-a91d-49d9-9370-fa4e6c04769d" }\n' > $G/pv/Count.view.json
pnpm --filter @thrashplay/wishem-workbench-app start --product nodejs/wishem/sample-product/model --product-code @thrashplay/wishem-sample-product --product-views $G/pv --port 0 --hub-port 0
```

Open the address of the page, and press `Run` in the run controls. Result: the browser console has `wishem: the sidecar Count.view.json has no prop map. Run the generator to write it. No view is drawn.`, and the stage shows `The views of the product are not correct.`

In terminal 2:

```bash
G=$PWD/.superpowers/guide-842
pnpm --filter @thrashplay/wishem-workbench-app generate --model nodejs/wishem/sample-product/model --views $G/pv; echo "exit $?"
```

Result: the output has `wishem: changed Count.view.json: added count`, `wishem: wrote ClearColor.view.gen.ts: added color`, `wishem: wrote Count.view.gen.ts: added count`, and `exit 0`.

Reload the page in the browser, and press `Run` if the product construct does not run. Result: the stage draws the color box and the text `Count <n>`, and the browser console has no error about a sidecar. Press Ctrl+C in terminal 1.

Automated parts: the error of a sidecar with no map in `renderer-react/src/collect-views.test.ts`, the message of the stage in `workbench-app/src/main.test.tsx` (as on `main`), and the write of the map for a folder of the sample product in `workbench-app/src/generate.test.ts`.

### 10. The generator writes the prop map of a PixiJS sidecar and no types

```bash
G=$PWD/.superpowers/guide-842
mkdir -p $G/pixi
printf '{ "kind": "pixi", "componentType": "ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512" }\n' > $G/pixi/ClearColor.view.json
pnpm --filter @thrashplay/wishem-workbench-app generate --model nodejs/wishem/sample-product/model --views $G/pixi; echo "exit $?"
ls $G/pixi; cat $G/pixi/ClearColor.view.json
```

Result: the output has `wishem: changed ClearColor.view.json: added color` and `exit 0`. `ls` shows only `ClearColor.view.json`. The map is `{ "color": "fld_694d6cb2-97e8-444e-961e-aa76744837fb" }`.

Automated: `renderer-react/src/view-types.test.ts`.

### 11. The three renderers keep the color after a new label

```bash
pnpm build --filter "@thrashplay/wishem-workbench-app..."
pnpm --filter @thrashplay/wishem-three-renderers test:ui
```

This needs Docker. Result: each test passes. The step "`store/replace-model`, `???`" of the README table passes: after the label `???` and the value `#1d4ed8`, each picture of the React page, the PixiJS page, and the Godot application is `#1d4ed8` within 5 seconds. Before this change, that step expected `#ff00ff`.

Automated: `three-renderers/tests/three-renderers.guide.ui.test.ts`.

### 12. The Godot renderer reads the prop map

```bash
pnpm --filter @thrashplay/wishem-renderer-godot test:godot
```

This needs Docker. Result: each GDScript test passes, with the tests of a sidecar with no map (`no_props`), of a value that is not text, of the props from the map after a new label, and of the warning `field-not-defined`.

Automated: `renderer-godot/godot/tests/test_views.gd`, `test_view_warnings.gd`, `test_renderer.gd`.

### 13. Clean up

```bash
rm -rf .superpowers/guide-842
```

# The sidecars

A sidecar is a JSON file next to a code file. It attaches the code to a component type and maps prop names to fields. This topic gives the two kinds of sidecar and the rules for prop names.

## The script sidecar

The file is `<Name>.script.json`, next to `<Name>.ts` in the folder of the scripts.

```json
{
  "componentType": "ct_6af38bd9-a91d-49d9-9370-fa4e6c04769d",
  "props": { "count": "fld_ef085a2e-22ef-4409-bac4-9cd5648d0705" },
  "wish": { "text": "Count up at each tick.", "by": "designer" },
  "wishCode": "fnv1a64-510c4d99034e8332"
}
```

A sidecar with no code file is an error. A component type has one script or none.

The keys of a script sidecar:

- `componentType`: the ID of the component type of the script.
- `props`: the prop map.
- `wish`: the stored wish of the component type. It has `text` and `by`. `by` is `"designer"` or `"agent"`. The key is optional.
- `secrets`: the names of the secrets that the script needs, for example `["fake-image"]`. The agent declares the names with `sidecar.secrets` of `writeScript`. `[]` removes them. A write with no `secrets` keeps the names. A person can also add them. A value is never in a sidecar.
- `wishCode`: the mark of the stored wish and the code that `writeScript` wrote. A write sets it. Never write it by hand.

A stored wish with `by: "designer"` is never changed by the agent. The workbench writes it in a wish from the panel of the component type. A `writeScript` call keeps it. A write of new code with no new stored wish keeps the earlier `wishCode`, so the status of the script is `Hand-written`. A script with no stored wish shows `Hand-written`.

## The view sidecar

The file is `<name>.view.json`, next to the view file of the renderer.

```json
{
  "kind": "react",
  "componentType": "ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34",
  "props": { "title": "fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62" }
}
```

The entry `kind` names the renderer: `react`, `pixi`, or `godot`. A renderer ignores a sidecar of a different kind. See the topic `renderers`.

## The prop map

The entry `props` is the prop map. It maps the name of each prop to the ID of a field of the component type.

- A name matches `^[A-Za-z][A-Za-z0-9]*$`.
- Two names can map to one field.
- The empty map `{}` is correct.
- A sidecar with no prop map is an error.
- A view cannot use the names `wishem` and `key`.
- A name whose field the component type does not have gives a prop with no value, and a warning.

A script or a view gets one prop for each name of the map. A field that the map does not name gives no prop. To give a field to a script or a view, add a name for the field to `props`. The check gives no warning for a field with no name.

## How the names are made

`writeScript` and `writeView` write the sidecar with the code. Read a sidecar with `readScript` or `readView`. A write always writes a prop map: it keeps the `props` that the sidecar has, and else it writes the prop map that the check makes. A write checks the code first, and it writes nothing when the check finds a problem. This section tells you how the names in a sidecar come to be.

`checkScript` and `checkView` take a sidecar with no `props`. The check then makes the prop map from the labels of the fields of the component type, with the rule of the generator, and gives the map in the result. The check writes no file. A label that gives no usable name is a problem of the sidecar.

The generator makes the name of each prop from the label of the field: it joins the words of the label in camel case. The label `Hit points` gives the name `hitPoints`. A label that gives no usable name is an error: an empty name, a name that starts with a digit, a reserved name, or the same name for two fields.

A name never changes after the generator writes it. A new label of a field changes no name. A removed field leaves its name in the map, and the generator gives a warning.

## The generated types

The generator also writes the types of the props, next to each sidecar:

| File                   | Content                                                                                                                                                         |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `<name>.view.gen.ts`   | `Values` and `Props` of a React view. `Props` has the member `wishem`.                                                                                          |
| `<Name>.script.gen.ts` | `Props`, `Refs`, `Secrets`, and `Handlers` of a script. `Handlers` is `Script<Props, Custom, Refs, Secrets>`. `Secrets` is the union of the names in `secrets`. |

The header of a generated file says that the generator wrote it. The file only names the current label of a field in a comment, so a new label changes only the comment.

A script uses the generated types so:

```ts
import type { Script } from '@thrashplay/wishem-scripts'

interface Props {
  readonly count: number | undefined
}

type Handlers = Script<Props>

export default {
  'time/advance': ({ count }) => (typeof count === 'number' ? { count: count + 1 } : undefined),
} satisfies Handlers
```

In a real script, `Props` and `Handlers` come from `./<Name>.script.gen.js` with `import type`. `checkScript` and `checkView` make the generated file in memory, so the import is correct before the file is on the disk.

## What a change of the model does to a sidecar

A change tool changes the model only. It never changes a sidecar. After `removeComponentType` or `removeField`, the tool gives one warning for each sidecar that names the removed component type or maps a prop to the removed field. Tell the designer about each warning.

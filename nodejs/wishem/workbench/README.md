# @thrashplay/wishem-workbench

The base workbench of Wishem. It holds the first model, the first script, and a command to start it. The model has one component type, `AppBar`, and one entity with an `AppBar` component.

## Start

The `wishem` command comes from `@thrashplay/wishem-command`. Build that package before the first start.

```
pnpm build --filter "@thrashplay/wishem-*"
pnpm --filter @thrashplay/wishem-workbench start
```

The command prints the address of the link.

```
wishem: link at ws://127.0.0.1:4747/link
```

A client opens a WebSocket at that address. The protocol is in [`nodejs/wishem/hub/LINK.md`](../hub/LINK.md). The `openLink` function and the `webSocketChannel` function of `@thrashplay/wishem-hub` are a client:

```ts
import { openLink, webSocketChannel } from '@thrashplay/wishem-hub'

const socket = new WebSocket('ws://127.0.0.1:4747/link')
const link = await openLink(await webSocketChannel(socket), [{ id: 'reader', kind: 'output' }])
console.log(link.ports.reader.read().store) // the model
link.close()
```

To stop the command, press Ctrl+C.

## The model

```
model/
  definitions/
    ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34.json
  state.json
```

- `definitions/ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34.json` declares the component type `AppBar`. The component type has two fields: `title` (type `string`) and `renames` (type `number`).
- `state.json` holds one entity. The entity has one `AppBar` component. The value of the `title` field is `Wishem`. The `renames` field has no value.

## The script

```
scripts/
  AppBar.ts
  AppBar.script.json
  AppBar.script.gen.ts
```

- `AppBar.ts` is the script `AppBar`. Its handler `changed` adds 1 to `renames` when the title changes. Its handler `reset-title` sets the title to `Wishem`. The button `Reset title` of the app bar sends `reset-title`.
- `AppBar.script.json` is the sidecar. It names the component type and maps the props `title` and `renames` to their fields.
- `AppBar.script.gen.ts` holds the types of the props. The generator writes it. Do not edit it.

To change the script, edit `AppBar.ts`. To change the fields or the sidecar, write the types again:

```
pnpm --filter @thrashplay/wishem-workbench-app generate --scripts nodejs/wishem/workbench/scripts
```

The path is relative to the folder where you run the command. Add `--check` to test that the file is current.

## Change the model by hand

1. Start the command.
2. Open `model/state.json`.
3. Change the value `Wishem` to other text. Save the file.
4. Open a new link. The part `store` has the new text. You do not restart the command.

A client that stays connected gets each change as an `applied` event.

If a saved file is not correct, the command prints each problem and the model does not change. When you correct the file, the command prints that the model is correct.

## Use in code

```ts
import { modelFolder, scriptsFolder } from '@thrashplay/wishem-workbench'

console.log(modelFolder) // the absolute path of model/
console.log(scriptsFolder) // the absolute path of scripts/
```

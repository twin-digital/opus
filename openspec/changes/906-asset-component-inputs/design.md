# Design

## Context

- `core/src/store.ts` on `main` (ba91ab97): `findComponent` finds a component in the entities and then in the assets, and `withOwner(part, list, index, owner)` replaces one owner of one list. The field inputs use them (D7 of #895). The four inputs of #874 do not: `addComponent` reads only `entity`, `removeComponent` searches only `entities` and refuses an asset component with `No entity has a component with the ID "<ID>"`, `removeField` cleans only the entities, and `removeComponentType` gives its problems only for the components of the entities. An asset then gives the problems of `validateModel` (D6 of #874).
- The rewind is in the hub (`hub/src/hub.ts`, `rewind`), not in the store. The store needs no code for a rewind. A rewind replays the record from a checkpoint.
- The storage subsystem of `host-nodejs` keeps one asset file for each hash of a `bytes` value of an asset (README "The asset files"). It removes a file that no value holds, and a rewind that restores the value writes the file again with the same name. It reads only the model, so the new inputs need no change there.
- The construct manager sends `replace-model` to a product construct when the IDs of the components of an asset change (D12 of #895). No change.
- `agent`: the tool `removeComponent` passes the component ID to `remove-component`. Its description says "Removes a component from its entity.", and the topic `model-contract` says "A tool that works on components acts on the components of the entities only. A component of an asset is not an argument of a change tool." After this change, these texts are not true.

## Goals / Non-Goals

**Goals:** the four requirements of the delta `wishem/core/store`; true text in the README of `core`, the tool description, and the topic `model-contract`; an automated test of the test guide.

**Non-Goals:** an `asset` argument of the tool `addComponent`, the assets in `query`, and the topic `assets` (all #901). No change of the storage subsystem or of the construct manager.

## Decisions

### D1. add-component: the key selects the owner

The store checks the keys in this order:

1. Both `entity` and `asset` are in the payload (`in`, also with a value that is not a string): `The payload has the keys "entity" and "asset", and only one of them is allowed` at `payload`.
2. `asset` is in the payload: a string value is necessary (`The payload has no string "asset" key` at `payload`, `asset`). No asset with the ID: `No asset has the ID "<ID>"` at `payload`, `asset`.
3. Else the rules of an entity stay as they are on `main` (`The payload has no string "entity" key`, `No entity has the ID "<ID>"`).

Then the position, the new component ID (in the entities and the assets), and the validation are the same for both owners. The new part uses `withOwner`, so the other list and each other owner stay the same objects. Rejected: a new input `add-asset-component`. #894 says that the inputs are the same for both (**Agreed**), and #874 kept the names for this change.

### D2. remove-component: find the component in the two lists

`removeComponent` uses `findComponent` and `withOwner`. The refusal for an ID that no component has is `No component has the ID "<ID>"` at `payload`, `component`, the text of the field inputs (`locate`). Reason: the text `No entity has a component with the ID` is false when the store also searches the assets. The text is not part of a contract of a different package (no test outside `core` reads it). A removal that makes the model not correct (an `asset` field with `requires`) gives the problems of `validateModel`.

### D3. remove-field: the same clean step for the two lists

One function cleans a list of owners: it removes the value from each component of the type, keeps each owner with no value as the same object, and gives the same list object when no owner changed. `removeField` applies it to `entities` and to `assets`. Else the validation refuses each `remove-field` of a field that an asset holds, for example the `bytes` field of `Image`.

### D4. remove-component-type: one problem for each component, entities first

The problems come from `[...part.entities, ...part.assets]`, in the model order, with the text of an entity component: `The component type "<label>" cannot be removed, because the component "<ID>" has that type` at `payload`, `componentType`. The check is before the validation, so the problem of a field that `requires` the type comes only when no component has the type.

### D5. AddComponentPayload is a union

See "Interfaces". The current callers (`agent/src/tools/entities.ts`, tests) pass `entity` and compile with no change.

### D6. The agent texts say what the tools do

- `src/mcp.ts`, `removeComponent`: `Removes a component from its entity or its asset.`
- `guide/model-contract.md`, "The assets": replace the two sentences of the tools with: `The tool addComponent adds a component only to an entity. The tools removeComponent, setField, clearField, and setEnabled with a component ID find the component in the entities and in the assets.` (with code marks on the names).
- A test in `agent/src/tools/entities.test.ts`: `removeComponent` with the ID of a component of an asset removes it, and the result is `{ ok: true, seq }`.

Rejected: no text change. The guide must not tell the agent a false rule (#874 D14 checks the examples, not the prose).

## Interfaces

`@thrashplay/wishem-core` (`core/src/store.ts`, exported from `src/index.ts`):

```ts
export type AddComponentPayload =
  | {
      /** The ID of the entity. */
      entity: Id
      component: NewComponent
      /** The position, an integer from 0 to the number of components of the owner. Default: the end. */
      index?: number
    }
  | {
      /** The ID of the asset. */
      asset: Id
      component: NewComponent
      index?: number
    }

export interface RemoveComponentPayload {
  /** The ID of a component of an entity or of an asset. */
  component: Id
}
```

`storeInputs(id).addComponent(payload)` keeps its signature. The input types do not change.

## Data Model

No type of the model changes (`Model`, `ComponentOwner`, `Component`). No persisted entity changes: `state.json`, the definition files, and `asset-files.json` keep their forms.

## The path of an input

```mermaid
sequenceDiagram
  participant C as Link client
  participant H as Hub
  participant S as Store (product)
  participant W as Storage subsystem
  participant D as Model folder
  C->>H: product/remove-component { component: c_9d8c… }
  H->>S: apply
  alt the model after the input is correct
    S-->>H: new part (asset with one component less)
    H-->>C: { ok: true, seq }
    H->>W: changed state
    W->>D: asset-files.json, state.json, remove assets/ring.png
  else not correct
    S-->>H: InputRefusedError(problems)
    H-->>C: { ok: false, reason: "invalid", problems }
  end
  C->>H: hub/rewind { seq: S-1 }
  H->>S: replay of the record to S-1
  H->>W: changed state
  W->>D: assets/ring.png (same name), asset-files.json, state.json
```

## Examples

A submit through the link (`hub/LINK.md`) and its result, after the change:

```json
{"t":"submit","request":1,"subsystem":"raw-1","input":{"type":"product/add-component","payload":{"asset":"a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f","component":{"id":"c_5a6b7c8d-9e0f-4a1b-8c2d-3e4f5a6b7c8d","type":"ct_2835dcbe-2648-4881-90d5-75a8893d41c2","fields":{}}}}}
{"t":"result","request":1,"result":{"ok":true,"seq":1}}
```

An error, after the change:

```json
{
  "t": "result",
  "request": 1,
  "result": {
    "ok": false,
    "reason": "invalid",
    "problems": [
      {
        "message": "The payload has the keys \"entity\" and \"asset\", and only one of them is allowed",
        "path": ["payload"]
      }
    ]
  }
}
```

## Failure Modes

| Failure                                                      | Behavior                                                                                                                                                            | Recovery                      |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- |
| A payload that is not correct, an unknown owner or component | The store refuses the input with the problems of D1 and D2. The part and the record do not change.                                                                  | Correct the input.            |
| A removal that breaks a use (`requires`)                     | The store refuses the input with the problem of `validateModel`.                                                                                                    | Remove the use first.         |
| The write of the asset files fails after a removal           | The rules of the storage subsystem apply (README "The asset files"). No new failure.                                                                                | The next change writes again. |
| The same input two times                                     | `add-component` with the same component ID is refused the second time. `remove-component` of a removed ID is refused. `remove-field` of a removed field is refused. | None needed.                  |

Each input is a pure function of the part and the payload. A replay gives the same part.

## Package Impact

Each package is private, version `0.0.0`. No break of a published package.

| Package                      | Bump  | Why                                                                                                                                                     |
| ---------------------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@thrashplay/wishem-core`    | minor | The four inputs act on the assets. `AddComponentPayload` is a union (not breaking: each current payload stays correct). The refusal text of D2 changes. |
| `@thrashplay/wishem-agent`   | patch | The description of `removeComponent` and the topic `model-contract`.                                                                                    |
| `@thrashplay/wishem-command` | none  | Only a new test file.                                                                                                                                   |

Changesets, one for each distinct change:

1. `core` minor: `add-component` takes an asset in place of an entity, and `remove-component` removes a component of an asset (the refusal text for an unknown ID is `No component has the ID "<ID>"`).
2. `core` minor: `remove-field` also removes the values of the field from the components of the assets.
3. `core` minor: `remove-component-type` also refuses the removal of a component type that a component of an asset has.
4. `agent` patch: the description of `removeComponent` and the topic `model-contract` say that the tools find a component of an asset.

## Changes and issues of the same files

- #1013 (branch `1013-code-in-state`, draft PR #1059) changes `core/README.md` and `core/src/index.ts` (the code part), not `store.ts`. The change that merges second merges `main` and keeps both texts of the README. The count "eighteen inputs" is of the store only.
- #1065 (Bug, blocked by #1013) changes the write job of `model-folder-storage.ts`. This change does not touch it. Task 3 reads only the results of the write job (the files and the test lines), so it stays true when #1065 merges first.
- Other open Bug issues (#1062 `describeBytes`, #1085 a pause behind a rewind, and the rest of the open list on 2026-12-03) touch no file of this change.

## The test guide

The expected results are the results **after this change**. On `main` (ba91ab97), step 2 gives `No entity has a component with the ID "c_9d8c…"` and step 3 gives `The payload has no string "entity" key` (a probe of the store on `main`). The text of step 2 comes from `validateModel`; a probe on `main` gave it for the same model with no `Image` component (`replace-model`). Run each command from the root of the repository. Terminal 1 runs the command, terminal 2 the other commands. `RING` is the base64 text of #896 (`iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEklEQVR42mM4sUDjxAINBggFAC5OBkHZQ0R9AAAAAElFTkSuQmCC`).

Setup:

```bash
pnpm install
pnpm build --filter "@thrashplay/wishem-*"
G=$(mktemp -d)
cp -r nodejs/wishem/workbench/model "$G/model"
cp -r nodejs/wishem/sample-product/model "$G/product"
RAW=nodejs/wishem/docs/milestones/a1-construct/raw-link.mjs
REWIND=nodejs/wishem/docs/milestones/a2-time/rewind-client.mjs
H1=sha256-e10544b438d900eec0fafef3aac64a68857cd189e4ba24d0a84985931bcdd228
IMG=ct_2835dcbe-2648-4881-90d5-75a8893d41c2; BYTES=fld_88820135-b958-4773-8066-73a2691fafa5
A=a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f; CA=c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a; CN=c_5a6b7c8d-9e0f-4a1b-8c2d-3e4f5a6b7c8d
# Gives the asset A (one Image component CA with H1) and a Sprite use of A to the entity of the product.
WRITE='const f=require("fs"),p=require("path"),[d,h]=process.argv.slice(1),s=JSON.parse(f.readFileSync(p.join(d,"state.json"),"utf8"));s.entities[0].components.push({id:"c_4e5f6a7b-8c9d-4e0f-9a1b-2c3d4e5f6a7b",type:"ct_c3a7dd89-41cb-4497-bd4f-d1ccb03bdc93",enabled:true,fields:{"fld_f2d89e57-4d4d-40a1-83b6-872b605cb182":"a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f"}});s.assets=[{id:"a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f",enabled:true,components:[{id:"c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a",type:"ct_2835dcbe-2648-4881-90d5-75a8893d41c2",enabled:true,fields:{"fld_88820135-b958-4773-8066-73a2691fafa5":h}}]}];f.writeFileSync(p.join(d,"state.json"),JSON.stringify(s,null,2))'
SEND() { node $RAW --once --send "$1" | grep '"result"'; }
SEQ() { node $RAW --once | grep -o '"seq":[0-9]*' | head -1; }
```

1. `node -e "$WRITE" "$G/product" $H1`, then `mkdir "$G/product/assets"` and write `RING` to `$G/product/assets/ring.png` (`node -e 'require("fs").writeFileSync(process.argv[1],Buffer.from(process.argv[2],"base64"))' "$G/product/assets/ring.png" <RING>`). Terminal 1: `WISHEM_TEST_ASSET_EVENTS=1 node nodejs/wishem/command/dist/cli.js start "$G/model" --product "$G/product"`. Result: the line `wishem: product: 4 component types, 1 entity, 1 asset`, no problem line, and later `wishem: test: asset write of product: wrote 0, removed 0`. `ls "$G/product/assets"` prints `ring.png`.
2. A use requires the component: `SEND '{"type":"product/remove-component","payload":{"component":"'$CA'"}}'`. Result: `"ok":false` with the problem `Entity e_99969ed3-f499-4dbb-bf6d-958db4542884 has the field \"image\" of \"Sprite\", which refers to the asset \"a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f\", which has no component of the type \"Image\"`. `ls "$G/product/assets"` prints `ring.png`.
3. A second component of the asset: `SEND '{"type":"product/add-component","payload":{"asset":"'$A'","component":{"id":"'$CN'","type":"'$IMG'","fields":{}}}}'`. Result: `"ok":true`. After the next write line, `state.json` has the two components of `A` in the order `CA`, `CN`.
4. Two owners: `SEND` of the payload of step 3 with `"entity":"e_99969ed3-f499-4dbb-bf6d-958db4542884"` added. Result: `"ok":false` with `The payload has the keys \"entity\" and \"asset\", and only one of them is allowed`.
5. `SEND '{"type":"product/remove-component","payload":{"component":"'$CA'"}}'`. Result: `"ok":true`, and terminal 1 shows `wishem: test: asset write of product: wrote 0, removed 1`. `ls "$G/product/assets"` prints nothing, `grep -c $H1 "$G/product/state.json"` prints `0`, and `asset-files.json` has no entry for `CA`. Note `SEQ` as `S`.
6. Undo: `node $REWIND --seq <S-1>`. Result: `"ok":true`, and terminal 1 shows `wishem: test: asset write of product: wrote 1, removed 0`. `cmp "$G/product/assets/ring.png" "$G/product/.wishem/blobs/$H1"` prints nothing, `grep -c $H1 "$G/product/state.json"` prints `1`, and `A` has `CA` again at the first position. The restored value (`H1` in `CA`) differs from the state of step 5 (no `CA`).
7. `SEND '{"type":"product/remove-field","payload":{"componentType":"'$IMG'","field":"'$BYTES'"}}'`. Result: `"ok":true`. The definition file `definitions/$IMG.json` has `"fields": []`, `state.json` holds no `$H1`, and `ring.png` is removed (`removed 1`). Note `SEQ` as `S`, and `node $REWIND --seq <S-1>`. Result: the definition file has the field `bytes` again, `state.json` holds `$H1` in `CA`, and `ring.png` is written again (`wrote 1`).
8. `SEND '{"type":"product/remove-component-type","payload":{"componentType":"'$IMG'"}}'`. Result: `"ok":false` with two problems: `The component type \"Image\" cannot be removed, because the component \"c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a\" has that type` and the same text for `CN`, each at `["payload","componentType"]`.
9. Stop terminal 1 with Ctrl+C. Result: exit code 0. Start it again with the command of step 1. Result: no problem line; the asset has `CA` and `CN`, and `ring.png` is there.

Automated test: `command/src/cli.asset-components.guide.test.ts` does steps 1 to 9 with the helpers of `command/src/test/bytes-guide.ts` (Task 3).

## Risks / Trade-offs

- [The refusal text of D2 changes for an ID that no component has] → It is a text of an error; no code reads it. The README and the spec give the new text.
- [The agent can now remove a component of an asset with no tool to see it] → `query` gives no asset until #901; the agent gets an asset component ID only from a person or a view. The removal is an input with an undo.

## Migration Plan

No migration. A model folder keeps its form. Rollback: revert the commit; no file of a model folder holds a thing that only this change can read.

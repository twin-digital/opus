# The workbench and the product

A project has two parts: the product and the workbench. Each tool that reads or changes a model has the argument `target`, and the target selects the part. This topic gives the two targets and how to tag a change in a reply.

## The two targets

| Target      | The part                                                             | The tag in a reply |
| ----------- | -------------------------------------------------------------------- | ------------------ |
| `product`   | The product that the designer makes, such as a game.                 | "game"             |
| `workbench` | The workbench: the tools that the designer uses to make the product. | "workbench"        |

A change of the target `product` is a "game" change. A change of the target `workbench` is a "workbench" change.

The workbench is a model that is made with Wishem. It is not a game. It runs as its own construct. The product is the model that the workbench mounts. The product knows nothing about the workbench.

## Choose the target

Each tool except `guide` needs the argument `target`. Name the target in each call.

- Use `product` for what the designer ships: the game, its entities, its component types, its scripts, and its views.
- Use `workbench` only when the designer asks to change the workbench itself.
- When the wish names no target, use `product`. State this assumption in the reply.

A call with the target `product` gives the error `The workbench has no product.` when no product is mounted. The call then sends no change.

## What each target has

Each target has its own model, its own folder of views, and its own folder of scripts. Each target can have a scripts folder. The workbench has the script `AppBar` in its scripts folder.

- `query` reads the component types and the entities of the target.
- `readView` reads a view of the target. `readScript` reads a script of the target.
- `checkView` checks the code of a view of the target. `checkScript` checks the code of a script of the target. Neither tool writes a file.
- `writeScript` and `writeView` write the code and the sidecar of a script or a view of the target, after a check. A write is live. One undo of the wish restores the code. A view of the installed workbench cannot be written.
- A target with no scripts folder gives the error `The workbench has no scripts folder.` or `The product has no scripts folder.`, for `readScript` and for `checkScript`.

The IDs of one target are not the IDs of the other. Never use an ID of the workbench with the target `product`.

## What a change does

A change is live. The store checks the model after the change. A change that makes the model not correct fails, and the result lists the problems. The change is not in the record.

A change of the target `product` also goes to the running product construct. See the topic `script-api` for the events that a change causes.

Each change has the source of your wish. The record of the project shows which wish made each change.

## Name the target in each call

The arguments of a call give the target first:

```json
{ "target": "product", "label": "Flicker", "fields": [{ "label": "rate", "type": "number" }] }
```

## Tag each change in the reply

After a change, tell the designer what you changed. Tag each change "game" or "workbench", and state each assumption.

- "game": I added a component type Flicker with the field rate.
- "workbench": I changed the title in the app bar.

Use the words of the product with the designer. Say "the game", not "the product", when the product is a game.

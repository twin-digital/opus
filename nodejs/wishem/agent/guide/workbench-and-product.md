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
- `writeScript` and `writeView` write the code and the sidecar of a script or a view of the target, after a check. A write is live. One undo of the wish restores the code. `editScript` and `editView` change parts of the code, and the same rules apply. A view of the installed workbench cannot be written. `removeScript` and `removeView` remove a script or a view of the target. One undo of the wish brings it back. A view of the installed workbench cannot be removed.
- A target with no scripts folder gives the error `The workbench has no scripts folder.` or `The product has no scripts folder.`, for `readScript` and for `checkScript`.

The IDs of one target are not the IDs of the other. Never use an ID of the workbench with the target `product`.

## The files of the project

Two tools read the files of the project folder. Neither tool has the argument `target`.

- `listProjectFiles` lists the files and the folders of the project folder, or of one folder of it, with the size of each file.
- `readProjectFile` reads the current text of one text file of the project folder, from the disk.

When the wish names a file of the project, read it with `readProjectFile` before you use its content. Do not guess the content. Use `listProjectFiles` to find the file.

The two tools write nothing. They refuse:

- a path outside the project folder, and a link that leads out of it
- a file that can hold a secret
- a file that git ignores
- a file that is not UTF-8 text, and a file that is too large

Read each part of the model with the tool for that part:

- Read the model with `query`, not from its files.
- Read a script with `readScript` and a view with `readView`.
- `readProjectFile` is not the tool for code of the model. Use it for a data file of the project, or for a file that the designer edits by hand.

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

After your last change, call `reply`. Call it with the text of the reply, each change, and each assumption. A change has a `target` and a `text`. The tag of the target `product` is "game". The tag of the target `workbench` is "workbench".

- Give one change for each target that the wish changed.
- Give no change for a target that the wish did not change. The call gives an error that names the target.
- Call `reply` after your last change. A change after the call of `reply` needs a new call.
- `reply` changes nothing in the project.

```json
{
  "text": "The color fill flickers.",
  "changes": [{ "target": "product", "text": "The script Color picks a warm color two times a second." }],
  "assumptions": ["Two times a second."]
}
```

Use the words of the product with the designer. Say "the game", not "the product", when the product is a game.

## The panel of a component type

The place line `The place of the wish: the panel of the component type <ID> of the <target>.` means that the designer made the wish in the panel of that component type. The text of the wish is the stored wish of that type.

Before you start, the workbench writes the text into the script sidecar of the type, as `wish` with `by: "designer"`. It writes only the sidecar. It writes nothing for a type with no script. Do this:

1. Call `readScript` for the script of the type. Keep each hand edit that the wish does not change.
2. Call `writeScript` for that script, also when the code does not change. The write sets the `wishCode` of the sidecar, and the stored wish of the designer stays in the sidecar.
3. For a type with no script, call `writeScript` with a new script and the argument `sidecar`. The write stores the text of the designer.
4. Give no argument `wish` in this place. A call with the argument `wish` fails.

The workbench writes the stored wish as a change of the wish. So the reply of a wish from the panel tags that change, also when `writeScript` changes no code. The tag is "game" for the target `product` and "workbench" for the target `workbench`. A reply with no tag fails.

## The stored wish of a type

In a wish from the wish box, give the argument `wish` of `writeScript` or `editScript` for each script that you write or edit for a component type that has no stored wish of the designer. The argument is the whole description of what the script does after the write, in the words of the designer. The write stores it with `by: "agent"`, and it replaces the earlier stored wish of the agent.

The call fails when the code changes and the argument is missing, for a new script, for a type that the same wish added, or for a type with a stored wish of the agent. A call with the argument for a script whose stored wish has `by: "designer"` fails.

When a write changes the code of a script with a stored wish of the designer, or of an older script with no stored wish, the status of the script is `Hand-written` until a wish from the panel of that type writes it again.

A script that has a stored wish of the designer stays in agreement with that wish in a wish from the wish box. When a change makes it not agree, say in the reply that the stored wish of that type no longer agrees.

## The context of a wish

The text of a wish can start with the context of the wish. The context has up to three lines:

- `The place of the wish:` tells where the designer made the wish.
- `The selection:` lists the items that the designer selected. Each item has the form `<target>:<entity ID>`, for example `product:e_7b1c2d3e-4f50-4a61-8b72-9c83d4e5f607`. That item is the entity of that ID in the product.
- `The last turns:` gives the earlier wishes and replies of the designer.

Use the target of a selected item for a change of that entity.

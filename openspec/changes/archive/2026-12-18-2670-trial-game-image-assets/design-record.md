# Design record

Text moved out of design.md. No implementer needs it.

## The dry runs

What the dry runs did: at the first wish for an image asset, the agent added `width` and `height` to the type `Image` with new random field IDs (`addField`), and the image pipeline then adopted all 13 slot assets. The agent also made a new asset with the name of the slot and a new file, which is not the slot asset. In dry run 2 the designer used one more wish to move the pipelines to the slot assets after the final check said `from a file`. In dry run 3 the agent reported two assets named `player-ship`, and the next wish removed the duplicate.

## Alternatives of D1

Alternatives:

- Make `width` and `height` optional in `IMAGE_REQUIRES`. This changes the contract of the image pipeline for all products, and the pipeline writes the size to those fields at a restore (`restore.ts`).
- Tell the agent in its guide to ask before it changes a type. This adds a question to each first image wish of each project with an older type, and it does not make the slot assets image assets.

## Alternative of D2

Alternative: no names, and the agent finds a slot by its file. The query tools of the agent list assets by name, and the dry runs show that the agent made a duplicate when the slot had no name.

## Alternative of D5

Alternative: a gate at submit that refuses a run with a type change. The designer may have a reason to add a type, and a gate stops a paid run. A measure shows the change and stops nothing.

## Findings outside the scope

These are for the lead. This change does not do them.

- `newImageAsset` accepts a name that another asset has. In dry run 3 the agent made a second asset `player-ship`. With D2 the agent sees the slot name, but the action still permits a duplicate.
- In dry run 2 the agent moved a paid `Generate` picture to another pipeline with its price and run record (wish replies, "I copied in the picture you already paid for … with its prompt, settings, price and run record"). The measure `image cost of a result` can then count one paid picture two times.

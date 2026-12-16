# Design record

This file holds the text that no implementer needs: the options of the look, and the alternatives that the plan did not take.

## The look of the message

The rule of `openspec/config.yaml` asks for two or three options of the look, and a choice of the owner. The lead agent chose option A (autonomous-flow.md, "When to ask the owner"); the review issue of the milestone records it.

- **A (recommended): the message takes the place of the lists.** The select `Model` stays. Below it, a callout of the variant `danger` with the title `The model on the disk is not correct`, and the button `Show problems`. No empty list shows. Reason: an empty entity list with `New entity` says that the product is empty and invites a change that the store refuses. The callout and the button are catalog components, so no new token.
- **B: a neutral zero state.** The zero state of the catalog with the label `Product` and the same text, and the button below it. Calm, but the zero state reads as "nothing yet", not as a fault that needs a repair.
- **C: a callout above empty lists.** The lists stay, empty and disabled, with the callout above them. The person sees the usual layout, but the disabled controls add noise, and each control needs its own disabled reason.

## Alternatives that the plan did not take

- A flag of the process outside the record for the hold. A rewind across the load would restore the empty store with the flag `loaded`, and the storage would write the empty model to the files (D1).
- A "not loaded" mode inside the model folder storage. The storage needs `first` and `firstBytes` to build its table of asset files; a separate loader keeps that code as it is and attaches the storage at the first load.
- The same source `product-files` for the load and for the storage. Two ports cannot have one ID, and the loader must send a load again after a rewind while the storage is attached.
- A start of the held product with the last correct model from `.wishem/`. The workbench keeps no copy of the last correct model, and the issue asks for an empty model.

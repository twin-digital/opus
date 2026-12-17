---
issue: https://github.com/twin-digital/opus/issues/1663
milestone: https://github.com/twin-digital/opus/milestone/43
---

# Proposal

## Why

A `state.json` or a definition file of the product with a fault at the start stops the workbench: `the model is not correct, so the workbench did not start`. A person who closes the workbench after a bad save cannot open it again to see the problem (findings F5 and F6 of the review #1613). The person must never need the terminal to learn why nothing changed. #1636 gives the problems panel, and #1637 starts the workbench with a product script that cannot be loaded. This change does the same for the model of the product.

This change is applied after #1637 merges. It uses the part `problems`, the problem list, the key `model`, and the rows of the model files of #1636 with no change. It uses the line `wishem: the workbench starts with this problem; the problems panel shows it` of #1637.

## What Changes

- When the model folder of the product is not correct at the start, the workbench starts with an empty model of the product. The terminal shows each problem as before, then two lines: the product is empty until its files are correct, and the workbench starts with the problem.
- A new part `product-load` of the workbench construct says whether the store `product` holds the model of the disk. While it does not, the store `product` refuses each change, and the construct list refuses the start of a product construct. A wish gets a refusal with a text that the agent can read.
- While the product is not loaded, the workbench writes no file of the product model folder. The files of the person are never replaced by the empty model.
- The problem list holds the problems of the files under the key `model`, and one row of the severity `message` that says that the product is empty until the files are correct.
- When the person repairs the file, the workbench reads the folder, loads the model, and the rows leave, with no restart. The model folder storage of the product then starts as it does today.
- The product panel shows a message in place of its lists, with a button `Show problems` that opens the problems panel. Run is disabled, and the run bar shows the reason.
- A model folder of the workbench itself that is not correct, and a product folder that does not exist, still stop the start. `wishem start` and `wishem build` refuse such a product with the same lines as before.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/workbench/start`: the start continues with a product model that is not correct.
- `wishem/host-nodejs/model-folder`: the held product: the start, the rows, no write, the load after a repair, and a rewind across the load.
- `wishem/core/store`: a held store refuses each change until its loader replaces the model.
- `wishem/workbench/construct-list`: the start of a product construct waits for the product model.
- `wishem/workbench/product-panel`: the message of a product model that is not correct.
- `wishem/workbench/run-controls`: Run is disabled while the product model is not correct, with the reason.
- `wishem/design-system/component-catalog`: the look of the message and of the reason of Run, and their specimens in the style guide.

## Impact

- Packages: `core` (the part and the hold of a store), `construct-manager` (the construct list), `host-nodejs` (`startConstruct` and the product loader), `workbench-app` (the start script, the product panel, the run bar, the dock, and the style guide), `@thrashplay/wishem` (`wishem workbench` gets the same start). `command` does not change.
- No new process, container, store, or package. The workbench construct has one more part.

## ADDED Requirements

### Requirement: The terminal shows the assets that a task result adds

For each new asset of a task result, the terminal SHALL show `wishem: the script <name> added the asset <asset ID> (input <seq>, <type>)`, with ` in the product` after the asset ID for a new asset of the product. No line SHALL show after `hub/rewind`.

#### Scenario: A candidate and a product asset

- **WHEN** the result of the task `generate` of `Generator` (input 9) adds `a_1` to the workbench and `a_p` to the product
- **THEN** the terminal shows `wishem: the script Generator added the asset a_1 (input 9, tasks/result)` and then `wishem: the script Generator added the asset a_p in the product (input 9, tasks/result)`

### Requirement: A workbench task adds assets to the workbench and to the product

A task of a workbench script SHALL be able to add a candidate asset to the workbench model and a new asset to the product, and to refer to them in the same result. The storage subsystems SHALL write both models, and the construct manager SHALL send the new product asset to each running product construct. A rewind and a replay SHALL add no new asset, make no new ID, and send no request.

#### Scenario: The first and the second result

- **WHEN** the generator has no `target`, and the designer sends `generate` two times to the fake image service with `--sequence`
- **THEN** the workbench has two candidates, `outputs` lists both, `picked` is the second, the product has one new asset whose image holds the second hash, the construct `play` holds that asset, and the service logged two requests

#### Scenario: A rewind and a replay

- **WHEN** the designer rewinds the workbench to the input before the second `generate`, and a new hub replays the record
- **THEN** after the rewind the workbench has the first candidate only, with its first ID, and the product image holds the first hash; the replay gives the models of the first hub with the same IDs; the service logged no new request

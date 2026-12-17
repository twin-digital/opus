# Spec Delta

## ADDED Requirements

### Requirement: A load part says whether a store holds the model of its files

The core package SHALL give a model subsystem for a load part, with the ID `product-load` unless the code that makes it gives a different ID. Its part SHALL be `{ "loaded": true }` or `{ "loaded": false }`, as the code that makes it gives. An input `<store>/replace-model` from the named loader source SHALL set it to `{ "loaded": true }`. Each other input SHALL keep the part.

#### Scenario: The load

- **WHEN** the part is `{ "loaded": false }`, and the source `product-loader` sends `product/replace-model` with a correct model
- **THEN** the part is `{ "loaded": true }`, and the part `product` holds that model

#### Scenario: A replace from a different source

- **WHEN** the part is `{ "loaded": false }`, and the source `page-1-input` sends `product/replace-model`
- **THEN** the hub refuses the input, and the part stays `{ "loaded": false }`

#### Scenario: A rewind across the load

- **WHEN** the load was the input 4, and a rewind goes to the input 3
- **THEN** the part is `{ "loaded": false }`, and the part `product` is the empty model

### Requirement: A held store refuses each change until its loader replaces the model

A store that is held by a load part SHALL refuse each input while that part is `{ "loaded": false }`, except `<store>/replace-model` from the loader source. The refusal SHALL have the reason `invalid` and one problem with the text `The model of the product on the disk is not correct, so the product cannot change. Repair the file that the problems panel names.` While the part is `{ "loaded": true }`, the store SHALL apply each input as a store that is not held.

#### Scenario: An entity while held

- **WHEN** the load part is `{ "loaded": false }`, and a client sends `product/add-entity`
- **THEN** the hub refuses the input with that problem, and the part `product` does not change

#### Scenario: A write of a script while held

- **WHEN** the load part is `{ "loaded": false }`, and an input of the update subsystem holds a write to the store `product`
- **THEN** the hub refuses the input, and the part `product` does not change

#### Scenario: An entity after the load

- **WHEN** the load part is `{ "loaded": true }`, and a client sends `product/add-entity` with a new entity
- **THEN** the part `product` holds the entity

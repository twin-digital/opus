# Spec Delta

## ADDED Requirements

### Requirement: startConstruct can wrap the store product

`startConstruct` SHALL take the optional `wrapProduct(store)`, which gives the model subsystem that the hub gets in place of the store `product`. The result SHALL have the ID `product`. The option SHALL have no effect when no product is mounted. The storage subsystem of the product SHALL write the part `product`.

#### Scenario: A wrapped product store

- **WHEN** `startConstruct` runs with a product and `wrapProduct` gives a wrapped store with the ID `product`
- **THEN** the hub has that subsystem at the place of the store `product`, after the subsystems of the store `store`, and a change of the part `product` gives a write of the `state.json` of the product folder

#### Scenario: No product

- **WHEN** `startConstruct` runs with `wrapProduct` and no product
- **THEN** `wrapProduct` is not called, and the joined state has no part `product`

#### Scenario: A result with a different ID

- **WHEN** `wrapProduct` gives a subsystem with the ID `store`
- **THEN** `startConstruct` rejects with an error that names the ID `product`, and opens no server

## MODIFIED Requirements

### Requirement: startConstruct can wrap the store

`startConstruct` SHALL take the optional `wrapStore(store)`, which gives the model subsystems that the hub gets in place of the store `store`; the last one has the ID `store`. The store that `wrapStore` gets SHALL have the byte index `bytes`, and each subsystem of the list SHALL be after the byte index `bytes` in the order of the hub.

#### Scenario: A wrapped store

- **WHEN** `wrapStore` gives `[update, wrappedStore]`
- **THEN** the hub has the model subsystems `bytes`, `update`, and `store` in this order, followed by the byte index `product-bytes` and the store `product` when a product is mounted, and then the other subsystems, and the storage subsystem writes the part `store`

#### Scenario: No option

- **WHEN** `startConstruct` runs with neither option
- **THEN** the hub has the byte index `bytes` and then the store `store` as its first model subsystems, followed by the other subsystems, and the link serves before the hub starts

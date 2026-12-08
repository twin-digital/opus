## MODIFIED Requirements

### Requirement: A link carries the assets of a store

A client of a link to a hub with a store SHALL get the assets of the store in the part of its `welcome` message, and the changes of the part `store` (the whole part or a patch) after each input that changes an asset. An input that a client of a link sends SHALL be able to add, change, and remove an asset.

#### Scenario: The welcome message

- **WHEN** a client connects to the link of a hub whose store holds one asset
- **THEN** the part `store` of the `welcome` message holds that asset with its components

#### Scenario: An input through the link

- **WHEN** a client of the link sends `store/add-asset`
- **THEN** the result is accepted, and the `applied` message holds the changes of the part `store` with the new asset: the whole part or a patch

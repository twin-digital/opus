## MODIFIED Requirements

### Requirement: scriptWrites gives the script of each write

`scriptWrites(part, store)` of `@thrashplay/wishem-update` SHALL give one item for each `set-field` and `clear-field` item of `writes` of the part `update`, in the order of `writes`, with `script`, `component`, `field`, and `value` (`undefined` for a `clear-field`), and `store`: the `store` of the write, or the argument `store` (default `store`) for a write with no `store`. It SHALL give no item for an `add-asset` write. It SHALL give an empty list for a part with no write of a field.

#### Scenario: A write of a script

- **WHEN** the part `update` has one `set-field` write of `AppBar` for the field `renames` with the value `1`
- **THEN** `scriptWrites` gives one item with the script `AppBar`, that component, that field, and the value `1`

#### Scenario: A cleared field

- **WHEN** the part `update` has one `clear-field` write of `AppBar`
- **THEN** the item has the value `undefined`

#### Scenario: A write into the product

- **WHEN** the part `update` has one write with `store: 'product'`
- **THEN** the item of `scriptWrites` has `store: 'product'`

#### Scenario: A write into the own store

- **WHEN** the part `update` has one write with no `store`, and the caller gives no argument `store`
- **THEN** the item of `scriptWrites` has `store: 'store'`

#### Scenario: A new asset

- **WHEN** the part `update` has one `add-asset` write and one `set-field` write
- **THEN** `scriptWrites` gives one item, for the `set-field` write

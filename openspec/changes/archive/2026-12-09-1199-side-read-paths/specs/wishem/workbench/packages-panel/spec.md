# Spec Delta

## ADDED Requirements

### Requirement: The workbench entries of the callout New versions

The line of the workbench entries of the callout `New versions` SHALL be `Save a workbench script to load <it|them> in the workbench scripts.` A restart of the workbench script process SHALL remove the entries of the workbench from `restart` of the install status. The callout then shows only the line of the product, or no callout when no entry stays.

#### Scenario: A changed version of the workbench

- **WHEN** the part has the status `installed` with `restart` `[{ side: 'workbench', name: 'png' }]`
- **THEN** the callout names `png (workbench)`, says `Save a workbench script to load it in the workbench scripts.`, and has no text `Restart the workbench`

#### Scenario: The callout after a restart of the workbench scripts

- **WHEN** the part has `restart` `[{ side: 'product', name: 'noise' }, { side: 'workbench', name: 'png' }]`, and the workbench script process starts again
- **THEN** the install status has `restart` `[{ side: 'product', name: 'noise' }]`, and the callout names only `noise (product)` and says `Press Stop and Run to load it in the product.`

#### Scenario: No callout after a restart of the workbench scripts

- **WHEN** the part has `restart` `[{ side: 'workbench', name: 'png' }]`, and the workbench script process starts again
- **THEN** the install status is `installed` with no `restart`, and the panel shows no callout `New versions`

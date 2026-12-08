# Spec Delta

## ADDED Requirements

### Requirement: The callout New versions after a restart of play

A restart of `play` (see `wishem/workbench/construct-manager`) SHALL remove the entries of the product from `restart` of the install status. The callout `New versions` then shows only the line of the workbench, or no callout when no entry stays.

#### Scenario: The callout after a restart of play

- **WHEN** the part has `restart` `[{ side: 'product', name: 'noise' }, { side: 'workbench', name: 'png' }]`, and `play` starts again
- **THEN** the install status has `restart` `[{ side: 'workbench', name: 'png' }]`, and the callout names only `png (workbench)` and says `Save a workbench script to load it in the workbench scripts.`

#### Scenario: No callout after a restart of play

- **WHEN** the part has `restart` `[{ side: 'product', name: 'noise' }]`, and `play` starts again
- **THEN** the install status is `installed` with no `restart`, and the panel shows no callout `New versions`

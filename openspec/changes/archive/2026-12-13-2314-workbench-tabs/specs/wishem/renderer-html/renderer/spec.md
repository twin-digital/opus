# Spec Delta

## ADDED Requirements

### Requirement: The renderer can draw a list of top-level entities

A page SHALL be able to give the renderer a list of entity IDs. With a list, the renderer SHALL draw at the top level only the entities of the list that it would draw with no list, in the order of the entities of the part `store`. A held entity SHALL still draw in the picture of its holder. With no list, the renderer SHALL draw each top-level entity (see "The renderer draws each component that has a view").

#### Scenario: A list of one entity

- **WHEN** the part `store` has the entities `a` and `b`, each with a component that has a view, and the page gives the list `b`
- **THEN** the renderer draws only the picture of `b`

#### Scenario: A held entity in the list

- **WHEN** the entity `list` holds the entity `task` through a reference field of its view, and the page gives the list `list`
- **THEN** the renderer draws `task` in the picture of `list`

#### Scenario: A held entity alone

- **WHEN** the page gives the list `task`, and `task` is held by `list`
- **THEN** the renderer draws nothing

### Requirement: The list of the drawn entities

The React renderer package SHALL give a function that takes the table of views and the part `store`, and gives the IDs of the top-level entities that the renderer draws with no list: each entity that is not held and that has at least one enabled component with a view, in the order of the entities.

#### Scenario: A disabled entity and a held entity

- **WHEN** the part `store` has the entities `a` (a view), `b` (disabled, a view), `list` (a view that holds `task`), `task` (a view), and `c` (no view)
- **THEN** the function gives `a` and `list`

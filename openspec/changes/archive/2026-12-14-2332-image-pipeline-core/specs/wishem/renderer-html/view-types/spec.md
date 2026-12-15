## ADDED Requirements

### Requirement: The member of a component-list field is a list of strings

The generated type `Props` SHALL give a member of a `component-list` field the type `readonly string[] | undefined`, and the type `Values` SHALL give it the type `readonly string[]`. The React renderer SHALL give a view the value of the field as it is: the list of the IDs.

#### Scenario: A view of a type with a list of components

- **WHEN** the generator runs for a sidecar whose prop map names the field `stages` of the type `component-list`
- **THEN** the member `stages` in `Props` is `readonly string[] | undefined`, and in `Values` it is `readonly string[]`

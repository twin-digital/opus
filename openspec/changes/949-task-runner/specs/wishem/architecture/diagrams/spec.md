# Spec Delta

## ADDED Requirements

### Requirement: The diagrams show the services that a task calls

The system context diagram and the container diagram SHALL show the external system "Network service". Each relationship to it SHALL have the label "Calls the service of a task [HTTP, HTTPS]". In the container diagram, the workbench script process, the product construct process, and the construct process of a product build SHALL each have that relationship, and their table rows SHALL say that they run tasks.

#### Scenario: The context diagram

- **WHEN** a person reads the system context diagram
- **THEN** it shows "Network service" as an external system, and its description names "Network service" in the list of the external systems that Wishem connects to

#### Scenario: The container diagram

- **WHEN** a person reads the container diagram
- **THEN** it shows three relationships to "Network service" with the label "Calls the service of a task [HTTP, HTTPS]", and `node nodejs/wishem/docs/architecture/render.mjs --check` passes

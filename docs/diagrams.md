# Diagrams

This guide gives the rules for each diagram in the repository. A diagram in a temporary context is quick to write and to change. A diagram in permanent documentation has high quality and stays correct.

The [`diagrams` skill](../.claude/skills/diagrams/SKILL.md) gives the procedure to make an SVG diagram.

## The form of a diagram

| Context                                                                                                                  | Form                                |
| ------------------------------------------------------------------------------------------------------------------------ | ----------------------------------- |
| Temporary: a conversation, a scratch file, a GitHub issue, a pull request, or an OpenSpec proposal, design, or task list | Mermaid                             |
| Permanent: a `docs/` folder, web content, a user manual, and similar content                                             | A rendered SVG file of high quality |

- Use Mermaid in a temporary context. Do not make an SVG file for it.
- Use an SVG file in permanent documentation. Do not put a Mermaid block in it.
- An OpenSpec specification in `openspec/specs/` does not hold a diagram. It names the diagram as a requirement. See [The specification names each diagram](#the-specification-names-each-diagram).

## Architecture diagrams use the C4 model

Architecture diagrams use the standard [C4 model](https://c4model.com/).

### The terms

- **Person:** a human who uses the product. Give the role, not the name of a person.
- **Software system:** a product of this repository, or an external system that a product connects to. A product is the unit of `openspec/specs/<product>/`.
- **Container:** a process, a service, a deployable unit, a browser application, or a store of persisted data. A library package is not a container. A container is not a Docker container.
- **Component:** a part of one container, such as a module, a folder of modules, or a group of functions with one purpose.
- **Relationship:** a connection between two elements. It has a direction and a label.

### The diagrams of a product

| Diagram                                                      | C4 name                          | Rule                                                                                                                                                                       |
| ------------------------------------------------------------ | -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The users of the product and the systems that it connects to | System context (level 1)         | Required                                                                                                                                                                   |
| The runtime units, the stores, and their connections         | Container (level 2)              | Required                                                                                                                                                                   |
| The primary path of the product                              | Dynamic diagram                  | Required, one for each product                                                                                                                                             |
| A different flow                                             | Dynamic diagram                  | Optional. The author decides.                                                                                                                                              |
| The parts of one container                                   | Component (level 3)              | Optional. Only for a container that a new reader must understand.                                                                                                          |
| The packages and their dependencies                          | Package dependency view (not C4) | Required for a product with an architecture document and two or more packages that depend on one another. See [The package dependency view](#the-package-dependency-view). |
| Classes and functions                                        | Code (level 4)                   | Not drawn by hand                                                                                                                                                          |

A dynamic diagram shows the elements of one flow and numbers each relationship in the order of the flow.

### The package dependency view

The package dependency view is not a C4 diagram. It shows the packages of a product and the dependencies between them. A product needs it when the product has an architecture document and two or more packages that depend on one another.

- **Source.** A script makes the view from the `package.json` files of the packages. Do not draw it by hand.
- **Layers.** Each package sits on a card in a layer band. A runtime dependency goes down to a lower layer or row.
- **Arrows.** Each runtime dependency has one arrow. An arrow crosses no card. Two arrows share no line. An arrow has no label chip. The legend gives the meaning of the arrow.
- **Test dependencies.** The card of a package shows its test dependencies as text.
- **Version packages.** A package that depends on the other packages only for a version bump is not in the package view. It has no card and no arrows. The architecture document names it below the table of the packages.
- **Check.** A check fails when a file of the view is out of date. For Wishem, the command is `node nodejs/wishem/docs/architecture/render.mjs --check`.

### Entity diagrams

The C4 model does not show data. An entity diagram is a supplementary diagram of the architecture document. It is not a C4 level.

| Diagram                                     | Rule                                                   |
| ------------------------------------------- | ------------------------------------------------------ |
| The entities of one store of persisted data | Required, one for each store (each C4 store container) |
| Domain types that are not persisted         | Optional. The author decides.                          |

- **Level.** An entity diagram is conceptual. It shows the entities, the relationships with their cardinality, and the keys. It does not show the other fields or their types. The schema in the code and the prose next to the diagram give the fields. Do not draw a diagram with each field by hand.
- **Notation.** Each entity is a card with its name and its key or keys. Each relationship is a line with a cardinality mark at each end. A relationship has a short label only when it needs a name. The legend explains each cardinality mark.
- **Names.** The name of each entity and each key is the name in the schema.
- **Updates.** A change that adds, removes, or renames an entity or a relationship in a store updates the entity diagram of that store.
- **Temporary context.** The Mermaid form is an `erDiagram` for a persisted schema and a `classDiagram` for domain types, as the `design` rules of `openspec/config.yaml` require. The `erDiagram` of an OpenSpec design may show key fields, as that rule says.

### The notation

- Each element shows three items: its name, its type and technology in brackets (for example `[Container: Node.js]`), and a one-line description.
- Each relationship has a direction and a label. The label is a short verb phrase. Add the protocol or the technology when it helps the reader, for example `Sends snapshots [SSE]`.
- Each diagram has a title that gives its type and its scope, for example `Container diagram: <product>`.
- Each diagram has a legend. The legend explains each shape, color, and line style.
- A box that holds other elements shows the boundary of a software system or a container. Its label gives the name and the type.

### Text in a C4 diagram

The C4 notation sets the text limit of an element. An element has its name, its type and technology, and one short line of description. A relationship has one short label. Do not add more text than that. Put each other detail in the prose next to the diagram.

### C4 in a temporary context

In a temporary context, a C4 diagram is a Mermaid `flowchart` with subgraphs. A subgraph is a boundary. Each node holds the three items of the element. Put the title in the frontmatter. Do not use the Mermaid `C4Context` family of diagram types.

```mermaid
---
title: 'Container diagram: example product'
---
flowchart LR
  user["<b>Editor</b><br/>[Person]<br/>Writes and publishes pages."]
  subgraph product["Example product [Software System]"]
    web["<b>Web app</b><br/>[Container: React]<br/>Shows the editor and the pages."]
    api["<b>API</b><br/>[Container: Node.js]<br/>Reads and writes pages."]
    db[("<b>Database</b><br/>[Container: SQLite]<br/>Holds the pages.")]
  end
  mail["<b>Mail service</b><br/>[Software System]<br/>Sends email."]
  user -- "Edits pages [HTTPS]" --> web
  web -- "Calls [JSON/HTTPS]" --> api
  api -- "Reads and writes [SQL]" --> db
  api -- "Sends notices [SMTP]" --> mail
```

In Mermaid, the type in brackets on each element is the legend. Add a `Legend` subgraph when the diagram uses a color or a line style that has a meaning.

## The architecture document

### When a product needs one

- A product gets its first architecture document when it first has two containers.
- An OpenSpec change adds or updates the architecture document of its product when the change adds, removes, or moves an element or a relationship at the context level or at the container level.
- An OpenSpec change updates the entity diagram of a store when the change adds, removes, or renames an entity or a relationship in that store.
- Other changes inside one container need no change to the architecture document.
- `openspec/config.yaml` states these rules for OpenSpec changes.

### Where it is

The architecture document is the folder `architecture/` in the `docs/` folder of the product:

| Product                           | Folder                                 |
| --------------------------------- | -------------------------------------- |
| A package group, such as `wishem` | `nodejs/<product>/docs/architecture/`  |
| A package under `nodejs/apps/`    | `nodejs/apps/<app>/docs/architecture/` |
| `opus` (repository-wide behavior) | `docs/architecture/opus/`              |

The folder holds these files:

- `README.md`: the architecture document.
- `<diagram>-light.svg` and `<diagram>-dark.svg`: the two files of each diagram. Use the names `context`, `containers`, `dynamic-<flow>`, `components-<container>`, `packages`, and `entities-<store>`.
- `render.mjs`: the script that writes the SVG files.

### What the document holds

For each diagram, in the order of the C4 levels, then the package dependency view, then the entity diagrams:

1. A heading with the title of the diagram.
2. The diagram, in a `picture` element that selects the file for the theme of the reader. The `alt` text says what the diagram shows.
3. Prose that carries the detail. The diagram tells the story. The prose explains it.
4. A table of the elements: the name, the type and technology, and the responsibility of each element. For a container, give the packages or the folder. For an entity diagram, give each entity, its purpose, and the file of its schema.

At the end, the document links to the specification that names its diagrams and tells how to run `render.mjs`.

## The specification names each diagram

Each product that has an architecture document has the capability `<product>/architecture/diagrams` in `openspec/specs/`. The capability has one requirement for each diagram that a rule above requires. Thus a later change that alters the architecture must also change the diagram.

A requirement gives the type (a C4 type, or entity diagram), the scope, and the file of the diagram. Its scenario ties the diagram to the architecture or to the data, for example "WHEN a change adds an entity to the store THEN the entity diagram shows it". A container diagram example:

```markdown
### Requirement: The container diagram

The architecture document SHALL hold a C4 container diagram of the example product, in `nodejs/example/docs/architecture/containers-light.svg` and `containers-dark.svg`. The diagram SHALL show each container of the product and each relationship between the containers.

#### Scenario: A change adds a container

- **WHEN** a change adds a container to the product
- **THEN** the container diagram shows the new container and its relationships
```

## The quality of an SVG diagram

An SVG diagram in permanent documentation obeys these rules. The [`diagrams` skill](../.claude/skills/diagrams/SKILL.md) gives the procedure and the checks.

- **One description.** A script writes each diagram from one description. The script writes a light file and a dark file from the same description. Do not edit an SVG file by hand.
- **Colors.** The colors come from the design tokens of the product. Use one accent color with intent, for the primary path or the element in focus.
- **Fonts.** Use the system font stack. Do not embed font data.
- **Look.** Use cards with round corners on a quiet surface, soft borders, and clear space between elements. Use few text sizes. Use tinted containers for a group or a boundary. Use small, simple line icons. Put an arrow label on a small chip on the line.
- **Text.** Use only the text that the notation requires. Do not write sentences in the diagram.
- **Arrows.** Each arrow has a minimum visible line length. The minimum is larger when a label sits on the arrow. The script fails when an arrow is too short.
- **Fit.** The script fails when a label does not fit in its shape.
- **Determinism.** The script writes the same files on each run.
- **Accessibility.** Each SVG file has a `title` and a `desc`.
- **Correctness.** The direction of each arrow agrees with the code.
- **Review.** Before the work is complete, the author makes an image of each file on the page color of each theme and looks at it.

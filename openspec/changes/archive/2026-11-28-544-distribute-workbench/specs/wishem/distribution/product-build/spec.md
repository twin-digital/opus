# Spec Delta

## MODIFIED Requirements

### Requirement: Each archive has the notices

`NOTICE.txt` SHALL hold the line `All rights reserved.` and SHALL name Wishem. `THIRD-PARTY-NOTICES.txt` SHALL hold, for each third-party package that a bundle of the build holds, its name, its version, and the text of its licence file. A package of Wishem (a package whose name starts with `@thrashplay/wishem-`) SHALL never be a third-party package, also when it is in a `node_modules` folder.

#### Scenario: The notices of the sample product

- **WHEN** a person reads the notices of a build of the sample product with a page
- **THEN** `NOTICE.txt` holds `All rights reserved.`, and `THIRD-PARTY-NOTICES.txt` names `react`, `react-dom`, and `ws`, each with the text of its licence

#### Scenario: The notices of a build from an installed workbench

- **WHEN** a person reads the notices of a build that the `wishem build` of an installed workbench wrote
- **THEN** `NOTICE.txt` holds `All rights reserved.`, `THIRD-PARTY-NOTICES.txt` names `react`, `react-dom`, and `ws`, and it names no package whose name starts with `@thrashplay/wishem-`

## ADDED Requirements

### Requirement: The command builds a product from an installed workbench

The `wishem build` of an installed workbench SHALL build a product of a project outside the repository, with no checkout and no pnpm. The product build SHALL be the same as a build from a checkout: the same files, the same check of the workbench modules, and the same notices.

#### Scenario: A product of a project

- **WHEN** the designer adds the component types, the entity, and the React views of the sample product to a new project, and runs `wishem build --product product/model --product-code ./product/behaviors.mjs --product-views product/views/react --name my-game --out build/my-game` in the project
- **THEN** the command prints `wishem: build at <project>/build/my-game` and `wishem: archive at <project>/build/my-game.tar.gz`, and ends with exit code 0

#### Scenario: The build runs

- **WHEN** a person extracts `my-game.tar.gz` in a folder outside the repository and runs `node run.mjs --port 0` in the folder `my-game`
- **THEN** the product process prints the address of the page and of the link, and the count of the entity goes up at each tick

#### Scenario: A Godot build from an installed workbench

- **WHEN** Docker runs, and the designer builds a project with `--godot-views` and a folder of Godot views
- **THEN** the build holds `godot/product.pck`, and the command ends with exit code 0

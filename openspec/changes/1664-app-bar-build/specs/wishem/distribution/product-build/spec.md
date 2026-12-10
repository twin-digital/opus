## ADDED Requirements

### Requirement: A build from the workbench page

A build from the page of the workbench SHALL write the same product build as `wishem build --product product/model --product-scripts ./product/scripts --product-views product/views/react --name <project name> --out build/<project name> --replace`, run in the project root: the folder `<root>/build/<project name>` and the archive `<root>/build/<project name>.tar.gz`. It SHALL replace an earlier build at that folder, with the same checks and the same swap as `--replace`.

#### Scenario: The same files as the command

- **WHEN** a person builds `my-game` from the page, and then runs the command above in a copy of the project
- **THEN** the two folders hold the same files with the same bytes

#### Scenario: A second build from the page

- **WHEN** `build/my-game` holds a Wishem build, and a person builds again from the page
- **THEN** the new build replaces it, and the result names `build/my-game`

#### Scenario: A folder that is not a Wishem build

- **WHEN** `build/my-game` is a folder of the person that holds no `product.json`, and a person builds from the page
- **THEN** the build fails with the line `wishem: build/my-game is not a Wishem build, so --replace does not remove it`, and the folder does not change

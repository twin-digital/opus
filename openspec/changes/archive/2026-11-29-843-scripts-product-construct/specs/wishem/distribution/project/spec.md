## MODIFIED Requirements

### Requirement: One command makes a new project

The command `wishem new <folder>` SHALL make the folder of a new project and print its absolute path. The folder SHALL hold `README.txt`, `.gitignore`, `workbench/model/` (a copy of the model folder of the base workbench), `product/model/definitions/`, `product/model/state.json`, `product/views/react/`, and `product/scripts/`. The command SHALL end with exit code 0.

#### Scenario: A new project

- **WHEN** the designer runs `wishem new my-game` in a folder that has no `my-game`
- **THEN** the terminal shows `wishem: project at <absolute path>/my-game`, and the folder `my-game` holds each file and folder of the layout

#### Scenario: The README of the project

- **WHEN** the designer reads `README.txt` of a new project
- **THEN** it gives the commands `wishem workbench` and `wishem build` with the paths of the project, and the `wishem build` command names `--product-scripts product/scripts`

### Requirement: A new project has an empty product

The product of a new project SHALL have no component type and no entity: `product/model/definitions/` is empty, and `product/model/state.json` holds `{ "entities": [] }`. `product/views/react/` and `product/scripts/` SHALL be empty.

#### Scenario: The empty product in the workbench

- **WHEN** the designer starts the workbench for a new project
- **THEN** the workbench prints `wishem: product: 0 component types, 0 entities`, the part `product` of the link has no definition and no entity, and the list `/@wishem/product-views.json` is empty

#### Scenario: A build of the empty product

- **WHEN** the designer runs `wishem build` with `--product-views product/views/react` in a new project
- **THEN** the command prints `wishem: the folder <absolute path>/product/views/react holds no React view`, writes no file, and ends with exit code 1

### Requirement: One command starts the workbench for a project

The command `wishem workbench [<folder>]` SHALL start the workbench for the project in `<folder>`, or in the current folder with no `<folder>`. It SHALL mount `product/model` as the product, use `workbench/model` as the model of the workbench, `product/views/react` as the product views, and `product/scripts` as the product scripts when the folder exists. It SHALL print the lines of the `start` script of `workbench-app`, with the address of the page.

#### Scenario: Start the workbench of a new project

- **WHEN** the designer runs `wishem workbench --port 0 --hub-port 0` in a new project
- **THEN** the terminal shows the model folder, the product folder, the product scripts, the product views, and the address of the page, and a link through the address of the page gets the parts `store`, `product`, and `constructs`

#### Scenario: Each module of the page loads

- **WHEN** a client gets the page and each module that the page imports, through the page server of an installed workbench
- **THEN** each answer has the status 200

#### Scenario: A change of the workbench model stays after a restart

- **WHEN** the designer changes the title of the app bar to `My game` in the page, stops the workbench, and starts it again
- **THEN** `workbench/model/state.json` of the project holds `My game`, and the page shows `My game` and not `Wishem`

#### Scenario: A product view and product code that the designer adds

- **WHEN** the designer adds the component types, the entity, and the React views of the sample product to the project, and the script `Count` of the sample product to `product/scripts/`, while the workbench runs, and then starts the product construct `play`
- **THEN** the product panel shows the entity with no restart, `/@wishem/product-views.json` lists the views, and the count of `play` goes up at each tick

#### Scenario: A project of an earlier version

- **WHEN** the designer runs `wishem workbench` in a project that has `product/behaviors.mjs` and no `product/scripts/`
- **THEN** the workbench starts with no product scripts, and the terminal shows no line of the product scripts

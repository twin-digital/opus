# Spec Delta

## MODIFIED Requirements

### Requirement: The option --product-views names the React views of the product

The option `--product-views <folder>` SHALL name a folder of React views and sidecars of the product. A relative path SHALL be relative to the folder in which the person runs the command. The script SHALL print the line `wishem: product views <absolute path>` after the line of the product scripts, or after the line of the product folder. The page server SHALL give the page the pairs of a sidecar and a view file of that folder. With no option, the page SHALL get no view of the product.

#### Scenario: The views of the sample product

- **WHEN** a person runs the script with `--product nodejs/wishem/sample-product/model --product-scripts nodejs/wishem/sample-product/scripts --product-views nodejs/wishem/sample-product/views/react` from the root of the repository
- **THEN** the command prints `wishem: product views <absolute path of nodejs/wishem/sample-product/views/react>` after the line of the product scripts, and the page gets the views `ClearColor`, `Count`, and `Sprite`

#### Scenario: A folder that does not exist

- **WHEN** a person runs the script with `--product` and `--product-views ./missing`
- **THEN** the command prints `wishem: the product views folder <absolute path> does not exist`, serves no page, the port of the hub is free again, and the command stops with a non-zero exit code

#### Scenario: Product views with no product

- **WHEN** a person runs the script with `--product-views` and no `--product`
- **THEN** the command prints `wishem: --product-views needs --product`, serves no page, and stops with a non-zero exit code

#### Scenario: A new view file

- **WHEN** the workbench runs with `--product-views`, the page is open, and a person adds a sidecar and its view file to the folder
- **THEN** the page loads again and gets the new view

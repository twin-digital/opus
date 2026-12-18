# Spec Delta

## ADDED Requirements

### Requirement: The start script starts the code check of the product after the page

With a product, the start script SHALL start the code check of the product scripts and views (`wishem/workbench/code-check-problems`) after the page server listens, and SHALL print `wishem: workbench at <address>` before the first check ends. The stop SHALL end the code check before the construct closes. `wishem workbench` SHALL get the same check through `startWorkbench`.

#### Scenario: A product with a type error

- **WHEN** a person runs the script with `--product` and `--product-scripts`, and `Color.ts` has a type error
- **THEN** the command prints `wishem: workbench at <address>`, and in 30 seconds the part `problems` holds the row of `Color.ts` under the key `check`

#### Scenario: No product

- **WHEN** a person runs the script with no `--product`
- **THEN** no code check of the product runs, and the part `problems` has no key `check`

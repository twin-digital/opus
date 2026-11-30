# Spec Delta

## MODIFIED Requirements

### Requirement: One command runs the product

The command `node run.mjs` in a product build SHALL read and check `model/`, start the product construct with the scripts of the build and a clock with the step of `product.json`, and serve the link at `/link`. With a page, it SHALL serve the files of `page/` on the same port. It SHALL print the name of the product, the counts of the model, the address of the page (with a page), and the address of the link. The time SHALL run from the start.

#### Scenario: The sample product

- **WHEN** the end user runs `node run.mjs` in a build of the sample product with a page
- **THEN** the terminal shows `wishem: product sample-product`, `wishem: 4 component types, 1 entity`, `wishem: page at http://127.0.0.1:4770/`, and `wishem: link at ws://127.0.0.1:4770/link`

#### Scenario: A build with no page

- **WHEN** the end user runs `node run.mjs` in a build with no `page/` folder
- **THEN** the terminal shows no line of a page, and a request to `/` gets status 404

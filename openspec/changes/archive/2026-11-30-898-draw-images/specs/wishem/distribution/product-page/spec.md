# Spec Delta

## ADDED Requirements

### Requirement: The product page draws images

The page of a product build SHALL draw the image of the asset of each `Sprite` component with the React views of the product, from the bytes that the product process serves.

#### Scenario: An image of the build

- **WHEN** a person builds a product whose `Sprite` component names an asset with the 2 by 2 image `RING`, runs the build, and opens the page
- **THEN** the page shows an `img` element with the natural size 2 by 2

#### Scenario: The product process starts again

- **WHEN** the product process stops and starts again on the same port
- **THEN** the page shows the image with no reload

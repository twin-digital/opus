# Spec Delta

## ADDED Requirements

### Requirement: A product build holds the bytes of the images of a list

`bytes.json` of a product build SHALL hold the entry of the image of each item of an `image-list` value of the product, and the build SHALL hold the bytes of that hash by the rules of the other hashes of the build.

#### Scenario: A list of images in the product

- **WHEN** an entity of the product has an `image-list` value whose item has the image `H2`, and only the hidden store has its bytes
- **THEN** `bytes.json` holds the entry of `H2`, the build holds `bytes/<H2>` with the bytes of `H2`, and no `.wishem/` folder

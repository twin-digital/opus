# Spec Delta

## ADDED Requirements

### Requirement: The PixiJS page draws images

The page SHALL have the PixiJS view `Sprite` of the sample product, from the folder `views/pixi/` of that package. It SHALL draw the image of the asset of each `Sprite` component from the bytes that the construct serves. After a loss of the link, the page SHALL keep the last image, and after a new link it SHALL draw the image of the new state. A screenshot test SHALL prove the first image, a new version, and the image after a new link.

#### Scenario: The first image

- **WHEN** the page opens a construct whose `Sprite` component names an asset with the 2 by 2 image `RING`
- **THEN** the picture shows `RING` at the point (0, 0) above the clear color

#### Scenario: A new version of the image

- **WHEN** the hash of the asset becomes the hash of the 3 by 1 image `RING2`
- **THEN** the picture shows `RING2` with no reload of the page

#### Scenario: A rewind

- **WHEN** the hub of the construct goes back to the event before the new version
- **THEN** the picture shows `RING`

#### Scenario: A new link

- **WHEN** the construct stops and starts again on the same port with `RING2` as the image of the asset
- **THEN** the page shows `RING` while the construct is stopped, and `RING2` after the new link

#### Scenario: An SVG image

- **WHEN** the image of the asset is an SVG image
- **THEN** the page draws no image for the component, the console has one line with `PixiJS cannot draw an SVG image`, and the clear color stays

## MODIFIED Requirements

### Requirement: The ClearColor view fills the viewport

The page SHALL have the PixiJS view `ClearColor`, attached to the component type `Color` of the sample product by its sidecar. The view SHALL fill the full viewport with the color of its prop `color`, as the requirement "A color of the sample construct is #rrggbb" of `wishem/renderers/sample-construct` gives it. When the prop has no value, or its value is not a color, the view SHALL fill the full viewport with the fallback color `#ff00ff`. The display object of the view SHALL stay visible.

#### Scenario: A color

- **WHEN** the prop `color` is `#1d4ed8`
- **THEN** the display object of the view covers the viewport and has the color `#1d4ed8`

#### Scenario: A value that is not a color

- **WHEN** the prop `color` is `blue-ish`
- **THEN** the display object of the view is visible, covers the viewport, and has the color `#ff00ff`, and no error occurs

#### Scenario: No value

- **WHEN** the prop `color` has no value
- **THEN** the display object of the view is visible and has the color `#ff00ff`

#### Scenario: A color that PixiJS reads and the rule refuses

- **WHEN** the prop `color` is `red`, `rgb(29, 78, 216)`, `1d4ed8`, or `#1d4ed880`
- **THEN** the display object of the view has the color `#ff00ff`, with no transparency

#### Scenario: The sidecar

- **WHEN** a test reads `src/views/ClearColor.view.json`
- **THEN** it has the kind `pixi` and the component type `ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512`

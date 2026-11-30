# Spec Delta

## ADDED Requirements

### Requirement: The React page draws images

The page SHALL have the React view `Sprite` of the sample product, from the folder `views/react/` of that package. It SHALL draw the image of the asset of each `Sprite` component above the color, inside the box, from the bytes that the construct serves.

#### Scenario: The first image and a new version

- **WHEN** the page opens a construct whose `Sprite` component names an asset with the 2 by 2 image `RING`, and then the hash of the asset becomes the hash of the 3 by 1 image `RING2`
- **THEN** the page shows an `img` element with the natural size 2 by 2 in front of the color, and then 3 by 1, with no reload

#### Scenario: A new link

- **WHEN** the construct stops and starts again on the same port
- **THEN** the page shows the image of the new state with no reload

#### Scenario: An SVG image with a script

- **WHEN** the image of the asset is an SVG image that holds a script
- **THEN** the page draws the image, and the script does not run

## MODIFIED Requirements

### Requirement: The ClearColor React view fills the box

The page SHALL have the React view `ClearColor`, attached to the component type `Color` of the sample product by its sidecar. The view SHALL fill the box of 640 by 360 pixels with the color of its prop `color`, as the requirement "A color of the sample construct is #rrggbb" of `wishem/renderers/sample-construct` gives it. When the prop has no value, or its value is not a color, the view SHALL fill the box with the fallback color `#ff00ff`.

#### Scenario: A color

- **WHEN** the prop `color` is `#1d4ed8`
- **THEN** each pixel of the box is `#1d4ed8`

#### Scenario: No value

- **WHEN** the component has no value for the field `color`
- **THEN** each pixel of the box is `#ff00ff`, and no error occurs

#### Scenario: A value that is not a color

- **WHEN** the prop `color` is `red` or `1d4ed8`
- **THEN** each pixel of the box is `#ff00ff`, and no error occurs

#### Scenario: A color with transparency

- **WHEN** the prop `color` is `#1d4ed880`
- **THEN** each pixel of the box is `#ff00ff`, and the background of the page does not show

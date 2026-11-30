# Spec Delta

## ADDED Requirements

### Requirement: The guide gives the tools for images

The topic `view-api` SHALL give each function of the prop `wishem`, also `send`, `assetComponent`, and `bytesUrl`, with a view that draws an image. The topic `renderers` SHALL give the fourth argument of `update` of a PixiJS view, the three states of a texture, the rule that a view keeps its picture while a texture loads, the limits of an image, and the difference that React draws an SVG image and PixiJS does not. No topic SHALL say that a renderer cannot draw an image of an asset.

#### Scenario: An agent writes a view for an image

- **WHEN** an agent reads `view-api`
- **THEN** the topic has a view that reads the component of an asset, gets the URL of its hash, and draws nothing when there is no URL, and the type check of the examples passes

#### Scenario: The SVG difference

- **WHEN** an agent reads `renderers`
- **THEN** the topic says that PixiJS draws no image of the type `image/svg+xml` and that React does

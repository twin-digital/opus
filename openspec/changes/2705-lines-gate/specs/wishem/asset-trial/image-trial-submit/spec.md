## ADDED Requirements

### Requirement: The lines gate

The gate set of the run SHALL name `artifacts.lines`. The gate SHALL run on each slot of the run that is not a floor tile and not `player-shot` or `enemy-shot`, and on each animation of the manifest.

A thin run is a horizontal or vertical run of 1 or 2 pixels thickness and at least `minRun` pixels length, inside the opaque shape: the pixels above and below the run (for a vertical run: left and right) are opaque. Each pixel of the run is transparent, or is opaque and differs from the pixel on each side by more than `step` (OKLab distance times 100). When the pixels of the run are opaque, the pixels on the two sides differ from each other by less than `sides` OKLab lightness times 100. A thin run is a line when its length is at least the larger of `minRun` and `share` percent of the width of the opaque shape (horizontal run) or of its height (vertical run). A shorter run is detail.

The gate of a picture SHALL fail when the picture holds a line. The reason SHALL name the row or the column. The gate of an animation SHALL fail when a frame differs from frame 1 and each differing pixel is on a line of that frame or of frame 1. The gate of an animation SHALL be a set gate on the first frame.

#### Scenario: A thin white line over a shape

- **WHEN** a picture has a white line of 1 pixel thickness and 16 pixels length in row 12 over a grey shape of 32 by 32 pixels
- **THEN** the gate fails and the reason names `row 12`

#### Scenario: A picture with no line

- **WHEN** a picture has no thin run of the least length
- **THEN** the gate passes

#### Scenario: A frame that differs only by lines

- **WHEN** frame 2 equals frame 1 except for a line
- **THEN** the gate of the animation fails and the reason names frame 2 and the line

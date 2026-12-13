## ADDED Requirements

### Requirement: The inspector of an asset shows a pixel view

The inspector of an asset SHALL show a pixel view directly below the header of the asset and above the check box `Asset enabled`, with no button to open it. The pixel view SHALL have the label `Pixel view` and the size text `<width> × <height> px`. It SHALL draw the image of the thumbnail of the asset: the same hash and the same rule as "A thumbnail shows the image of an asset". The width and the height SHALL come from the entry of that hash in the byte index, as for `Size` of the header.

#### Scenario: A 2 by 2 image

- **WHEN** the selected asset has the image of `hero.png`, 2 by 2 pixels
- **THEN** the inspector shows, below the header, the label `Pixel view`, the text `2 × 2 px`, and a grid of 2 columns and 2 rows with the column numbers `0` and `1` and the row numbers `0` and `1`

#### Scenario: One screenshot

- **WHEN** the designer selects an asset of 48 by 48 pixels
- **THEN** the pixel view shows the full grid with its numbers with no click, so one screenshot of the inspector shows it

#### Scenario: The inspector of an entity

- **WHEN** an entity is selected
- **THEN** the inspector shows no pixel view

### Requirement: The zoom of the pixel view

The pixel view SHALL draw each image pixel as a square of `z` by `z` screen pixels with no smoothing, with `z` an integer. `z` SHALL be the largest integer for which `z × width` fits in the room for the grid and `z × height` is 512 or less, and at most 32. `z` SHALL be at least 4. When `4 × width` does not fit in the room, the grid area SHALL scroll horizontally, and the page SHALL NOT.

#### Scenario: A small image

- **WHEN** the grid area is 400 pixels wide, and the image is 2 by 2 pixels
- **THEN** `z` is 32, and the grid is 64 by 64 pixels

#### Scenario: A 48 by 48 image

- **WHEN** the grid area is 400 pixels wide, and the image is 48 by 48 pixels
- **THEN** `z` is 8, and the grid is 384 by 384 pixels

#### Scenario: A tall image

- **WHEN** the grid area is 400 pixels wide, and the image is 4 by 64 pixels
- **THEN** `z` is 8, because 8 × 64 is 512

#### Scenario: A width of 390 pixels

- **WHEN** the page is 390 pixels wide, and the selected asset has an image of 48 by 48 pixels
- **THEN** `z` is 4 or more, the full grid is in the inspector, and the page needs no horizontal scroll

#### Scenario: A narrow grid area

- **WHEN** the grid area is 200 pixels wide, and the image is 64 by 8 pixels
- **THEN** `z` is 4, the grid is 256 pixels wide, the grid area scrolls horizontally, and the page needs no horizontal scroll

### Requirement: The room for the grid of the pixel view

The room for the grid SHALL be the width of the grid area less 14 pixels, for the border of the grid and the outer numbers.

#### Scenario: The room in a grid area

- **WHEN** the grid area is 400 pixels wide
- **THEN** the room for the grid is 386 pixels

### Requirement: The numbers and the lines of the pixel view

The pixel view SHALL draw a line between adjacent columns and between adjacent rows. It SHALL number columns above the grid and rows at its start edge, from 0, each number centered on its column or row. The step SHALL be 1 with `z` 20 or more, 4 with `z` 5 to 19, and 8 with `z` 4. The first and the last index SHALL have a number. A multiple of the step other than the first and the last index SHALL have no number when its distance to the last index, times `z`, is less than 20 pixels.

#### Scenario: A 48 by 48 image at zoom 8

- **WHEN** the pixel view shows an image of 48 by 48 pixels with `z` 8
- **THEN** the column numbers are `0 4 8 12 16 20 24 28 32 36 40 44 47`, and the row numbers are the same

#### Scenario: Each column has a number

- **WHEN** the pixel view shows an image of 3 by 1 pixels with `z` 32
- **THEN** the column numbers are `0 1 2`, the row number is `0`, and the grid has 2 lines between its columns and no line between rows

#### Scenario: A number near the last index

- **WHEN** the pixel view shows an image of 34 by 34 pixels with `z` 4
- **THEN** the column numbers are `0 8 16 24 33`, with no number for 32

#### Scenario: A number near the last index at zoom 5

- **WHEN** the pixel view shows an image 47 pixels wide with `z` 5
- **THEN** the column numbers end with `40 46`, with no number for 44

#### Scenario: The position of a pixel

- **WHEN** the pixel view shows an image of 8 by 8 pixels with `z` 32, and the image has one red pixel at `x` 5 and `y` 7
- **THEN** the center of the red square has the horizontal position of the center of the column number `5` and the vertical position of the center of the row number `7`

### Requirement: The states of the pixel view

In place of the grid, the pixel view SHALL show `no image` for an asset with no image, `not shown` when the load of the image fails, and `size unknown` when the byte index has no entry or no width for the hash. For an image wider or higher than 64 pixels, it SHALL show the size text and `The pixel view shows images up to 64 × 64 px.` A new link SHALL load a failed image again, as for the thumbnail.

#### Scenario: No image

- **WHEN** the selected asset has no `bytes` value in a field that accepts an image
- **THEN** the pixel view shows the label `Pixel view` and `no image`, and the page requests no bytes for it

#### Scenario: A large image

- **WHEN** the selected asset has an image of 128 by 64 pixels
- **THEN** the pixel view shows `128 × 64 px` and `The pixel view shows images up to 64 × 64 px.`, and no grid

#### Scenario: A hash with no entry

- **WHEN** the byte index of the store has no entry for the hash, or the entry has no width
- **THEN** the pixel view shows `size unknown`, and no grid

#### Scenario: Bytes that the workbench does not have

- **WHEN** the request for the bytes gets status 404
- **THEN** the pixel view shows `not shown`, and the rest of the inspector works

### Requirement: The pixel view follows the hash of the asset

A new hash of the picture of the asset SHALL change the grid, the numbers, and the size text of the pixel view with no reload. The pixel view SHALL use only the entry of the byte index that the header reads, and a change of a different entry SHALL NOT change it.

#### Scenario: A new hash

- **WHEN** the pixel view shows an image of 48 by 48 pixels, and a person saves an image of 2 by 2 pixels in the asset file
- **THEN** the pixel view shows `2 × 2 px` and the column numbers `0 1`, with no reload

#### Scenario: A different entry

- **WHEN** the pixel view shows `2 × 2 px`, and a client of the link sends `product-bytes/add` for a different hash
- **THEN** the pixel view shows the same grid and `2 × 2 px`

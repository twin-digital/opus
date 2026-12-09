# wishem/renderer-html/react-page Specification

## Purpose

Defines the React page: a page in a web browser that draws the sample construct through the link with the React renderer, so that the React renderer draws a construct other than the workbench.

## Requirements

### Requirement: The React page reads the sample construct through the link

The React page SHALL be a part of the private package `@thrashplay/wishem-three-renderers`. It SHALL hold no hub. It SHALL open one link at `/link` on the address that served it, with one output subsystem, and the React renderer SHALL draw from the remote port of that subsystem. The page SHALL send no input.

#### Scenario: The page opens

- **WHEN** the sample construct runs and a person opens the React page
- **THEN** the page shows a box of 640 by 360 pixels, and the color of the box changes two times each second

#### Scenario: The page attaches one subsystem

- **WHEN** the page opens a link
- **THEN** the `hello` of the link has one output subsystem and no input subsystem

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

### Requirement: The React page shows the state of the link

The page SHALL show one status line below the box: "Connecting to the construct." before the first link, "Connected (link N)." with a link, and "The construct is not reachable. The page tries again." while the link is down. N SHALL be the number of the link since the page loaded, from 1.

#### Scenario: The first link

- **WHEN** the page opens and the construct runs
- **THEN** the status line says "Connected (link 1)."

### Requirement: The React page connects again after the construct stops

When the link ends, the page SHALL keep the last picture and SHALL try to open a new link after 500 milliseconds, then after a delay that doubles each time, at most 5 seconds. When a new link opens, the page SHALL draw the joined state of the new link with no reload.

#### Scenario: The construct stops and starts again

- **WHEN** the page has link 1, the construct stops, and the construct starts again on the same port
- **THEN** the status line says "The construct is not reachable. The page tries again.", then within 5 seconds "Connected (link 2).", and the box has the color of the new construct

### Requirement: A command starts the page server of the React page

The command `pnpm --filter @thrashplay/wishem-three-renderers react-page` SHALL start the page server on port 5175 of `127.0.0.1`, pass the WebSocket at `/link` to the construct on port 4750 of `127.0.0.1`, and print the address of the page. The options `--port` and `--hub-port` SHALL change the two ports. The page server SHALL start also when no construct runs. On `SIGINT` or `SIGTERM`, the command SHALL stop the page server and end with exit code 0.

#### Scenario: The person starts the command

- **WHEN** a person runs the command with no option
- **THEN** the terminal shows `wishem: React page at http://127.0.0.1:5175/` and `wishem: the page connects to ws://127.0.0.1:4750/link`

#### Scenario: The port of the page is in use

- **WHEN** a different program uses port 5175 and a person runs the command
- **THEN** the terminal shows `wishem: port 5175 is in use`, and the command ends with exit code 1

#### Scenario: No construct runs

- **WHEN** no program listens on port 4750, and a person runs the command and opens the page
- **THEN** the page server runs, and the status line says "The construct is not reachable. The page tries again."

### Requirement: The page server of the React page passes the bytes

The page server SHALL pass each request with a path that starts with `/bytes/` to the sample construct on the hub port, and SHALL give its status, headers, and body. When no construct runs, the request SHALL get status 502 and the page server SHALL continue.

#### Scenario: A hash of the construct

- **WHEN** a construct that has the bytes of `H1` runs on the hub port, and a client asks the page server for `/bytes/<H1>`
- **THEN** the response has status 200, the bytes of `H1`, and `Cache-Control: public, max-age=31536000, immutable`

#### Scenario: No construct

- **WHEN** no construct runs on the hub port, and a client asks the page server for `/bytes/<H1>`
- **THEN** the response has status 502, the terminal shows at most the line that a lost link shows, and the page server still gives the page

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

### Requirement: A view of the React page that throws shows an error state

When a view of the React page throws while it draws, the page SHALL show an error box in the place of that component, with the title `The view <file> cannot be drawn.` and the first line of the message, at most 300 characters. The page SHALL draw each other component and the status line. The page SHALL draw the view again when a field of its component changes.

#### Scenario: A view throws

- **WHEN** `ClearColor.tsx` throws `The color is broken.`
- **THEN** the box shows `The view ClearColor.tsx cannot be drawn.` and `The color is broken.`, and the status line says "Connected (link 1)."

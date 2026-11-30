# Spec Delta

## ADDED Requirements

### Requirement: A view reads a component of an asset

The function `assetComponent(asset, componentType)` of the prop `wishem` SHALL give the first enabled component of that type in the enabled asset with that ID, from the list of assets of the part that the renderer draws. It SHALL give no value when the argument is not a string, when no asset has the ID, when the asset is disabled, or when it has no enabled component of the type. It SHALL send no input, and SHALL throw no error.

#### Scenario: An image asset

- **WHEN** a view calls `wishem.assetComponent(image, IMAGE_TYPE)` and the asset has an enabled `Image` component
- **THEN** it gets that component with its fields

#### Scenario: An asset that gives no value

- **WHEN** the ID is the ID of an entity, or no asset has it, or the asset or the component is disabled, or the argument has no value
- **THEN** the view gets no value, and no error occurs

#### Scenario: A new value of the asset

- **WHEN** an input sets the hash of the `Image` component of the asset, and no component of an entity changes
- **THEN** the renderer draws the view again, and `assetComponent` gives the component with the new hash

#### Scenario: A rewind

- **WHEN** the hub of the port goes back to an event before a change of the hash from `H1` to `H2`
- **THEN** the renderer draws the view again, and `assetComponent` gives the component with `H1`

### Requirement: A view gets the URL of bytes

The function `bytesUrl(hash)` of the prop `wishem` SHALL give the URL that the port of the renderer gives for the content hash. It SHALL give no value when the argument is not `sha256-` and 64 hexadecimal digits in lowercase, when the port has no `bytesUrl`, or when the port throws. It SHALL send no request. The function SHALL be the same function while the port of the renderer is the same. The renderer SHALL make no URL from an address itself.

#### Scenario: A remote port

- **WHEN** a view calls `wishem.bytesUrl(H1)`, and the port is a remote port of `ws://127.0.0.1:4747/link`
- **THEN** it gets `http://127.0.0.1:4747/bytes/<H1>`

#### Scenario: A value that is not a hash

- **WHEN** a view calls `bytesUrl` with no value, a number, `javascript:alert(1)`, `../state.json`, `//example.com/x`, or a hash with uppercase letters
- **THEN** it gets no value, and the port gets no call

#### Scenario: A port that gives no URL

- **WHEN** the port is a direct port of a hub in the same process, or its link has no address
- **THEN** the view gets no value, and no error occurs

#### Scenario: A new link

- **WHEN** the page gives the renderer the port of a new link
- **THEN** the view gets a different `bytesUrl` function, and the URL is the URL of the new port

## MODIFIED Requirements

### Requirement: A view gets the tools to send inputs

The renderer SHALL give each view the prop `wishem`. The names `wishem` and `key` SHALL be reserved, and no name of a prop map SHALL give a prop with them. The prop SHALL have `setField(name, value)`, `send(name)`, and `submit(input)`, which send, and `assetComponent(asset, componentType)` and `bytesUrl(hash)`, which read. The prop SHALL be the same object while the component, the definition, the prop map, the input port, the read port, and the list of assets do not change.

#### Scenario: The prop of the app bar

- **WHEN** the renderer draws the app bar
- **THEN** the view gets the prop `title` and the prop `wishem`, and `wishem` has `setField`, `send`, `submit`, `assetComponent`, and `bytesUrl`

#### Scenario: A new title with the same definition

- **WHEN** the title changes, and the definition, the component, the input port, the read port, and the list of assets do not change
- **THEN** the view gets the same `wishem` object as before

#### Scenario: Two components of one type

- **WHEN** an entity has two components of one type, and the renderer draws the view of each
- **THEN** the two views get two different `wishem` objects

#### Scenario: A new list of assets

- **WHEN** the list of assets is a different list, and nothing else changes
- **THEN** the view gets a different `wishem` object, and its `bytesUrl` is the same function as before

### Requirement: A view can be tested with no hub

The package SHALL give a stub of the prop `wishem`. The stub SHALL record each call of a function that sends, and SHALL give the outcome that the test selects. The stub SHALL give the results of `assetComponent` and `bytesUrl` that the test selects, with no value as the default, and SHALL NOT record their calls. A test of a view with the stub SHALL need no hub, no port, and no renderer.

#### Scenario: A test of the app bar view

- **WHEN** a test draws the view of the app bar with a stub that gives a rejection with the reason `not-running`, and the person changes the title
- **THEN** the stub records one call `setField('title', <new title>)`, and the view shows the state "not saved"

#### Scenario: A test of the sprite view

- **WHEN** a test draws the view of the sprite with a stub that gives an `Image` component and a URL
- **THEN** the view draws an `img` element with that URL, and the stub records no call

### Requirement: A view is a pure function of its props

A view SHALL give the same picture for the same props. A view SHALL hold no state of its own, except the state of the load of a picture that its props name, for example that a URL failed. A view SHALL NOT change the model while it draws. A view SHALL change the model only through the functions of the prop `wishem` that send, in a handler of an event of the person.

#### Scenario: A view with no core

- **WHEN** the render function of a view is called with props and no core runs
- **THEN** it gives the same elements as it gives in the page for a component with those values

#### Scenario: A view draws

- **WHEN** the renderer draws a view two times with the same props
- **THEN** the view calls no function of `wishem` that sends

#### Scenario: A view draws an image

- **WHEN** the renderer draws the sprite view two times with the same props, and no load failed
- **THEN** the two pictures are equal, and the view called only `assetComponent` and `bytesUrl`

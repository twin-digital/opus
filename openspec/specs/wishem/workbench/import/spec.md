# wishem/workbench/import Specification

## Purpose

The import of an image file or an audio file in the workbench: the route that takes the bytes of a file, and the drop target and the button of the page that make an asset of the file.

## Requirements

### Requirement: The workbench process takes the bytes of a PNG file

The page server of the workbench process SHALL answer `POST /import?name=<file name>` at the address of the page. It SHALL keep the body with `put` of the storage subsystem of the product, with the stem of the file name as the name, and SHALL answer status 200 with the JSON `{ "hash", "entry" }` of `put`. The route SHALL send no input to the model of the product, other than the entry of the byte index that `put` adds. Each answer SHALL be JSON with `Cache-Control: no-store`.

#### Scenario: A PNG file

- **WHEN** a client posts the bytes of `RING` with `name=Gold%20Ring.png`, `Content-Type: image/png`, and the origin of the page
- **THEN** the answer is 200 with the hash `H1` and an entry with `image/png`, 75 bytes, 2 by 2, the part `product-bytes` has `H1`, `.wishem/blobs/` holds the file, and the part `product` has no new asset

#### Scenario: A JPEG file and a WebP file

- **WHEN** a client posts the bytes of an 8 by 8 JPEG with `name=gold.jpg` and `Content-Type: image/jpeg`, and then the bytes of an 8 by 8 WebP with `name=gold.webp` and `Content-Type: image/webp`
- **THEN** each answer is 200 with an entry with `image/jpeg` or `image/webp`, 8 by 8, and the asset files of later assets with the two hashes are `assets/gold.jpg` and `assets/gold.webp`

#### Scenario: Audio files

- **WHEN** a client posts an OGG file of 1.6 MB with `name=theme.ogg` and `Content-Type: audio/ogg`, an OGG file of 3.5 MB with `name=battle.ogg`, an MP3 file with `name=step.mp3` and `Content-Type: audio/mpeg`, and a WAV file with `name=coin.wav` and `Content-Type: audio/wav`
- **THEN** each answer is 200 with an entry with the media type `audio/ogg`, `audio/ogg`, `audio/mpeg`, or `audio/wav`, the size of the file, and no `width` and no `height`, and the asset files of later assets with the four hashes are `assets/theme.ogg`, `assets/battle.ogg`, `assets/step.mp3`, and `assets/coin.wav`

#### Scenario: The stem of a file name

- **WHEN** a client posts with the name `Gold Ring.png`, `C:\x\Gold Ring.PNG`, `ring.png.png`, `gold.JPEG`, `gold.webp.jpg`, `Theme.OGG`, `step.mp3`, or `coin.wav.wav`
- **THEN** `put` gets the name `Gold Ring`, `Gold Ring`, `ring.png`, `gold`, `gold.webp`, `Theme`, `step`, or `coin.wav`: the stem has no folder (each character up to the last `/` or `\`) and no last `.png`, `.jpg`, `.jpeg`, `.webp`, `.ogg`, `.mp3`, or `.wav`, removed one time in any case, and the asset file of a later asset with the hash of `Gold Ring.png` is `assets/gold-ring.png`

#### Scenario: A file name with no stem

- **WHEN** a client posts with the name `.png`, `.jpg`, `.ogg`, or `x/`
- **THEN** the route calls `put` with no name, and the answer is 200

#### Scenario: The same file again

- **WHEN** a client posts the same bytes a second time
- **THEN** the answer is the same, and the hub records no second `product-bytes/add` input

#### Scenario: A different path

- **WHEN** a client posts to `/import/x` or to `/imports`
- **THEN** the route does not answer, and the page server treats the request as before

### Requirement: The import route refuses a request that it does not trust

Before the body, the route SHALL check in this order, and SHALL answer with the status of the first failure: the method is `POST` (405, with `Allow: POST`); an `Origin` that the link permits (403); `Content-Type` is an import type with no parameter (415); `name` has 1 to 255 characters and no control character (400); a present `Content-Length` is at most 32 MiB (413); the workbench has a product (503); fewer than two imports run (429). A refusal SHALL write no byte and send no input.

#### Scenario: A request with no Origin

- **WHEN** a client posts a correct PNG with no `Origin`
- **THEN** the answer is 403, and nothing is stored

#### Scenario: A foreign Origin

- **WHEN** a client posts with `Origin: https://example.com` or `Origin: null`
- **THEN** the answer is 403

#### Scenario: A type that needs no preflight

- **WHEN** a client posts with `Content-Type: text/plain`, `image/gif`, `audio/flac`, `audio/mp3`, or `image/jpeg; q=1` (the import types are `image/png`, `image/jpeg`, `image/webp`, `audio/ogg`, `audio/mpeg`, and `audio/wav`)
- **THEN** the answer is 415 with `Use Content-Type image/png, image/jpeg, image/webp, audio/ogg, audio/mpeg, or audio/wav`

#### Scenario: A name that is not correct

- **WHEN** the request has no `name`, a name of 256 characters, or a name with a line feed
- **THEN** the answer is 400

#### Scenario: A name with a path

- **WHEN** the name is `../../x/../Gold Ring.png`
- **THEN** the asset file of a later asset with the hash is `assets/gold-ring.png` of the product folder, and no file is written in a different folder

#### Scenario: A third import

- **WHEN** two imports wait for their bodies, and a third request comes
- **THEN** the third gets 429, and after the end of one of the two a new request gets 200

### Requirement: The import route checks the body

A body of more than 32 MiB SHALL get 413. A body that is not complete in 30 seconds SHALL get 408. A body SHALL get 415 when the media type of the byte store for it is not the `Content-Type` of the request, or when it is an image and its width or height is not from 1 to 16384, or when it has more than 67108864 pixels. A refused body SHALL write no byte to the disk and SHALL send no input.

#### Scenario: A file that is not a PNG

- **WHEN** a client posts an SVG, a JPEG, a text, or no byte with `Content-Type: image/png`, or a PNG with `Content-Type: image/webp`
- **THEN** the answer is 415 with `The body is not an image of the type of the request`, and nothing is stored

#### Scenario: A PNG with an audio name

- **WHEN** a client posts the bytes of a PNG with `name=x.ogg` and `Content-Type: audio/ogg`, or the bytes of a WAV with `Content-Type: audio/mpeg`, or a text with `Content-Type: audio/wav`
- **THEN** the answer is 415 with `The body is not an audio file of the type of the request`, and nothing is stored

#### Scenario: A PNG with a size that is not correct

- **WHEN** the header of a PNG or of a JPEG gives a width of 0 or of 16385
- **THEN** the answer is 415

#### Scenario: A PNG with too many pixels

- **WHEN** the header of a PNG gives 16384 by 16384 pixels
- **THEN** the answer is 415, and for 8192 by 8192 pixels it is 200

#### Scenario: A body that is too long

- **WHEN** a client sends a chunked body of 32 MiB and 1 byte
- **THEN** the answer is 413, the server closes the connection, and the route holds no byte of the body

#### Scenario: An audio file that is too large

- **WHEN** a client posts an OGG file with `Content-Type: audio/ogg` and a `Content-Length` of 32 MiB and 1 byte
- **THEN** the answer is 413 with `The body has more than 33554432 bytes`, and nothing is stored

#### Scenario: A slow body

- **WHEN** a client sends a part of the body and then stops
- **THEN** after the time limit the answer is 408, the server closes the connection, and the next import works

#### Scenario: A client that goes away

- **WHEN** a client closes the connection in the middle of the body
- **THEN** the process writes no unhandled error, stores nothing, and the next import works

### Requirement: A failure of an import does not end the workbench

Each error of the route SHALL be caught. When `put` gives a refusal, the answer SHALL be 503. When `put` throws, the answer SHALL be 500. The process SHALL write one line for each of the two, and SHALL NOT send the text of the error to the client.

#### Scenario: A stopped hub

- **WHEN** a client posts a PNG with new bytes (the byte index does not have the hash), and `put` gives a refusal because the hub of the workbench construct is stopped
- **THEN** the answer is 503, the process continues, the byte index has no new entry, and the blob can stay in `.wishem/blobs/`

#### Scenario: A disk that refuses

- **WHEN** the write of the hidden byte store throws
- **THEN** the answer is 500 with `{"error":"The import failed"}`, the output has one line with the cause, and the next import works

### Requirement: The page imports dropped files

While the page shows the product panel, the designer SHALL be able to drop files on each point of the page. A drag of files SHALL show an overlay that names the action. A drop of files SHALL NOT make the browser open a file. For each accepted file the page SHALL post the bytes to the import route, and then SHALL send one `product/add-asset` input through its input port, with a new asset that has one new component with the hash. A drag with no file or from the page SHALL keep its usual behavior.

#### Scenario: One dropped file

- **WHEN** the designer drops `Gold Ring.png` on the page
- **THEN** the hub records `product-bytes/add` and then one `product/add-asset` input with the source of the input subsystem of the page, the assets section shows the new asset with its thumbnail, the results show `Gold Ring.png` and `Imported`, and the product folder holds `assets/gold-ring.png`

#### Scenario: A JPEG file and a WebP file in a new project

- **WHEN** the designer drops `gold.jpg` and `gold.webp` on the workbench of a new project
- **THEN** each result is `Imported`, the assets section shows two new assets with their thumbnails, and the product folder holds `assets/gold.jpg` and `assets/gold.webp`

#### Scenario: A name that does not give the type

- **WHEN** the designer drops `x.png` that holds the bytes of a JPEG that no earlier asset has
- **THEN** the page posts it with `Content-Type: image/jpeg`, the result is `Imported`, the entry of the hash has `image/jpeg`, and the product folder holds `assets/x.jpg`

#### Scenario: Two files

- **WHEN** the designer drops two PNG files
- **THEN** the page sends them one after the other, and the model has two new assets in the order of the files

#### Scenario: A file that is not a PNG

- **WHEN** the designer drops `notes.txt` and `ring.gif`, and then `ring.png`, on the workbench of a new project
- **THEN** the results show `The product imports only image/png, image/jpeg, image/webp, audio/ogg, audio/mpeg, and audio/wav files.` for `notes.txt` and for `ring.gif`, the page sends no request for them, and `ring.png` is imported

#### Scenario: A file that the route refuses with 415

- **WHEN** the designer drops a PNG file whose image has more than 67108864 pixels
- **THEN** the results show `The file is not a PNG, JPEG, WebP, OGG, MP3, or WAV file of its type, or the image is too large.`, and the page sends no `product/add-asset` input

#### Scenario: A drag of text

- **WHEN** the designer drags a selected text over the page
- **THEN** the page shows no overlay, and a drop of the text in a text field inserts it

#### Scenario: A drag of an image of the page

- **WHEN** the designer drags an image that a view of the product draws in the page, and the drag carries a file
- **THEN** the page shows no overlay, a drop imports no file, and a later drag of a file from outside the page shows the overlay

#### Scenario: A drag that leaves

- **WHEN** a drag of files leaves the window
- **THEN** the overlay is not shown

#### Scenario: No connection

- **WHEN** the page has no input port, and the designer drops a file
- **THEN** the page does not open the file, sends no request, and the result shows `The workbench does not run. Start it, and try again.`

### Requirement: The button Import selects files

The assets section SHALL have a button `Import files` that opens the file dialog of the browser. The dialog SHALL offer the types `image/png`, `image/jpeg`, `image/webp`, `audio/ogg`, `audio/mpeg`, and `audio/wav`, and SHALL permit more than one file. The import of selected files SHALL be the same as the import of dropped files. The designer SHALL be able to import with the keyboard only. With no input port, the button SHALL be disabled.

#### Scenario: A selected file

- **WHEN** the designer focuses `Import files`, presses Enter, and selects `ring.png`
- **THEN** the asset is imported, and the focus stays on the button

#### Scenario: The same file two times

- **WHEN** the designer selects `ring.png`, waits for the result, and selects `ring.png` again
- **THEN** the model has two new assets that share one asset file

#### Scenario: A selected audio file

- **WHEN** the designer presses `Import files` in a new project and selects `theme.ogg`
- **THEN** the result is `Imported`, and the new asset has a component of the type `Sound` with the hash in its field `bytes`

### Requirement: The page limits an import

The page SHALL send one file at a time. At most 20 files SHALL wait or run; the results SHALL show the number of the other files, and the page SHALL NOT read them. A file of more than 32 MiB SHALL get a result with no request. A request that has no answer in 60 seconds SHALL get a result. The end of the product panel SHALL end the current request and SHALL remove the files that wait.

#### Scenario: 21 files

- **WHEN** the designer drops 21 PNG files
- **THEN** the page imports the first 20, and the results show `1 file was not imported. At most 20 files at a time.`

#### Scenario: A drop while an import runs

- **WHEN** one file runs, and the designer drops a second file
- **THEN** the second file waits and is then imported

#### Scenario: A large file

- **WHEN** the designer drops a PNG file of 32 MiB and 1 byte
- **THEN** the result shows `The file has more than 32 MiB.`, and the page sends no request

### Requirement: The type of an imported asset

The component of the new asset SHALL have the first type of the definitions of the product that has a `bytes` field that accepts the media type of the file. The hash SHALL be in the first such field of that type. When the product has no type for the file, the result SHALL be a message of a missing type, and the page SHALL send no request.

#### Scenario: Two types

- **WHEN** the product has the types `Sound` (accepts `audio/*`), `Image` (accepts `image/*`), and `Icon` (accepts `image/png`), in this order
- **THEN** the component of the new asset of a PNG file and of a JPEG file has the type `Image`, and of an OGG file and of a WAV file the type `Sound`

#### Scenario: A type for each media type

- **WHEN** the product has the types `Photo` (accepts `image/jpeg`) and `Icon` (accepts `image/png`), in this order
- **THEN** the component of the new asset of a PNG file has the type `Icon`, and of a JPEG file the type `Photo`

#### Scenario: A product that accepts only PNG

- **WHEN** the product has one `bytes` field, it accepts `image/png`, and the designer drops `gold.jpg`
- **THEN** the result is `The product imports only image/png files.` (the list holds each import type that a field of the product accepts, so with a field of `audio/*` it also holds the three audio types), the page sends no request, and `.wishem/blobs/` has no new file

#### Scenario: No type

- **WHEN** no definition of the product accepts an import type
- **THEN** the designer sees the message of no type, and `.wishem/blobs/` has no new file

#### Scenario: A new project

- **WHEN** the designer drops two PNG files and the OGG files of 1.6 MB and of 3.5 MB on the workbench of a new project
- **THEN** the result of each file is `Imported`, the component of each new asset of a PNG file has the type `Image` of the new project, and of each OGG file the type `Sound`

#### Scenario: A product with no definition

- **WHEN** the product has no definition, and the designer drops two PNG files
- **THEN** the result of each file is the message of no type, and the page sends no request

### Requirement: An import goes to the product

An import SHALL go to the product with each value of the select `Model`. With `Workbench (tools)`, the assets section SHALL show `An import adds an asset to the product.`

#### Scenario: The model Workbench (tools)

- **WHEN** the select `Model` is `Workbench (tools)`, and the designer drops a PNG file
- **THEN** the page sends `product/add-asset`, and no `store/` input

### Requirement: The results of an import

The assets section SHALL show a result for each file of the current import: `Waiting`, `Importing`, `Imported`, or the reason of the failure. A failed file SHALL NOT stop the files after it. A result of a refused `product/add-asset` SHALL say that the asset is not added and SHALL give the reason of the store. The results SHALL stay until the designer presses `Clear results` or starts an import with no file that waits or runs. After `Clear results`, the focus SHALL be on `Import files`.

#### Scenario: A refused add-asset

- **WHEN** the store refuses the `product/add-asset` input
- **THEN** the result shows `The asset is not added.` and the problem, the model has no new asset, `assets/` has no new file, and the blob and the entry of `product-bytes` stay

#### Scenario: A rewind between the upload and the asset

- **WHEN** a rewind removes the entry of the hash before the page sends `product/add-asset`
- **THEN** the store refuses the input, the result shows `The asset is not added.` and the problem, and a new drop of the file imports it

#### Scenario: A second try

- **WHEN** the designer drops the file again after that refusal
- **THEN** the route gives the same hash, the hub records no second `product-bytes/add`, and the page sends a new `product/add-asset`

#### Scenario: The hub stops after the upload

- **WHEN** the link ends before the answer to `product/add-asset`
- **THEN** the result shows `The connection ended before an answer. Look at the assets after it connects.`

#### Scenario: The connection fails in the upload

- **WHEN** the workbench process ends while a file uploads
- **THEN** the result shows `The connection to the workbench ended. Try again.`, and the page continues to try its link

#### Scenario: A name with markup

- **WHEN** the name of the file is `<img src=x onerror=alert(1)>.png`
- **THEN** the result shows the name as text

### Requirement: An imported asset is an ordinary asset

A rewind of the workbench construct to the sequence number before `product/add-asset` SHALL remove the asset and its asset file on each page. A hand edit of the asset file SHALL change the asset. A restart of the workbench SHALL keep the asset. Two open pages SHALL show the same assets.

#### Scenario: An undo

- **WHEN** the designer drops a file, and the workbench construct rewinds to the sequence number before the drop
- **THEN** the section has no item of it on each open page, and the asset file is gone

#### Scenario: An import after an undo

- **WHEN** the designer drops the same file again after that rewind
- **THEN** the asset and the asset file exist again, and the thumbnail shows

#### Scenario: A drop and then a hand edit

- **WHEN** the designer drops `RING`, and then a person saves `RING2` in its asset file
- **THEN** the value of the asset is `H2`, and each page shows the thumbnail of `RING2`

#### Scenario: A restart

- **WHEN** the workbench process ends and starts again with the same folders
- **THEN** the section shows the asset with its thumbnail

#### Scenario: Two pages

- **WHEN** two pages are open, and the designer drops a file on one
- **THEN** the other page shows the asset and its thumbnail, and shows no result of the import

### Requirement: The media type of a file comes from its bytes

The page SHALL find the media type of each file from its first 12 bytes, not from its name or from the type of the browser. The import types SHALL be `image/png`, `image/jpeg`, `image/webp`, `audio/ogg`, `audio/mpeg`, and `audio/wav`. In each other case of a file that no field accepts, the result SHALL be `The product imports only <list> files.`, with each import type that a field accepts, in the order of the import types, and the page SHALL send no request.

#### Scenario: The signatures

- **WHEN** the first bytes of a file are the PNG signature, `FF D8 FF`, or `RIFF`, 4 bytes, and `WEBP`
- **THEN** the media type is `image/png`, `image/jpeg`, or `image/webp`

#### Scenario: The audio signatures

- **WHEN** the first bytes of a file are the signature of an OGG, MP3, or WAV file (the specification `wishem/host-nodejs/byte-storage` gives them)
- **THEN** the media type is `audio/ogg`, `audio/mpeg`, or `audio/wav`, and other bytes have no import type

#### Scenario: A PNG with the name x.ogg

- **WHEN** the product has only the type `Sound`, and the designer drops a PNG file with the name `x.ogg`
- **THEN** the result is the message of no image type, and the page sends no request

#### Scenario: The list of the text

- **WHEN** the product accepts `image/*`, only `image/png`, or `image/webp` and `image/png` in two types
- **THEN** the list is `image/png, image/jpeg, and image/webp`, `image/png`, or `image/png and image/webp`, and for `image/*` and `audio/*` it is `image/png, image/jpeg, image/webp, audio/ogg, audio/mpeg, and audio/wav`

### Requirement: An imported JPEG or WebP image shows on the stage and in a build

An asset of an imported JPEG or WebP file SHALL be an ordinary asset: an entity that uses it SHALL show the picture on the stage of the workbench, and a build of the product SHALL serve its bytes with their media type and draw them.

#### Scenario: The stage

- **WHEN** the designer imports `gold.jpg` into a copy of the sample product, and selects the new asset in the field `image` of a `Sprite` component
- **THEN** the stage draws an image 8 by 8 with the colour of the file, within 12 in each channel

#### Scenario: A build

- **WHEN** a product has an asset with the bytes of a JPEG in `assets/gold.jpg`, and the build runs
- **THEN** the bytes URL of its hash answers 200 with `Content-Type: image/jpeg` and the same bytes

### Requirement: An imported audio file is an asset with no picture

An asset of an imported OGG, MP3, or WAV file SHALL be an ordinary asset. The assets section SHALL show it with its name and with no thumbnail image. A build of the product SHALL copy its bytes and serve them at `/bytes/<hash>` with their media type.

#### Scenario: The assets section

- **WHEN** the designer imports `theme.ogg` into a new project
- **THEN** the assets section shows the asset with the label `theme` and the thumbnail text `no image`, and the page requests no `/bytes/` URL for it

#### Scenario: A build

- **WHEN** a product has an asset of the type `Sound` with the bytes of an OGG file in `assets/theme.ogg` and of a WAV file in `assets/coin.wav`, and the build runs
- **THEN** the build folder holds the bytes of the two files, and the bytes URL of each hash answers 200 with `Content-Type: audio/ogg` or `audio/wav` and the same bytes

### Requirement: The messages of a missing type

When no `bytes` field accepts an import type, the result of each file SHALL be the message of no type. When the file is an image and no `bytes` field accepts an image import type, the result SHALL be the message of no image type. When the file is audio and no `bytes` field accepts an audio import type, the result SHALL be the message of no sound type.

#### Scenario: The three messages

- **WHEN** the result is the message of no type, of no image type, or of no sound type
- **THEN** the text is `The product has no component type for images or sounds. Make the wish "Add an image type for PNG, JPEG, and WebP files" or the wish "Add a sound type for OGG, MP3, and WAV files", and then import the file again.`, `The product has no component type for images. Make the wish "Add an image type for PNG, JPEG, and WebP files", and then import the file again.`, or `The product has no component type for sounds. Make the wish "Add a sound type for OGG, MP3, and WAV files", and then import the file again.`

#### Scenario: A product with images and no sound type

- **WHEN** the product has only the type `Image` (accepts `image/*`), and the designer drops `theme.ogg`
- **THEN** the result is the message of no sound type, and `.wishem/blobs/` has no new file

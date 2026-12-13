## MODIFIED Requirements

### Requirement: The entry of other bytes

An error of the library that reads the bytes SHALL NOT stop the storage subsystem. An image of a type other than the five SHALL NOT get a media type of an image. For other bytes, with no image signature and no audio signature, the media type SHALL be the normalized media type that the writer gave, or else the media type of the extension of the saved file, or else `application/octet-stream`, and the entry SHALL have no `width` and no `height`.

#### Scenario: Text in a file with the extension png

- **WHEN** a person saves an asset file `assets/iron-ring.png` with text
- **THEN** the entry of its bytes has the media type `application/octet-stream`

#### Scenario: Audio

- **WHEN** a program calls `put` with bytes that are not an image and the media type `Audio/WAV`
- **THEN** the entry has the media type `audio/wav`, and no `width` and no `height`

#### Scenario: Short bytes

- **WHEN** a program calls `put` with the three bytes `abc` and no media type
- **THEN** `put` gives `ok`, and the entry has the media type `application/octet-stream`

#### Scenario: Bytes that the library finds as a different type

- **WHEN** a program calls `put` with random bytes that the library finds as `tga`, or with a BMP whose width is 0
- **THEN** the entry has the media type `application/octet-stream`, and no `width` and no `height`

## ADDED Requirements

### Requirement: The entry of an audio file comes from its bytes

The storage subsystem SHALL give the media type `audio/ogg`, `audio/mpeg`, or `audio/wav` to bytes that start with the signature of an OGG, MP3, or WAV file. This media type SHALL come before the media type of the writer and of the extension. The entry SHALL have the size and no `width` and no `height`. Bytes with no audio signature SHALL keep the rules of the entry of other bytes.

#### Scenario: The signatures

- **WHEN** a program calls `put` with bytes that start with `OggS`; with `ID3`; with `FF` and a byte whose bits are `111vv01p` with `vv` not `01` (an MPEG frame of layer III); or with `RIFF`, 4 bytes, and `WAVE`
- **THEN** the entry has the media type `audio/ogg`, `audio/mpeg`, `audio/mpeg`, or `audio/wav`, and no `width` and no `height`

#### Scenario: Real audio files

- **WHEN** a program calls `put` with an OGG Vorbis file, an MP3 file, and a WAV file that a test makes, and with no media type
- **THEN** the entries have the media types `audio/ogg`, `audio/mpeg`, and `audio/wav`, and the size of each file

#### Scenario: A wrong media type from the writer

- **WHEN** a program calls `put` with the bytes of a WAV file and the media type `audio/ogg`
- **THEN** the entry has the media type `audio/wav`

#### Scenario: An audio file with a wrong extension

- **WHEN** a person saves an asset file `assets/theme.wav` with the bytes of an OGG file
- **THEN** the entry of its bytes has the media type `audio/ogg`

#### Scenario: Bytes that are almost a signature

- **WHEN** a program calls `put` with `RIFF`, 4 bytes, and `AVI `; with `FF FE` (a frame of layer I); with `FF EA` (the reserved version `01`); or with the three bytes `Ogg`
- **THEN** the entry does not get an audio media type from the bytes, and the rules of the entry of other bytes give its media type

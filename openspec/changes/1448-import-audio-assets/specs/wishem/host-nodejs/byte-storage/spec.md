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

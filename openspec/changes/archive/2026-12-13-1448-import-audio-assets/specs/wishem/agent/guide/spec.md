## MODIFIED Requirements

### Requirement: The guide and the system prompt say which files the designer can import

The system prompt and the topic `assets` SHALL name the six media types that the import accepts: `image/png`, `image/jpeg`, `image/webp`, `audio/ogg`, `audio/mpeg`, and `audio/wav`. For a wish that needs a file of the designer of a different type, the agent SHALL say in its reply that the file cannot be imported, SHALL NOT tell the designer to import it, and SHALL add no component type for it.

#### Scenario: A wish for music from a file

- **WHEN** a test reads `prompt/system.md` and the topic `assets`
- **THEN** each names the six media types, names OGG, MP3, and WAV files as files that the designer can import

#### Scenario: Only the accepted media types

- **WHEN** a test finds each media type of the form `<type>/<subtype>` in the parts of `prompt/system.md` and of the topic `assets` that are about the import
- **THEN** each found media type is one of the six import types or `audio/*`, and the text does not say that the import accepts only PNG files

#### Scenario: A file of a type that the import refuses

- **WHEN** a test reads `prompt/system.md` and the topic `assets`
- **THEN** each names a FLAC file and a video file as files that cannot be imported, and tells the agent not to tell the designer to import them

## ADDED Requirements

### Requirement: The guide and the system prompt give the type of an imported file

The system prompt and the topic `assets` SHALL say that an imported file becomes an asset of the first component type with a `bytes` field that accepts its media type. They SHALL say that a sound type is a component type with a `bytes` field that accepts `audio/*`, and that a new project has the type `Sound`.

#### Scenario: A wish to import music into a product with no sound type

- **WHEN** a test reads `prompt/system.md` and the topic `assets`
- **THEN** each says that the agent adds a component type with a `bytes` field that accepts `audio/*` when the product has none, and that the designer then imports the file with the drop or the button `Import files`

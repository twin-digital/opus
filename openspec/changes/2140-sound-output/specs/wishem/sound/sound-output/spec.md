# Spec Delta

## Purpose

Defines the sound output of a Wishem construct: an output subsystem in the browser that reads the joined state through a port and plays the music and the sound effects that the state holds, with no write to the state.

## ADDED Requirements

### Requirement: The sound output finds sound components by the mark

The sound output SHALL read only the components whose type has the mark `sound`. For the mark `music`, the track is the value of the first field of the type `asset`. For the mark `effect`, the sound is the value of the first `asset` field, and the request counter is the value of the first `number` field. The sound output SHALL NOT read a label.

#### Scenario: A renamed type and field

- **WHEN** the designer renames the type `Music` to `Theme` and its field `track` to `song`, and the game runs
- **THEN** the sound output plays the same track as before

#### Scenario: A type with no mark

- **WHEN** a type with no mark has the label `Music` and an `asset` field that names an audio asset
- **THEN** the sound output plays nothing for its components

### Requirement: The audio bytes of an asset

The audio bytes of an asset SHALL be the value of the first `bytes` field of an enabled component of the asset whose field accepts a media type that starts with `audio/`. The sound output SHALL get the bytes from the URL that `bytesUrl` of the port gives for that hash.

#### Scenario: An asset of the type Sound

- **WHEN** a music component names an asset with a component `Sound` whose field `bytes` holds the hash of `theme.wav`
- **THEN** the sound output loads `bytesUrl(<hash>)` and plays those bytes

### Requirement: The music of the state

The music of a state SHALL be the track of the first enabled music component of an enabled entity, in the order of the entities and of their components, that has a track value with audio bytes. The sound output SHALL play the music in a loop. It SHALL start a track only while the audio runs; a track that becomes the music while the audio does not run SHALL start when the audio runs, if it is still the music.

#### Scenario: One music component

- **WHEN** the state has one entity with a music component whose track is the asset `theme`, and the time runs
- **THEN** the sound output starts the bytes of `theme` one time, in a loop

#### Scenario: Music before the audio runs

- **WHEN** the state has music and the audio does not run yet, and the audio then runs after a gesture
- **THEN** the sound output resumes the audio, and then starts the track one time

#### Scenario: Two music components

- **WHEN** two entities each have a music component with a track, the first `theme` and the second `battle`
- **THEN** only `theme` plays

#### Scenario: A disabled music component

- **WHEN** the music component of `theme` is disabled
- **THEN** no music plays, or the next music component with a track plays

### Requirement: A change of the track

When the music of a new state is not the music of the earlier state, the sound output SHALL stop the earlier track and start the new track. When the music of a new state is the same asset as before, the sound output SHALL NOT start it again.

#### Scenario: A handler changes the track

- **WHEN** a handler sets the track from `theme` to `battle` at a tick
- **THEN** the sound output stops `theme` and starts `battle` one time

#### Scenario: A handler sets the same track again

- **WHEN** a handler sets the track to `battle` while `battle` plays
- **THEN** the sound output starts nothing and stops nothing

#### Scenario: A track with no value

- **WHEN** the track field of the only music component has no value
- **THEN** no music plays, and the page shows no error

### Requirement: A sound effect plays at a request

The sound output SHALL play the sound of an effect component one time when the request counter of a new state is larger than in the earlier state that the sound output read, and the value `ticks` of the part `time` is not smaller than in that earlier state. A missing counter value SHALL count as 0.

#### Scenario: A handler asks for an effect

- **WHEN** a handler increases the counter of an effect component with the sound `coin` from 0 to 1 at a tick
- **THEN** the sound output starts the bytes of `coin` one time, with no loop

#### Scenario: No request

- **WHEN** a tick does not change the counter
- **THEN** the sound output starts no effect

#### Scenario: A change in the inspector while the game runs

- **WHEN** the game runs and the designer changes the counter of an effect component from 0 to 1 in the inspector
- **THEN** the sound output starts the sound of the component one time

### Requirement: Two requests of the same sound in one state

The sound output SHALL play each asset at most one time for each new state, also when the counter of one effect component increases by more than 1, or when two effect components with the same sound make a request in the same state. Two effect components with different sounds SHALL each play.

#### Scenario: A counter increases by 2

- **WHEN** a handler increases the counter of the effect `coin` from 0 to 2 in one tick
- **THEN** the sound output starts `coin` one time

#### Scenario: Two components with the same sound

- **WHEN** two effect components with the sound `coin` each increase their counter in the same tick
- **THEN** the sound output starts `coin` one time

### Requirement: A sound of the past does not play

The first state that the sound output reads, and each state whose `ticks` is smaller than in the earlier state, SHALL set the counters that the sound output compares, and SHALL play no effect. The music SHALL be the music of that state.

#### Scenario: Step back

- **WHEN** a handler asked for `coin` at tick 5, the designer pauses at tick 6 and selects `Step back` two times
- **THEN** the sound output starts no effect

#### Scenario: Step back across a request while paused

- **WHEN** a handler asked for `coin` at tick 90, the time is paused at tick 100, the designer selects `Step back` until tick 89, and then `Step` one time
- **THEN** the sound output starts no effect

#### Scenario: A rewind changes the music

- **WHEN** the track changed from `theme` to `battle` at tick 10, and a rewind goes to tick 4
- **THEN** the sound output stops `battle`, starts `theme`, and starts no effect

#### Scenario: A replay

- **WHEN** a new construct applies a record in which handlers asked for effects, and the sound output attaches to it
- **THEN** the sound output starts the music of the last state and no effect

### Requirement: Pause, step, and stop

While `running` of the part `time` is false, the sound output SHALL suspend the audio, and SHALL play no effect of a new state. When `running` becomes true, it SHALL resume the audio. When it detaches, it SHALL stop each sound and close the audio.

#### Scenario: Pause

- **WHEN** music plays and the designer presses `Pause`
- **THEN** the sound output suspends the audio, and `Resume` resumes the same track with no new start

#### Scenario: A step while paused

- **WHEN** the time is paused and a step makes a request of `coin`
- **THEN** the sound output starts no effect

#### Scenario: Detach

- **WHEN** the sound output detaches while music plays
- **THEN** it stops the track and closes the audio

### Requirement: The gesture of the player

The sound output SHALL try to resume the audio when it attaches and at each `pointerdown` and `keydown` of the window, until the audio runs. A refused resume SHALL give no error and no log line. An effect of a state that comes while the audio does not run SHALL NOT play later.

#### Scenario: No gesture yet

- **WHEN** the browser refuses audio until a gesture, and the page attaches the sound output with music in the state
- **THEN** the page shows no error, the console has no error, and the music sounds after the first key or click

#### Scenario: Effects before the gesture

- **WHEN** handlers asked for `coin` three times before the first gesture
- **THEN** `coin` does not play at the gesture

### Requirement: Bytes that do not play

When the bytes of an asset do not load or do not decode, the sound output SHALL play nothing for that asset, SHALL write one warning line that names the asset ID to the console, and SHALL continue. A state change SHALL try the bytes of an asset again only when its hash changes.

#### Scenario: Bytes that do not decode

- **WHEN** a music component names an asset whose `audio/wav` bytes are not a WAV file
- **THEN** no music plays, the console has one warning with the asset ID, and the effects still play

### Requirement: The sound output writes nothing

The sound output SHALL use only `read`, `subscribe`, and `bytesUrl` of its port. It SHALL send no input, and the fields of the model SHALL have the same values with and without it.

#### Scenario: The same record with and without the sound output

- **WHEN** the same inputs run in two constructs, one with the sound output attached and one with no sound output
- **THEN** the two joined states are equal after each input

### Requirement: A problem names an asset that is not audio

The workbench SHALL show a warning in the problem list for each sound component whose `asset` value names an asset with no audio bytes. The message SHALL name the asset, the entity, and the component type. A track with no value SHALL give no problem.

#### Scenario: An image as the track

- **WHEN** the track of the music component of the entity `Level` names the asset `x`, which holds only an image
- **THEN** the problem list has the warning `The music component "Music" of the entity "Level" names the asset "x", which holds no audio file.`

#### Scenario: No track

- **WHEN** the track has no value
- **THEN** the problem list has no sound problem

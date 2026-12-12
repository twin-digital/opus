# Design

## Context

See proposal.md "Why". This plan starts from `main` after the merge of #1448 (change `1448-import-audio-assets`). The apply does not start before that merge. From #1448:

- `core/src/media-types.ts` has `AUDIO_MEDIA_TYPES` (`audio/ogg`, `audio/mpeg`, `audio/wav`). The byte index keeps the media type and the size of audio bytes.
- A new project has the type `Sound` (`ct_3f09edcf-81a0-4b72-b545-db40349ef241`, one `bytes` field that accepts `audio/*`) next to `Image`.
- The workbench imports OGG, MP3, and WAV files as assets of the type `Sound`. A build serves `/bytes/<hash>` with the audio media type.
- `workbench-app/src/test/audio-files.ts` has `makeAudioFile(kind, minBytes)`. It loads with plain Node.js.

On `main` today:

- `ComponentTypeDefinition` (`core/src/model.ts`) is `{ id, label, fields }`. `validate-model.ts` builds each definition from the keys that it knows, so an unknown key is dropped.
- The stage is `workbench-app/src/tools/RunTool.tsx`. It draws `<Renderer port={stagePort} …>`. `runState` gives the status `Stopped`, `Starting`, `Running`, `Paused`, or `Failed`.
- The page of a build is `product-build/src/page/ProductPage.tsx`. It draws `<Renderer port={state.ports.output} …>` and shows the cover `Start` or `Resume` while `time.running` is false.
- A port gives `read()`, `subscribe(listener)`, and, for a link port, `bytesUrl(hash)`. The joined state has the parts `store` (the model: `definitions`, `entities`, `assets`) and `time` (`now`, `ticks`, `running`).
- A step back on the stage is `constructs/rewind`: the state of the product construct goes back, and `ticks` goes down. A replay is a new construct that applies a record before it starts.
- The problem panel joins the part `problems` with page lists (`useProblems(port, pageLists)` in `problem-sources.ts`). `view-problems.ts` is a page list.
- A script handler gets the props of its own component and returns the changed props (`sample-product/scripts/Count.ts`).

## Goals / Non-Goals

**Goals:**

- One sound output, in one package, on the stage and on the page of a build, with the same calls for the same states.
- Music and effects come only from the state. A rewind, a step back, and a replay play no effect of the past.
- A person sets up music by hand with no script and no view. The agent sets up the same components with its tools.

**Non-Goals:**

- Mute and volume (#2141), a listen control in the workbench (#2143), the guide topic of the agent and the read of the sounds of a run (#2145).
- A sound with no file, a generated sound (#482), a sound with a position, the PixiJS page, and the Godot application.
- An editor of component types in the workbench. The mark is in the definition file and in the agent tool only.
- Cross-fade, timing within a tick, or a start offset of the music after a rewind. The music starts from its start.

## Decisions

### D1: The mark `sound` of a component type

`ComponentTypeDefinition` gets the optional key `sound: 'music' | 'effect'`. The validation (`validate-model.ts`):

- keeps `sound` when its value is `music` or `effect`;
- gives an error for another value: `Component type "<label>" has \`sound\` <value>, which is not "music" or "effect"`(path`definitions/<i>/sound`);
- gives an error for `music` with no `asset` field: `Component type "<label>" has \`sound\` "music", but has no field of the type "asset"`;
- gives an error for `effect` with no `asset` field or no `number` field, with the same form and the missing field type.

The store writes a definition as the object that it holds, so the definition file keeps the key. A test of `host-nodejs` proves the round trip (write, start again, read).

The agent tool `addComponentType` gets `sound: z.enum(['music', 'effect']).optional()` with the description `Optional. "music" makes the type the music of the game: the sound output plays its first asset field in a loop. "effect" makes the type a sound effect: the sound output plays its first asset field when its first number field increases.` The definition gets the key only when the argument has it.

Alternative: find the types by the fixed IDs of the starter types. Rejected: a type that the agent makes, or a copy of a starter type, gets a new ID, and the issue asks for a mark.

Alternative: a mark on each field (`role: 'track'`). Rejected: more keys and more rules for the same result. The first field of a type is a rule that a person can see in the inspector.

### D2: The starter types `Music` and `Sound effect`

`workbench-archive/src/launcher/new-project.ts` writes two more definition files, byte for byte:

```json
{
  "id": "ct_492f929a-9168-483c-9c3c-f175743e87d1",
  "label": "Music",
  "sound": "music",
  "fields": [
    {
      "id": "fld_cd139417-43ff-484b-afb1-f5b564612eb9",
      "label": "track",
      "type": "asset",
      "requires": "ct_3f09edcf-81a0-4b72-b545-db40349ef241"
    }
  ]
}
```

```json
{
  "id": "ct_de6207c6-43e0-4cfa-90ec-991d59b3c297",
  "label": "Sound effect",
  "sound": "effect",
  "fields": [
    {
      "id": "fld_115d3a20-31b4-488e-906e-748a7d003912",
      "label": "sound",
      "type": "asset",
      "requires": "ct_3f09edcf-81a0-4b72-b545-db40349ef241"
    },
    { "id": "fld_c75ad164-8514-44e0-ab16-b92c31f8e061", "label": "plays", "type": "number" }
  ]
}
```

The `requires` of the type `Sound` makes the inspector offer only sound assets, and the store refuses an asset with no component `Sound`. The four files of a new project are also the files of the fixture `sample-product/fixtures/sound-new/` (D8). A test of `workbench-archive` compares the two sets byte for byte.

### D3: The new package `sound-web`

`nodejs/wishem/sound-web` (`@thrashplay/wishem-sound-web`, private, `"type": "module"`, no Node.js API). Dependencies: `@thrashplay/wishem-core` and `@thrashplay/wishem-hub` (types of a port). No React: each page attaches it in an effect. Exports:

- `.`: `observeSound`, `soundProblems`, `attachSoundOutput`, and their types.
- `./testing`: `FakeAudioContext`, `fakeAudioLog`, `FAKE_AUDIO_SCRIPT`, and the type `AudioCall`.

`pnpm sync` gives the package its config. The repo-kit entry and the README list follow. The tests of `docs-check` need more for each Wishem package: the devDependency `@thrashplay/wishem-lint-rules: workspace:*`, `eslint.config.d/20-wishem-rules.js` and a `turbo.json` with the lint inputs (as in `renderer-react`; `wishem-lint.test.ts`), and the dependency `@thrashplay/wishem-sound-web: workspace:*` in `workbench-archive/package.json` (`wishem-dependencies.test.ts`). `nodejs/wishem/CLAUDE.md` ("Packages") gets the line of the package. The render script of the package dependency view runs, because the change adds a package and the edges `sound-web → core`, `sound-web → hub`, `workbench-app → sound-web`, and `product-build → sound-web`.

### D4: The rules: `observeSound`

`observeSound(previous, joined)` is a pure function. `previous` is the last `Observation` or `undefined`. It returns the new `Observation` and the `SoundPlan` of the new state:

1. `sounds = soundComponents(model)`: for each enabled entity, in order, and each enabled component, in order, whose definition has `sound`: the music track (the first `asset` field) or the effect sound and counter (the first `asset` field and the first `number` field). A missing counter is 0.
2. `audioOf(assetId)`: the hash of the first `bytes` value of an enabled component of the asset whose field accepts a type that starts with `audio/` (D1 of #1448: the store accepts only bytes of an accepted type). No such value gives `undefined`.
3. `music`: the first music entry whose track has audio bytes: `{ asset, hash }`, or `undefined`.
4. `forward = previous !== undefined && ticks >= previous.ticks`. A state with the same `ticks` is a change in the present, for example an edit in the inspector. A step back and a rewind always give fewer `ticks`.
5. `effects`: when `forward`, each distinct asset (in the order of the first request) of the effect entries whose counter is larger than the counter of the same component ID in `previous.counters`, and whose sound has audio bytes. A component that is new in this state has the earlier counter 0. Otherwise no effect.
6. The new `Observation` holds `ticks` and the counter of each effect component ID.

`ticks` is `time.ticks`, or 0 with no part `time`. A state with no part `store` gives no music and no effect.

### D5: The engine: `attachSoundOutput`

`attachSoundOutput(port, options)` returns `detach()`. It subscribes to the port, runs `observeSound` for each new state (by identity of `store` and `time`, as the motion store of `renderer-react` does), and applies the plan:

- **Context.** One context from `options.createContext` (default `() => new AudioContext()`), made at attach. When the global has no `AudioContext`, the output does nothing and writes no line.
- **Bytes.** One cache for each hash: `load(url)` (default `fetch(url).then(r => r.arrayBuffer())`), then `context.decodeAudioData`. A failure writes `wishem: the sound of the asset <id> did not load: <message>` with `console.warn` one time for each hash, and the hash stays failed. Each new state preloads the hashes of all sound entries.
- **Music.** When `plan.music.hash` is not the hash that plays: stop the source of the old track at once. Start a new `AudioBufferSourceNode` with `loop = true` only when the buffer is ready and the context state is `running`. When the context does not run, the start waits for the event `statechange` to `running`. When the music changes again before the start, the waiting track starts nothing. So each log has `resume` before the first `start` of a track, and a slow load delays a start but does not remove it while the track stays the music.
- **Effects.** When the context state is `running` and `time.running` is true: for each effect hash, start a source with `loop = false` when its buffer is ready. When the buffer is not ready, start it when it is ready, unless a newer state came with `forward` false, or the output detached. When the context does not run, drop the effect.
- **Time.** When `time.running` changes to false and the context runs: `context.suspend()`. When it changes to true and the context does not run: `context.resume()`. Each promise is caught with no line.
- **Gesture.** At attach and at each `pointerdown` and `keydown` of `options.target` (default `window`, capture phase), while the context state is not `running` and `time.running` is true: `context.resume()`, caught with no line. The listeners go at `detach`.
- **Detach.** Stop each source, `context.close()` (caught), remove the listeners and the subscription. A second call does nothing.

### D6: The fake audio interface

`FakeAudioContext` (in `./testing`) has the shape of the part of `AudioContext` that D5 uses. It writes into a log only the calls that change something: a `resume` that changes `state` from `suspended` to `running`, a `suspend` that changes it from `running` to `suspended`, the first `close`, each `start` of a source, and each `stop` of a started source. A refused `resume`, and a `resume` or `suspend` with no change of `state`, write no entry. The log entries:

```ts
type AudioCall =
  { op: 'resume' | 'suspend' | 'close' } | { op: 'start'; bytes: number; loop: boolean } | { op: 'stop'; bytes: number }
```

`bytes` is the byte length of the data that `decodeAudioData` gets (the length of the file), so each fixture file has its own value. The context starts with `state` `suspended`. `resume()` refuses with a `NotAllowedError` while `fakeAudio.gesture` is false, as a browser does before a gesture. A test sets `gesture` true, or the fake sets it at the first `pointerdown` or `keydown` when it runs in a browser. `decodeAudioData` refuses bytes that do not start with `RIFF`, `OggS`, `ID3`, or an MPEG frame.

`FAKE_AUDIO_SCRIPT` is a self-contained script text. A Playwright test gives it to `page.addInitScript`. It sets `window.AudioContext` to the fake and `window.__wishemAudioLog` to the log.

### D7: The mount points

- **Stage.** `RunTool` attaches the output in an effect while the status is `Running` or `Paused` and `stage.state` is `connected`, with the port of the stage link. (`stagePortOf` also gives a port in the state `down`; the output does not use it then.) The effect detaches it at a change of the port, at another status, and at unmount.
- **Problems.** `workbench-app` adds `soundProblems(product model)` as a page list of `useProblems`, where the view problems are added. The list comes from the part `product` of the workbench link, so it shows also while `play` is stopped.
- **Build.** `ProductPage` attaches the output to `state.ports.output` while `state.status` is `linked`, and detaches it at `down` and at unmount. It writes each text of `soundProblems` of the state with `console.warn`, one time for each text, as `Renderer` writes the view warnings.

### D8: The fixtures

No audio file is committed. Each one is made at test time.

- `sample-product/fixtures/sound/`: a product model and its scripts for the record tests. The types are `Sound` (D2 of #1448), `Level music` (`sound` `music`; fields `song`: asset, `tick`: number), and `Pickup` (`sound` `effect`; fields `clip`: asset, `plays`: number, `tick`: number). The labels are not the labels of the starter types, so the tests prove D1. The assets are `theme`, `battle`, and `coin`, with `assets/theme.wav`, `assets/battle.wav`, `assets/coin.wav`. The script `Level music` sets `song` to `battle` at tick 30 and to `battle` again at tick 45. The script `Pickup` adds 2 to `plays` at tick 20 and 1 at tick 90. Each script increases its own `tick` at each `time/advance`.
- `sample-product/fixtures/sound/write-audio.mjs`: a plain Node.js script that writes the three WAV files (16-bit PCM, 8000 Hz, a sine of 440, 660, and 880 Hz, of 0.50 s, 0.75 s, and 0.10 s). The bytes are the same at each run, so the hashes in the model are fixed. A test of `sample-product` writes the files and checks the hashes.
- `sample-product/fixtures/sound/expected-calls.json`: the call list of the shared run (D9), steps R1–R3. `sample-product/fixtures/sound/expected-stage-tail.json`: the entries that steps S1–S4 of D9 add on the stage.
- `sample-product/fixtures/sound-new/`: the four definition files of a new project (D2), the asset `theme` (an asset `Sound` with `assets/theme.wav` of D8), and one entity `Level` with no component. The by-wish test uses it.

### D9: The shared run of the fixture `sound`

The stage test and the build test do the same steps R1–R3 with the clock running (`stepMs` 50), and compare the log with `expected-calls.json`. So the two lists are the same by construction (acceptance criterion 8). Each step waits for the log to have its entries (a hold point with its own limit), and then the test does the next step. The order of the entries comes from the ticks, not from the time of the test: the requests are at least 10 ticks apart, and D5 starts a late buffer when it is ready.

| Step | Stage                               | Page of a build                                                  | Entries that the log gets                                                                    |
| ---- | ----------------------------------- | ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| R1   | `Run`, then a key press on the page | `Start` (the build started with `--paused`), then a key press    | `resume`; `start` theme, loop                                                                |
| R2   | wait                                | wait                                                             | `start` coin (tick 20); `stop` theme, `start` battle, loop (tick 30); `start` coin (tick 90) |
| R3   | `Pause`                             | `time/set-running` false through the input port of a link client | `suspend`                                                                                    |

The stage test then does S1–S4 (`expected-stage-tail.json`). The time is paused, so each `Step back` and each `Step` waits for the tick readout of the run bar before the next press:

| Step | Action                                                                          | Entries that the log gets                                                                 |
| ---- | ------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| S1   | `Step back` until the readout shows tick 89 (the counter of `Pickup` goes down) | none: a step back plays no effect                                                         |
| S2   | `Step` one time (tick 90: the script asks for coin again, in a paused state)    | none: a step while paused plays no effect                                                 |
| S3   | `Step back` until the readout shows tick 29 (the track of that state is theme)  | `stop` battle; the start of theme waits for the context                                   |
| S4   | `Resume`, wait for the entry `start` battle, then `Stop`                        | `resume`; `start` theme, loop; `stop` theme, `start` battle, loop; `stop` battle; `close` |

The tick 90 of S2 and the restored counter of S1 make a history in which the values of the past differ from the values of the present, so an output that plays an effect at a step back or at a paused step fails S1 or S2. The stage has no rewind control of more than one tick: S3 is a sequence of `Step back` presses (`constructs/rewind`). In S4 the test presses `Stop` after it sees `start` battle and before tick 90.

## Interfaces

`core` (`src/model.ts`):

```ts
export type SoundMark = 'music' | 'effect'
export const SOUND_MARKS: readonly SoundMark[]
export interface ComponentTypeDefinition {
  id: Id
  label: string
  fields: FieldDefinition[]
  /** Only on a sound type: the sound output reads its components. */
  sound?: SoundMark
}
```

`agent` (`src/tools/schemas.ts`): `addComponentTypeSchema` gets `sound: z.enum(['music', 'effect']).optional()`.

`sound-web` (`src/index.ts`):

```ts
import type { JoinedState, Port } from '@thrashplay/wishem-hub'
import type { Id, Model, ProductProblem } from '@thrashplay/wishem-core'

export interface Observation {
  readonly ticks: number
  /** The request counter of each effect component, by component ID. */
  readonly counters: ReadonlyMap<Id, number>
}
export interface SoundRef {
  readonly asset: Id
  readonly hash: string
}
export interface SoundPlan {
  readonly music: SoundRef | undefined
  readonly effects: readonly SoundRef[]
}
export const observeSound: (
  previous: Observation | undefined,
  joined: JoinedState,
) => { observation: Observation; plan: SoundPlan }

/** One warning for each sound component whose asset value names an asset with no audio bytes. */
export const soundProblems: (model: Model) => ProductProblem[]

export type SoundPort = Pick<Port, 'read' | 'subscribe'> & { bytesUrl?: (hash: string) => string }
export interface SoundOutputOptions {
  /** Default: `new AudioContext()`. */
  createContext?: () => AudioContextLike
  /** Default: `fetch`. */
  load?: (url: string) => Promise<ArrayBuffer>
  /** Default: `window`. */
  target?: Pick<EventTarget, 'addEventListener' | 'removeEventListener'>
}
export const attachSoundOutput: (port: SoundPort, options?: SoundOutputOptions) => () => void
```

`AudioContextLike` is the part of `AudioContext` that D5 uses: `state`, `destination`, `resume`, `suspend`, `close`, `decodeAudioData`, and `createBufferSource`.

`sound-web` (`src/testing.ts`):

```ts
export type AudioCall =
  { op: 'resume' | 'suspend' | 'close' } | { op: 'start'; bytes: number; loop: boolean } | { op: 'stop'; bytes: number }
export interface FakeAudio {
  readonly log: AudioCall[]
  gesture: boolean
  createContext: () => AudioContextLike
}
export const createFakeAudio: () => FakeAudio
/** Sets `window.AudioContext` and `window.__wishemAudioLog`. For `page.addInitScript`. */
export const FAKE_AUDIO_SCRIPT: string
```

## Data model

New: the key `sound` of a component type. Modified: nothing else.

```mermaid
classDiagram
  class ComponentTypeDefinition {
    id
    label
    sound? music|effect
    fields
  }
  class FieldDefinition {
    id
    label
    type
    requires?
  }
  class Asset {
    id
    components
  }
  ComponentTypeDefinition "1" --> "*" FieldDefinition
  FieldDefinition --> Asset : asset value
```

The life of the audio of one sound output:

```mermaid
stateDiagram-v2
  [*] --> Suspended : attach
  Suspended --> Running : resume after a gesture, time runs
  Running --> Suspended : time paused
  Suspended --> Closed : detach
  Running --> Closed : detach
  Closed --> [*]
```

## The flow of a sound

```mermaid
sequenceDiagram
  participant S as Script handler
  participant H as Hub of the construct
  participant P as Page (stage or build)
  participant O as Sound output
  participant A as AudioContext
  S->>H: returns plays + 1 at tick 20
  H-->>P: new joined state (link)
  P-->>O: port listener
  O->>O: observeSound: forward, coin
  alt the context runs and time runs
    O->>A: createBufferSource, start (coin)
  else no gesture yet, or paused
    O->>O: drop the effect
  end
  Note over P,O: rewind: ticks go down, no effect, music of that state
  P->>O: detach (Stop, link down)
  O->>A: stop each source, close
```

## Failure Modes

| Failure                                   | Behavior                                                   | Recovery                                 |
| ----------------------------------------- | ---------------------------------------------------------- | ---------------------------------------- |
| The browser refuses `resume` (no gesture) | No error, no line; music starts at resume; effects drop    | The next `pointerdown` or `keydown`      |
| `fetch` of the bytes fails or times out   | One warning with the asset ID; nothing plays for that hash | A new hash (a new import), or a reload   |
| Bytes that do not decode                  | Same as a failed fetch                                     | Same                                     |
| The track changes while its bytes load    | The late buffer starts nothing                             | None needed                              |
| A state comes twice (same identity)       | No new plan                                                | None needed                              |
| The link goes down                        | Detach: each sound stops                                   | The page attaches again at the next link |
| No `AudioContext` in the global           | The output does nothing                                    | None                                     |

The load of a hash is idempotent: one request for each hash while the output is attached. A start is not idempotent; the comparison with the earlier observation (D4) stops a second start of the same request.

## Examples

A problem row (D7) for the fixture of Task 5, step 7 of the test guide:

```
warning  The music component "Music" of the entity "Level" names the asset "x", which holds no audio file.
```

For an effect component: `The sound effect component "Sound effect" of the entity "Level" names the asset "x", which holds no audio file.` The entity text is the label of the entity that the product panel shows. The asset text is the label of the asset that the assets section shows. The problem thing is `{ kind: 'field', entity, component, componentType, field, label }` of the asset field.

A console line of a build:

```
wishem: the sound of the asset ast_5d0c… did not load: Unable to decode audio data
```

The fake log of steps R1–R3 of D9 (`expected-calls.json`; the byte lengths are the lengths of the three WAV files):

```json
[
  { "op": "resume" },
  { "op": "start", "bytes": 8044, "loop": true },
  { "op": "start", "bytes": 1644, "loop": false },
  { "op": "stop", "bytes": 8044 },
  { "op": "start", "bytes": 12044, "loop": true },
  { "op": "start", "bytes": 1644, "loop": false },
  { "op": "suspend" }
]
```

## UI

No visible change. The sound output has no element, no control, and no new component or token. The problem row uses the existing row of the problem panel. The style guide does not change. Keyboard and focus do not change: the gesture listeners are passive and call no `preventDefault`.

## Package Impact

| Package             | Published | Bump  | Why                                                                                                                    |
| ------------------- | --------- | ----- | ---------------------------------------------------------------------------------------------------------------------- |
| `core`              | private   | minor | The mark `sound` and its validation.                                                                                   |
| `agent`             | private   | minor | `addComponentType` takes `sound`.                                                                                      |
| `host-nodejs`       | private   | none  | A test only (the round trip of the mark).                                                                              |
| `workbench-archive` | private   | minor | A new project has `Music` and `Sound effect`; the dependency `sound-web` (the command depends on each Wishem package). |
| `sound-web` (new)   | private   | minor | The sound output and the fake audio interface.                                                                         |
| `sample-product`    | private   | minor | The fixtures `sound` and `sound-new`.                                                                                  |
| `workbench-app`     | private   | minor | The stage plays the sound; the sound problems; two e2e modes.                                                          |
| `product-build`     | private   | minor | The page of a build plays the sound.                                                                                   |

The gate runner adds each dependent that `check-change.mjs` names. No breaking change: a definition with no `sound` is as before.

## Architecture

No new container, process, or store. The sound output runs in the page of the workbench and in the page of a build, which are the existing containers. The C4 levels do not change. The change adds the package `sound-web` and five edges (also `workbench-archive → sound-web`), so the task that adds the package runs the render script of the package dependency view, and `render.mjs --check` passes. `docs/architecture/README.md` changes in three places, which the test `architecture.test.ts` of `docs-check` reads: the table of the package view gets the row `sound-web` (layer 3, "The sound output. It plays the music and the sound effects of the joined state of a port in a browser."); the rows of the workbench page and of the product page of the container table name `sound-web`; and "Component diagram: the page of the workbench" gets the component "Sound output" (`sound-web`), which reads the stage link, with its diagram files made again by the render script. The implementer looks at each changed diagram in each theme (the `diagrams` skill). `docs/concepts.md` ("Subsystems": sound is an output subsystem in the browser, with the mark), `docs/glossary.md` (`sound mark`, `music component`, `sound effect component`, `sound output`), and `docs/designer-guide.md` (a section "Sound" with the two ways) describe it.

## Tests and fixtures

Each test with a browser or a real process keeps the margin rule: each wait has its own limit of at least 3 times the expected time, each limit is less than the test timeout, and the `finally` block stops each process. The implementer runs each new or changed test of this kind 5 times (3 plain, 2 with `under-load.mjs`) and reports the 5 result lines.

- `core/src/validate-model.test.ts`: each scenario of "A component type can have the mark sound". `host-nodejs/src/model-folder.test.ts` (or the round-trip test of the definition files): the scenario "The mark stays in the definition file".
- `agent/src/tools/definitions.test.ts`: the two scenarios of `addComponentType`.
- `workbench-archive`: the unit tests of `new-project.ts` and `tests/project.guide.test.ts`: four files, the line `4 component types`, and the files equal to `sample-product/fixtures/sound-new/`.
- `sound-web/src/observe-sound.test.ts`: each scenario of the rules (D4) with hand-made joined states; `sound-problems.test.ts`; `attach-sound-output.test.ts` with `createFakeAudio` and a port over a real hub with `core` stores and the clock (pause, step, rewind by `hub/rewind`, a replay with the hub option `record`, a refused resume, detach, decode failure, two constructs with and without the output and equal states).
- `workbench-app/src/tools/RunTool.sound.test.tsx`: attach and detach by status, with a fake port. `tests/sound-stage.guide.spec.ts`: the e2e mode `--sound` (the fixture `sound`), `FAKE_AUDIO_SCRIPT`, steps R1–R3 of D9 with the log equal to `expected-calls.json`, then S1–S4 with the new entries equal to `expected-stage-tail.json`. `tests/sound-by-hand.guide.spec.ts`: a new project (the pattern of `import-audio.guide.spec.ts` of #1448), the import of `theme.wav` of D8, the entity, the component `Music`, the asset, `Run`, a key: the log is resume and one start with loop. Then the image case: the spec imports a PNG file (asset `x`), writes the definition file `ct_492f929a-9168-483c-9c3c-f175743e87d1.json` with no key `requires` in the running workbench, and waits for the change with a poll that has its own limit. It selects `x` in the field `track` in the inspector, and reads the problem row of the Examples. Then it restores the state in this order: it clears the field `track` (the button of the field), writes the definition file again with `requires`, and waits with a poll for the problem list with no sound problem. The store refuses `requires` while the track names `x`, so the order is necessary.
- `product-build/tests/sound.page.ui.test.ts`: a build of the fixture `sound` with `--paused`, the page with `FAKE_AUDIO_SCRIPT`, no console error before `Start`, then steps R1–R3 of D9 (the pause of R3 through a link client with an input port), and the log equal to `expected-calls.json`. The test sends no `time/advance`.
- `workbench-app/tests/sound-by-wish.guide.spec.ts`: the e2e mode `--sound-wish` (the fixture `sound-new` and a scripted adapter with `tests/fixtures/sound-wish/scripts.json`: `addComponent` of `Music` to `Level`, `setField` of `track` to the asset `theme`), a wish, `Run`, a key: the log is equal to the log of `sound-by-hand.guide.spec.ts`. The two specs read the expected log from one file, `tests/fixtures/sound-wish/expected-calls.json`.

## The test guide

The file `nodejs/wishem/docs/milestones/sound-and-music.md` (new, and a row in `docs/milestones/README.md`) holds the manual steps of the milestone. This change writes its first section. Each result is the result after the change. Port 4797 is an example: use a free port that the table of `docs/flow/ports.md` does not hold, and no port from 4771 to 4773. `$WORK` is a new empty folder. `$WISHEM` is `node $PWD/nodejs/wishem/workbench-archive/bin/wishem.js`; run `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm build --filter ./nodejs/wishem/workbench-archive...` first. Use a browser with sound and speakers or headphones.

1. `node nodejs/wishem/sample-product/fixtures/sound/write-audio.mjs "$WORK/audio"`. Result: `theme.wav`, `battle.wav`, and `coin.wav` in `$WORK/audio`.
2. `$WISHEM new "$WORK/game"`, then `cd "$WORK/game" && $WISHEM workbench --port 4797 --hub-port 0`. Result: the line `wishem: product: 4 component types, 0 entities`.
3. Open the address. Import `theme.wav` with `Import files`. Add an entity. Add the component `Music`. In the field `track`, select `theme`. Press `Run`. Result: after the first click or key on the page, you hear the tone of `theme.wav` in a loop. You wrote no script and no view. The stage shows the message of a product with no view (open Bug #1673); this is correct for this step.
4. Press `Pause`. Result: the sound stops. Press `Resume`. Result: the sound comes back.
5. Import `coin.wav`. Add the component `Sound effect` to the entity, and select `coin` in the field `sound`. Run the game. In the inspector, change `plays` from 0 to 1. Result: you hear `coin` one time. Change `plays` to 1 again. Result: no sound.
6. Press `Stop`. Result: each sound stops.
7. Import a PNG file. In a text editor, open the definition file `ct_492f929a-9168-483c-9c3c-f175743e87d1.json`, remove the key `requires`, and save. Select the PNG asset in the field `track`. Result: the problem list shows the warning of the Examples with the name of the PNG asset. Run the game. Result: no music, no error. Stop the game. Clear the field `track`, then restore the file.
8. Build: `$WISHEM build --product product/model --product-scripts product/scripts --name game --out "$WORK/out/game"`. Start `node "$WORK/out/game/run.mjs" --port 4798 --paused`, and open `http://127.0.0.1:4798/`. Result: no error on the page. Press `Start`. Result: you hear the music of step 3.
9. Programs: `node nodejs/wishem/docs/flow-scripts/heavy.mjs pnpm exec turbo run test --filter @thrashplay/wishem-core --filter @thrashplay/wishem-agent --filter @thrashplay/wishem-sound-web --filter @thrashplay/wishem-sample-product --filter @thrashplay/wishem-workbench-archive`; then the same for `@thrashplay/wishem-workbench-app` and `@thrashplay/wishem-product-build`; then the three Playwright specs of `workbench-app` and `tests/sound.page.ui.test.ts` of `product-build`. Result: each run ends with exit code 0 and no failed test.

Steps 3–6 are the automatic tests of Task 5 with the fake audio. Step 8 is the test of Task 6. Steps 3, 4, 5, and 8 are the manual check that a person hears the music and one sound effect, on the stage and in a build (acceptance criterion 11).

## Open work in the same files

- #1448 changes `new-project.ts`, `project.guide.test.ts`, the designer guide, and the spec `wishem/distribution/project`. The delta of this change renames the requirement of #1448, so the archive of this change needs the archive of #1448 first. Each task merges `main` before it starts and reports each conflict.
- #2141 (mute and volume) and #2143 (listen in the workbench) will change `sound-web`. They are not started.
- Open Bug #1673 (the stage message of a product with no view gives no next step): the by-hand product of Task 5 has no view, so the stage shows `NO_VIEWS_MESSAGE` while the music plays. This change does not fix it. The specs of Task 5 do not read that message, and step 3 of the test guide names it.
- Open Bug #1761 (the lint of `workbench-archive` fails before its own build): Task 2 and Task 3 change `workbench-archive`. Build `workbench-archive` before its lint, and report the bug when the lint fails for this reason. This change does not fix it.

## Risks / Trade-offs

- [The link can give two ticks in one state] → An effect then plays one time for both requests, and the stage and the page can differ. The fixture puts requests at least 10 ticks apart (the clock gives at most 5 ticks in one call), and D9 waits for each entry.
- [A browser can suspend a context by itself] → The gesture listeners stay until the context runs again.
- [Music restarts from its start after a rewind or a change] → A Non-Goal; a later change can keep the position.
- [The archive of the delta of `wishem/distribution/project` fails before #1448 archives] → The apply starts after the merge of #1448, and #1448 archives in its own change.
- [The fake can drift from the browser] → The fake has only the calls of D5, and the manual steps of the test guide use a real browser.

## Migration Plan

No data migration. A project made before this change has no starter types `Music` and `Sound effect`. By hand, the designer copies the two files of D2 into `product/model/definitions/`; by a wish, the agent makes a type with `addComponentType` and `sound`. Rollback: revert the change. A definition with the key `sound` then loses the key at the next write, and the model stays valid.

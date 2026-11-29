## MODIFIED Requirements

### Requirement: The default export of a script holds its handlers

The default export of the code file SHALL be an object. Each key SHALL be the name of an event, and each value SHALL be a function, the handler of that event. The handlers of `time/advance`, `start`, `enable`, `disable`, `changed`, and `reload` SHALL run for the events of the same name. A handler of a custom name SHALL run for the input `update/send` with that name. A custom name SHALL have the form of "A custom name has a fixed form".

#### Scenario: A script with one handler

- **WHEN** the default export of `Count.ts` is `{ 'time/advance': handler }`
- **THEN** the check accepts the script, and the script listens only for `time/advance`

#### Scenario: No default export

- **WHEN** `Count.ts` has no default export
- **THEN** the check fails with the error `Count.ts: the default export is not an object of handlers`

#### Scenario: A value that is not a function

- **WHEN** the default export of `Count.ts` is `{ start: 3 }`
- **THEN** the check fails with the error `Count.ts: the handler "start" is not a function`

#### Scenario: A custom name

- **WHEN** the default export of `Count.ts` is `{ generate: handler }`
- **THEN** the check accepts the script, and an input `update/send` with the name `generate` for a component of its type runs the handler with the event `{ type: 'generate' }`

#### Scenario: A handler of reload

- **WHEN** the default export of `Count.ts` is `{ reload: handler }`
- **THEN** the check accepts the script, the script listens for `reload`, and the handler gets the event `{ type: 'reload' }`

#### Scenario: A custom name that is not correct

- **WHEN** the default export of `Count.ts` is `{ Reset_Title: handler }`
- **THEN** the check fails with the error `Count.ts: the handler name "Reset_Title" is not correct. A custom name has lowercase letters, digits, and hyphens.`

### Requirement: The generator writes a type of the props of each script

`generateScriptTypes` of the entry `script-types` SHALL write `<Name>.script.gen.ts` for each script sidecar of a folder whose component type has a definition. The file SHALL export the interface `Props` (one member for each name of the prop map whose field the definition has, in the order of the map) and the generic type `Handlers<Custom extends string = never>` (`Script<Props, Custom>`). The header SHALL name the command of the caller.

#### Scenario: The type of the color

- **WHEN** the generator runs for `Color.script.json` of the sample product
- **THEN** `Color.script.gen.ts` exports `Props` with the member `readonly color: string | undefined`, and `Handlers`

#### Scenario: A reference field

- **WHEN** the prop map names a field of the type `reference`, and a field of the type `reference-list`
- **THEN** their members have the types `string | undefined` and `readonly string[] | undefined`

#### Scenario: A generated file with no sidecar

- **WHEN** the folder holds `Old.script.gen.ts` and no `Old.script.json`
- **THEN** the generator removes `Old.script.gen.ts`

#### Scenario: The check

- **WHEN** the caller gives `check: true`, and `Color.script.gen.ts` is not current
- **THEN** the generator changes no file, and the result gives `Color.script.gen.ts` with the status `not-current`

#### Scenario: A custom handler in a typed script

- **WHEN** a script has the default export `{ 'reset-title': () => ({ title: 'Wishem' }) } satisfies Handlers<'reset-title'>`
- **THEN** the type check accepts the file, and the handler gets the props of the component type and the event `{ type: 'reset-title' }`

#### Scenario: A custom name that the type does not list

- **WHEN** a script has the default export `{ 'reset-title': handler } satisfies Handlers`
- **THEN** the type check fails for the key `reset-title`

## ADDED Requirements

### Requirement: A custom name has a fixed form

A custom name SHALL start with a lowercase letter, and SHALL have lowercase letters and digits with single hyphens between them (for example `generate` and `reset-title`). A custom name SHALL NOT be the name of an event: `time/advance`, `start`, `enable`, `disable`, `changed`, or `reload`. `isCustomEventName(name)` of `@thrashplay/wishem-scripts` SHALL give `true` for a name of this form that is not an event, and `false` for each other text.

#### Scenario: Correct names

- **WHEN** `isCustomEventName` gets `generate`, `reset-title`, and `step-2`
- **THEN** it gives `true` for each one

#### Scenario: Names that are not correct

- **WHEN** `isCustomEventName` gets `Reset`, `reset_title`, `-reset`, `reset-`, `2fast`, an empty text, and `time/advance`
- **THEN** it gives `false` for each one

#### Scenario: An event name

- **WHEN** `isCustomEventName` gets `start` or `reload`
- **THEN** it gives `false`

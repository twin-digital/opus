# The sidecars

A sidecar is a JSON file next to a code file. It attaches the code to a component type and maps prop names to fields. This topic gives the two kinds of sidecar, the rules for prop names, and the input map of the keys of the player.

## The script sidecar

The file is `<Name>.script.json`, next to `<Name>.ts` in the folder of the scripts.

```json
{
  "componentType": "ct_6af38bd9-a91d-49d9-9370-fa4e6c04769d",
  "props": { "count": "fld_ef085a2e-22ef-4409-bac4-9cd5648d0705" },
  "wish": { "text": "Count up at each tick.", "by": "designer" },
  "wishCode": "fnv1a64-510c4d99034e8332"
}
```

A sidecar with no code file is an error. A component type has one script or none.

The keys of a script sidecar:

- `componentType`: the ID of the component type of the script.
- `props`: the prop map.
- `wish`: the stored wish of the component type. It has `text` and `by`. `by` is `"designer"` or `"agent"`. The key is optional.
- `secrets`: the names of the secrets that the script needs, for example `["fake-image"]`. The agent declares the names with `sidecar.secrets` of `writeScript`. `[]` removes them. A write with no `secrets` keeps the names. A person can also add them. A value is never in a sidecar.
- `wishCode`: the mark of the stored wish and the code that `writeScript` wrote. A write sets it. Never write it by hand.

A stored wish with `by: "designer"` is never changed by the agent. The workbench writes it in a wish from the panel of the component type. A `writeScript` call keeps it. A write of new code with no new stored wish keeps the earlier `wishCode`, so the status of the script is `Hand-written`. A script with no stored wish shows `Hand-written`.

## The view sidecar

The file is `<name>.view.json`, next to the view file of the renderer.

```json
{
  "kind": "react",
  "componentType": "ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34",
  "props": { "title": "fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62" }
}
```

The entry `kind` names the renderer: `react`, `pixi`, or `godot`. A renderer ignores a sidecar of a different kind. See the topic `renderers`.

## The prop map

The entry `props` is the prop map. It maps the name of each prop to the ID of a field of the component type.

- A name matches `^[A-Za-z][A-Za-z0-9]*$`.
- Two names can map to one field.
- The empty map `{}` is correct.
- A sidecar with no prop map is an error.
- A view cannot use the names `wishem` and `key`.
- A name whose field the component type does not have gives a prop with no value, and a warning.

A script or a view gets one prop for each name of the map. A field that the map does not name gives no prop. To give a field to a script or a view, add a name for the field to `props`. The check gives no warning for a field with no name.

## How the names are made

`writeScript` and `writeView` write the sidecar with the code. `editScript` and `editView` write the sidecar in the same way, and write nothing when the check finds a problem. Read a sidecar with `readScript` or `readView`. A write always writes a prop map: it keeps the `props` that the sidecar has, and else it writes the prop map that the check makes. A write checks the code first, and it writes nothing when the check finds a problem. This section tells you how the names in a sidecar come to be.

`checkScript` and `checkView` take a sidecar with no `props`. The check then makes the prop map from the labels of the fields of the component type, with the rule of the generator, and gives the map in the result. The check writes no file. A label that gives no usable name is a problem of the sidecar.

The generator makes the name of each prop from the label of the field: it joins the words of the label in camel case. The label `Hit points` gives the name `hitPoints`. The generator changes only the first letter of each word: to lower case for the first word, and to upper case for each other word. It keeps the other letters. A word in capitals keeps its capitals: the label `HP max` gives the name `hPMax`, and the label `TILE SIZE` gives the name `tILESIZE`. To get the name `hpMax`, write the label `Hp max`. A label that gives no usable name is an error: an empty name, a name that starts with a digit, a reserved name, or the same name for two fields.

A name never changes after the generator writes it. A new label of a field changes no name. A removed field leaves its name in the map, and the generator gives a warning.

## The generated types

The generator also writes the types of the props, next to each sidecar:

| File                   | Content                                                                                                                                                         |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `<name>.view.gen.ts`   | `Values` and `Props` of a React view. `Props` has the member `wishem`.                                                                                          |
| `<Name>.script.gen.ts` | `Props`, `Refs`, `Secrets`, and `Handlers` of a script. `Handlers` is `Script<Props, Custom, Refs, Secrets>`. `Secrets` is the union of the names in `secrets`. |

The header of a generated file says that the generator wrote it. The file only names the current label of a field in a comment, so a new label changes only the comment.

A script uses the generated types so:

```ts
import type { Script } from '@thrashplay/wishem-scripts'

interface Props {
  readonly count: number | undefined
}

type Handlers = Script<Props>

export default {
  'time/advance': ({ count }) => (typeof count === 'number' ? { count: count + 1 } : undefined),
} satisfies Handlers
```

In a real script, `Props` and `Handlers` come from `./<Name>.script.gen.js` with `import type`. `checkScript` and `checkView` make the generated file in memory, so the import is correct before the file is on the disk.

## What a change of the model does to a sidecar

A change tool changes the model only. It never changes a sidecar. After `removeComponentType` or `removeField`, the tool gives one warning for each sidecar that names the removed component type or maps a prop to the removed field. Tell the designer about each warning.

## The input map

An input map gives the keys and the gamepad sources of the player. The file is `views/<Name>.input.json`, in the folder of the React views of the product. The name `<Name>` matches `^[A-Za-z][A-Za-z0-9]*$`. The workbench has no input map.

When a key changes a value, the game sends the custom event of the map to each enabled component of the component type. The handler of that event in the script of the type changes the fields. No view reads the keys.

```json
{
  "componentType": "ct_9a1c5e20-4b7d-4f3a-8e61-2d0c7b5a9f14",
  "event": "player-input",
  "actions": {
    "move": {
      "direction": { "left": ["ArrowLeft"], "right": ["ArrowRight"], "up": ["ArrowUp"], "down": ["ArrowDown"] }
    },
    "sword": { "button": ["Space"] }
  }
}
```

The object has these properties. A different property is a problem, also in an action.

- `componentType`: the ID of the component type.
- `event`: the custom name of the event.
- `actions`: one action or more, by name. Each action has one of `button`, `axis`, or `direction`.

### The actions

Each list of keys holds one key name or more.

| Kind        | Form                                        | Values                                                                                                 |
| ----------- | ------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `button`    | a list of keys                              | `<action>`: `true` while a key of the list is held, else `false`                                       |
| `axis`      | the lists `negative` and `positive`         | `<action>`: `-1` when only a `negative` key is held, `1` when only a `positive` key is held, else `0`  |
| `direction` | the lists `left`, `right`, `up`, and `down` | `<action>X`: right minus left. `<action>Y`: down minus up. The `y` axis points down, as on the screen. |

In a diagonal, each of `<action>X` and `<action>Y` is multiplied by `Math.SQRT1_2`.

The keyboard sends each value of the map in each event. A handler reads the full state in `context.event.values` and needs no memory of earlier events.

### The key names

A key name is a `KeyboardEvent.code`. It names a position of the keyboard, not a character, so a map works on each keyboard layout. A name gives the label of the key on a US keyboard: `KeyW` is the key W on a US keyboard.

- Letters: `KeyA` to `KeyZ`.
- Digits of the top row: `Digit0` to `Digit9`.
- Digits of the number pad: `Numpad0` to `Numpad9`.
- Arrows: `ArrowUp`, `ArrowDown`, `ArrowLeft`, `ArrowRight`.
- Space bar, Enter, and Backspace: `Space`, `Enter`, `NumpadEnter` (Enter of the number pad), `Backspace`.
- Left and right Shift, Control, and Alt: `ShiftLeft`, `ShiftRight`, `ControlLeft`, `ControlRight`, `AltLeft`, `AltRight`.
- Punctuation, with the US character: `Minus` (`-`), `Equal` (`=`), `BracketLeft` (`[`), `BracketRight` (`]`), `Backslash` (`\`), `Semicolon` (`;`), `Quote` (`'`), `Backquote` (the grave accent), `Comma` (`,`), `Period` (`.`), `Slash` (`/`).
- Operators of the number pad: `NumpadAdd`, `NumpadSubtract`, `NumpadMultiply`, `NumpadDivide`, `NumpadDecimal`.

`Tab`, `Escape`, the function keys, and `Meta` are not valid, because the browser and the system use them.

### The gamepad sources

An action can have the member `gamepad` next to its keys. The keys stay required, so a game works with no gamepad. The form of `gamepad` follows the kind of the action. Each member is optional, but `gamepad` is not empty.

- `button`: the member `buttons`, a list of one button name or more.
- `axis`: the lists `negative` and `positive` of button names, the member `stick` (`LeftX`, `LeftY`, `RightX`, or `RightY`), and the member `deadZone`.
- `direction`: the lists `left`, `right`, `up`, and `down` of button names, the member `stick` (`Left` or `Right`), and the member `deadZone`.

The D-pad is four buttons: `DpadUp`, `DpadDown`, `DpadLeft`, and `DpadRight`. A button wins over the stick, so the D-pad wins over the stick.

```json
{
  "componentType": "ct_9a1c5e20-4b7d-4f3a-8e61-2d0c7b5a9f14",
  "event": "player-input",
  "actions": {
    "move": {
      "direction": { "left": ["ArrowLeft"], "right": ["ArrowRight"], "up": ["ArrowUp"], "down": ["ArrowDown"] },
      "gamepad": {
        "left": ["DpadLeft"],
        "right": ["DpadRight"],
        "up": ["DpadUp"],
        "down": ["DpadDown"],
        "stick": "Left",
        "deadZone": 0.25
      }
    },
    "sword": { "button": ["Space"], "gamepad": { "buttons": ["FaceDown", "FaceLeft"] } }
  }
}
```

A button name is a position of the standard mapping, not a label. The label of a position differs by controller, so a name gives the Xbox and the PlayStation label.

| Name            | Xbox | PlayStation | Name         | Xbox  | PlayStation |
| --------------- | ---- | ----------- | ------------ | ----- | ----------- |
| `FaceDown`      | A    | Cross       | `Select`     | View  | Share       |
| `FaceRight`     | B    | Circle      | `Start`      | Menu  | Options     |
| `FaceLeft`      | X    | Square      | `StickLeft`  | LS    | L3          |
| `FaceUp`        | Y    | Triangle    | `StickRight` | RS    | R3          |
| `ShoulderLeft`  | LB   | L1          | `DpadUp`     | Up    | Up          |
| `ShoulderRight` | RB   | R1          | `DpadDown`   | Down  | Down        |
| `TriggerLeft`   | LT   | L2          | `DpadLeft`   | Left  | Left        |
| `TriggerRight`  | RT   | R2          | `DpadRight`  | Right | Right       |

A button is pressed when the browser says `pressed`. A trigger is a button. The Home button is not in the list.

The value of a stick has three steps.

1. The dead zone `deadZone` is from 0 to less than 1. The default is `0.25`. A dead zone needs a `stick`. A stick value inside the dead zone gives `0`. A value outside it is scaled so that the edge of the dead zone gives `0` and the full stick gives `1`. A direction uses the length of the stick, so a diagonal keeps its angle.
2. The scaled value goes to the nearest multiple of 1/8. A full diagonal gives `0.75` for each of `<action>X` and `<action>Y`.
3. A step changes only when the scaled value is past the middle of two steps by 1/64. A stick that shakes at the middle sends no change.

The value of an axis or a direction comes from the first source that is not zero, in this order: keys, then gamepad buttons, then the stick. The whole vector of a direction comes from one source. A held up key and a stick at `(1, 0)` give `<action>X` `0` and `<action>Y` `-1`. A `button` action is `true` when one of its keys or buttons is pressed.

A map with a gamepad source gives one more value, `gamepad`. It is `true` while the game reads a gamepad, and `false` when the game has no focus or no gamepad. It counts in the limit of 16 values. A map with no gamepad source gives no value `gamepad`.

A browser gives a gamepad to the page only after the player presses a button of it. The page reads only a gamepad with the standard mapping. When the player sees no sign of the gamepad, tell the player: No `Controller ready`: open the console. A gamepad with no standard mapping is not read.

The check gives a problem, with a path, for each of these:

- a button name that is not known, for example `The button "A" is not a valid button name.`
- a stick that is not valid for the kind of the action
- a dead zone that is not from 0 to less than 1, or a dead zone with no stick
- empty gamepad sources, or an empty list of buttons
- a member that `gamepad` does not have
- a button or a stick in two places (`Left` holds `LeftX` and `LeftY`)
- the action name `gamepad` in a map with a gamepad source. The action name `gamepad` is the name of the gamepad value.

### The limits

- An input map gives at most 16 values. A `direction` gives two. The value `gamepad` counts.
- A value name has letters and digits, starts with a letter, and has at most 32 characters. This includes the `X` and `Y` of a direction.
- A key is in one place of the map only. A value name is in one action only.
- A component type has at most one input map.

### What the player holds

- The keys act while the game has the focus. When the focus leaves, the game sends the released values: `false` for a button, and `0` for an axis and a direction.
- A key does not act while an `input`, a `textarea`, a `select`, or editable content has the focus. A release of a held key counts.
- While Meta is held, or Control with no Alt, a press of a key other than `ControlLeft` and `ControlRight` does not act. Control with Alt (AltGr on some layouts) is not a shortcut. Do not use `ControlLeft` or `ControlRight` for an action that the player holds together with other keys.

### The tools

`readInputMap` reads an input map. `checkInputMap` checks one and writes nothing. `writeInputMap` checks one, and it writes nothing when the check finds a problem. Each takes the `target` `product` and the `name`. The check and the write also take the object `inputMap`.

1. Write the script with the handler of the event first. The check needs a script of the component type with that handler. Write the default export of the script as an object literal. The check reads the handler names from that literal, and it does not see a later change of the object.
2. Read an existing map with `readInputMap`, and keep each hand edit that the wish does not change.
3. Write the map with `writeInputMap`.

When the check says `already has the input map`, write that map with its name. When the component type has two maps, ask the designer to remove the other file.

A change tool gives no warning for an input map. After `removeComponentType`, an input map can name a component type that does not exist. Tell the designer.

### A play-test of the keys

A `playTest` presses no key. Use the step `send` with the same values as the keys give. This step has the values of `ArrowRight` with the map above:

```text
{ "send": { "component": "<component ID>", "name": "player-input", "values": { "moveX": 1, "moveY": 0, "sword": false } } }
```

To release the key, send the step again with `0`, `0`, and `false`.

A map with a gamepad source also has the value `gamepad`. This step has the half of the stick to the right and a gamepad:

```text
{ "send": { "component": "<component ID>", "name": "player-input", "values": { "moveX": 0.5, "moveY": 0, "sword": false, "gamepad": true } } }
```

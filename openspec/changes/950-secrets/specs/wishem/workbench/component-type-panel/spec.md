# Spec Delta

## MODIFIED Requirements

### Requirement: The panel shows the parts of the component type

The panel SHALL show the label as a heading with the badge `Component type`, and the rows `Fields` (each field as `<label> · <type>`, read-only, or `No fields`), `Script` (the file path and the status badge, or the status badge only), `Secrets` (the declared secrets with badges, or `None`), `Views` (each view sidecar of the code part of the target for the type, that is the React views that the workbench holds, as `<name> · <kind>`, or `No views`), and `Used by` (`No entity`, `1 entity`, or `<n> entities` of the model of the target).

#### Scenario: Color of the sample product

- **WHEN** the panel of `Color` of the sample product shows
- **THEN** it shows the heading `Color`, `color · string`, `scripts/Color.ts` with the badge `From wish`, `None` in the row `Secrets`, `ClearColor · react`, and `1 entity`, and the tab `Wish` shows the stored wish of the sample

#### Scenario: Sprite with no script

- **WHEN** the panel of `Sprite` of the sample product shows
- **THEN** the row `Script` shows the badge `No script`, and the row `Views` shows `Sprite · react`

### Requirement: The panel with a keyboard

The focus order SHALL be: `Back to the product panel`, the field `Key of <name>` and the button `Save key of <name>` of each missing secret in the order of the row `Secrets`, the selected tab, then the content of the tab (the text of the prompt box and its button, or the code region). Left and Right SHALL move between the tabs and select them, and Home and End SHALL go to the first and the last tab. When the panel opens, the focus SHALL move to its heading.

#### Scenario: The arrow keys

- **WHEN** the tab `Wish` has the focus, and the designer presses Right
- **THEN** the tab `Code` has the focus and is selected, and Tab then moves the focus to the code region

#### Scenario: A missing key in the focus order

- **WHEN** the panel of `Generator` shows with the missing secret `fake-image`, and the focus is on `Back to the product panel`
- **THEN** Tab moves the focus to `Key of fake-image`, then to `Save key of fake-image`, then to the selected tab

### Requirement: Each text of the panel shows as plain text

The label, the field labels, the file path, the code, the stored wish, the view names, the secret names, the problem text of a `secrets` entry, and the text of a fault SHALL show as plain text: no markup, link, or image comes from them.

#### Scenario: A stored wish with HTML

- **WHEN** the stored wish is `<img src=x onerror="window.injected=1"><script>window.injected=2</script> **bold** <a href="https://example.com">link</a>`
- **THEN** the box shows each character of that text, the panel has no `img`, `script`, `a`, `strong`, or `em` element from it, and `window.injected` is not set

#### Scenario: A secrets problem with HTML

- **WHEN** the sidecar of `Generator` holds `"secrets": ["<img src=x onerror=\"window.injected=3\">"]`
- **THEN** the row `Secrets` shows the problem text with each character of that name, the panel has no `img` or `script` element from it, and `window.injected` is not set

## ADDED Requirements

### Requirement: The panel shows the declared secrets of the script

The panel SHALL show the row `Secrets` after the row `Script`. The row SHALL show each secret that the sidecar of the script declares, in the order of the sidecar, with the success badge `Stored` when the secret store holds it, else the warning badge `Needs a key`. With no declared secret, the row SHALL show `None`. A `secrets` entry that is not correct SHALL show its problem text as plain text.

#### Scenario: A missing key

- **WHEN** the script `Generator` declares `fake-image`, and the secret store does not hold it
- **THEN** the row `Secrets` shows `fake-image` with the badge `Needs a key`

#### Scenario: No declared secret

- **WHEN** the panel of `Color` of the sample product shows
- **THEN** the row `Secrets` shows `None`

### Requirement: The panel shows Needs a key in its header

When one or more declared secrets are missing, the header of the panel SHALL show the warning badge `Needs a key` next to the badge `Component type`. When the store holds each declared secret, the header SHALL show no such badge. The badge SHALL follow the names of the store with no reload of the page.

#### Scenario: Before and after the key

- **WHEN** the panel of `Generator` shows `Needs a key`, and a person adds the key `fake-image` in the panel
- **THEN** the header shows no badge `Needs a key`, and the row shows `Stored`

### Requirement: The panel waits for the secret store

While the page reads the secret store for the first time, the row `Secrets` SHALL show each declared name with a `Spinner` and `Reading the secret store`, and the header SHALL show no `Needs a key`. When the store gives an error, the row SHALL show each declared name and the error text as plain text in a danger callout, and the header SHALL show no `Needs a key`. In both states the panel SHALL show no form and no badge `Stored` or `Needs a key`.

#### Scenario: The first read

- **WHEN** the page has not yet got the answer of `GET /@wishem/secrets`, and the panel of `Generator` shows
- **THEN** the row `Secrets` shows `fake-image` with `Reading the secret store`, and the panel has no field `Key of fake-image`

#### Scenario: A store that is not correct

- **WHEN** the secret store gives the error `The secret store /tmp/w950/secrets.json is not correct: the text is not valid JSON.`
- **THEN** the row shows that text in a danger callout, with no form and no badge

### Requirement: The panel asks for a missing key

For each missing secret, the row SHALL show a form with the password field `Key of <name>` and the button `Save key` (its accessible name is `Save key of <name>`). `Save key` SHALL send `PUT /@wishem/secrets/<name>`. After a success, the field SHALL clear, the line `The key of <name> is saved.` SHALL show, and the focus SHALL move to the name of the secret in the row. A refusal SHALL show its text under the field, and the field SHALL keep its text.

#### Scenario: Save a key

- **WHEN** a person types `fake-key-5f2c` in `Key of fake-image`, and presses `Save key`
- **THEN** the store holds the key, the row shows `Stored`, and no element of the page holds `fake-key-5f2c`

#### Scenario: A short key

- **WHEN** a person types `abc`, and presses `Save key`
- **THEN** the field shows `A secret value has 8 to 4096 characters and no line break or control character.`, and the store does not change

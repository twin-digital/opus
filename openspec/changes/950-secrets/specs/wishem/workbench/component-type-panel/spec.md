# Spec Delta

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

### Requirement: The panel asks for a missing key

For each missing secret, the row SHALL show a form with the password field `Key of <name>` and the button `Save key`. `Save key` SHALL send `PUT /@wishem/secrets/<name>`. After a success, the field SHALL clear, the line `The key of <name> is saved.` SHALL show, and the focus SHALL move to the name of the secret in the row. A refusal SHALL show its text under the field, and the field SHALL keep its text.

#### Scenario: Save a key

- **WHEN** a person types `fake-key-5f2c` in `Key of fake-image`, and presses `Save key`
- **THEN** the store holds the key, the row shows `Stored`, and no element of the page holds `fake-key-5f2c`

#### Scenario: A short key

- **WHEN** a person types `abc`, and presses `Save key`
- **THEN** the field shows `A secret value has 8 to 4096 characters and no line break or control character.`, and the store does not change

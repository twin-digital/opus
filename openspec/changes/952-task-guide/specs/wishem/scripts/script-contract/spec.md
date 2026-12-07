## MODIFIED Requirements

### Requirement: A write of a sidecar keeps its secrets

The generator SHALL keep the key `secrets` of a sidecar that it writes again, with its names in their order. The tool `writeScript` of the agent SHALL keep it in the same way when its argument gives no `secrets`, and SHALL write the `secrets` of its argument when the argument gives them.

#### Scenario: The agent writes a script

- **WHEN** `Generator.script.json` holds `"secrets": ["fake-image"]`, and the agent writes new code for `Generator` with `writeScript` and no `secrets` in its argument
- **THEN** the written sidecar still holds `"secrets": ["fake-image"]`

#### Scenario: The agent declares the secrets

- **WHEN** `Generator.script.json` holds `"secrets": ["fake-image"]`, and the agent writes `Generator` with `sidecar.secrets` set to `["retro-diffusion"]`
- **THEN** the written sidecar holds `"secrets": ["retro-diffusion"]`

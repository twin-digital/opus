## MODIFIED Requirements

### Requirement: The focus when the button of the assets section goes away

When the button of the long list of the assets section goes away while it has the focus, the focus SHALL go to the first enabled button of the section. When the section has no enabled button, the focus SHALL go to the asset list.

#### Scenario: A rewind while the button has the focus

- **WHEN** the button `Show the last 8 assets` has the focus, the button `Import images` is enabled, and a client of the link sends `hub/rewind` to a state with 3 assets
- **THEN** the section shows the 3 items and no button of a long list, and the focus is on the button `Import images`

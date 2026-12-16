# Spec Delta

## MODIFIED Requirements

### Requirement: The dock has a maximum height

With no set height, the region `Wishes` SHALL have a maximum height from one design token. With a set height, the region SHALL take that height. The conversation SHALL scroll inside the region. An open undo check SHALL replace the conversation, and its items SHALL scroll, with the title, `Cancel`, and `Undo all` in view. At 1280 by 720 pixels with no set height, the region SHALL take at most 50 percent of the height, and the product panel and the stage SHALL stay in view.

#### Scenario: A long conversation at 1280 by 720

- **WHEN** the dock has no set height, the conversation holds more turns than fit, and the undo check names 30 items
- **THEN** the region `Wishes` is at most 360 pixels high, the check shows its title, `Cancel`, and `Undo all` in full, the list of the check scrolls, the conversation is hidden, and the product panel and the stage are in the viewport

#### Scenario: A set height

- **WHEN** the person sets the height of the dock to 200 pixels with the handle `Dock height`, and the conversation holds more turns than fit
- **THEN** the dock is 200 pixels high, and the conversation scrolls inside it

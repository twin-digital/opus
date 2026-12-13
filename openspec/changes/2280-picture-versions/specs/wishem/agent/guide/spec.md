## ADDED Requirements

### Requirement: The topic assets gives the earlier versions of a picture

The topic `assets` SHALL say that the workbench keeps the earlier hashes of each `bytes` value of an asset, at most 50 for each value, and that the history is local to the computer. It SHALL give `listPictureVersions` and `restorePictureVersion`, and it SHALL tell the agent to use them for a wish that asks for an earlier picture, and not to make the picture again.

#### Scenario: A wish for the old picture

- **WHEN** an agent reads the topic `assets`
- **THEN** the topic names `listPictureVersions` and `restorePictureVersion`, says that the history is local, and tells the agent to restore an earlier version and not to make it again

### Requirement: The system prompt names the tools of the picture versions

The system prompt SHALL name `listPictureVersions` and `restorePictureVersion` with the asset tools, and SHALL point to the topic `assets` for them.

#### Scenario: The tool list of the system prompt

- **WHEN** a test compares the tool names in `prompt/system.md` with the tools of the tool server
- **THEN** the system prompt names `listPictureVersions` and `restorePictureVersion`

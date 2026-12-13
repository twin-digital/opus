## ADDED Requirements

### Requirement: The diagrams show the Windows export

The system context diagram SHALL show the external system "Electron releases" with a relationship from Wishem "Downloads the Electron release [HTTPS]". The container diagram SHALL show the container "Electron release cache [folder]" with relationships from the workbench process and the Wishem command process "Reads and writes the Electron release [file system]", and a relationship from each of the two processes to "Electron releases".

#### Scenario: The system context diagram

- **WHEN** a person reads the system context diagram and its table
- **THEN** it shows "Electron releases" and its relationship, and a row that says that the workbench and the command download only the pinned release and check its SHA-256, and `node nodejs/wishem/docs/architecture/render.mjs --check` passes

#### Scenario: The container diagram

- **WHEN** a person reads the container diagram and its table
- **THEN** it shows "Electron release cache" and its relationships, and a row that names the cache folder of the user, and `render.mjs --check` passes

### Requirement: The diagrams show the game window process

The container diagram SHALL show the container "Game window process [Electron]" with a relationship from the end user "Starts the game and looks at it [Windows]", a relationship to the product process "Starts and stops [child process, IPC]", and a relationship to the construct process "Shows the product page [HTTP, WebSocket]". The row SHALL say that the process starts the product process with the Node.js of Electron, not with a utility process.

#### Scenario: The game window in the container diagram

- **WHEN** a person reads the container diagram and its table
- **THEN** it shows "Game window process" with its three relationships, the row of the end user names the game `.exe`, and `render.mjs --check` passes

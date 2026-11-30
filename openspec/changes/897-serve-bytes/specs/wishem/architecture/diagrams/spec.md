# Spec Delta

## ADDED Requirements

### Requirement: The diagrams show the bytes over HTTP

The container diagram SHALL show the HTTP requests for bytes on the relationship from each page to its server, from each page server to the sample construct process, and from the product page to the construct process, and SHALL show the bytes in the relationship over IPC from the workbench process and from the Wishem command process to the product construct process.

#### Scenario: A page that gets bytes

- **WHEN** the workbench process answers `/bytes/<hash>` and `/constructs/<id>/bytes/<hash>` for the page
- **THEN** the container diagram shows the relationship "Gets page code and bytes [HTTP]" from the page to the workbench process

#### Scenario: A page server that passes bytes

- **WHEN** the page server of the React page or of the PixiJS page passes `/bytes/` to the sample construct process
- **THEN** the container diagram shows the relationship "Passes the link and bytes [WebSocket, HTTP]" for that server

#### Scenario: Bytes over IPC

- **WHEN** a product construct process asks its parent for the bytes of a hash
- **THEN** the relationship of the parent to the product construct process names the bytes

### Requirement: The component diagram shows who answers for the bytes

The component diagram of the workbench process SHALL show the component that answers for the bytes. Each alt text and each row of the architecture document SHALL agree with the diagrams.

#### Scenario: The workbench process

- **WHEN** a person reads the component diagram of the workbench process
- **THEN** the relationship from the page to the Vite development server names the bytes, and the row of that component tells the two paths

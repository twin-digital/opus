## MODIFIED Requirements

### Requirement: The page shows a fault and a refused start

While the part `update` holds a fault, the page SHALL show no cover and the status text `The game stopped because a script failed. See the terminal of run.mjs.`. When the page URL has the query parameter `log`, the fault text SHALL be `The game stopped because a script failed. See the log: <value of log>`. When the hub refuses the start, the page SHALL show `The game did not start: <message>` with the first problem (or the reason), and SHALL enable the button again.

#### Scenario: A fault

- **WHEN** a handler of a script throws while the game runs
- **THEN** the page shows the status text of a fault and no cover

#### Scenario: A fault in the game window

- **WHEN** a handler of a script throws while the page runs at `/?log=C%3A%5CUsers%5Cana%5Cgame.log`
- **THEN** the page shows `The game stopped because a script failed. See the log: C:\Users\ana\game.log` and no cover

#### Scenario: A refused start

- **WHEN** the hub answers the start with a rejection with the problem `boom`
- **THEN** the page shows `The game did not start: boom`, and the button is enabled

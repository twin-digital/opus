# Spec Delta

## ADDED Requirements

### Requirement: A check of the product scripts can be stopped

`checkProductScripts` SHALL take an optional abort signal. When the signal aborts, the check SHALL end its child process at once and give `{ ok: false, reason: 'load', message: 'The check was stopped.' }`. A signal that aborted before the call SHALL give the same result and start no child process.

#### Scenario: A stop during the load

- **WHEN** `checkProductScripts` checks a folder with a script that does not end when it loads, and the signal aborts after 200 milliseconds
- **THEN** the result is `{ ok: false, reason: 'load', message: 'The check was stopped.' }` in less than 2 seconds, and the child process ended

#### Scenario: A signal that aborted before the call

- **WHEN** `checkProductScripts` gets a signal that already aborted
- **THEN** the result is `{ ok: false, reason: 'load', message: 'The check was stopped.' }`, and no child process starts

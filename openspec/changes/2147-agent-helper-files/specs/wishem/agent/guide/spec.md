# Spec Delta

## ADDED Requirements

### Requirement: The guide says when to use a helper file

The topics `script-api` and `view-api` SHALL each have a section `Helper files`. The section SHALL say: put code that two or more scripts (or views) use in one helper file and import it with a relative path; a helper file has no sidecar, no component type, and no stored wish; use `readHelper`, `writeHelper`, and `removeHelper`; `writeHelper` checks each importer; keep each hand edit. It SHALL have one code example that passes the type check.

#### Scenario: The topic script-api

- **WHEN** a client reads the topic `script-api`
- **THEN** the text has the section `Helper files`, names `readHelper`, `writeHelper`, and `removeHelper`, and has an example of a helper file and of a script that imports it with `./rules.ts`

#### Scenario: The topic view-api

- **WHEN** a client reads the topic `view-api`
- **THEN** the text has the section `Helper files` and an example of a view that imports a helper file of the views folder

### Requirement: A scripted wish moves a shared function into a helper file

A test with the scripted adapter SHALL run a wish whose calls read two scripts that each hold the same function, write one helper file with that function, and write both scripts to import it. The wish SHALL end with each write accepted. One undo of the wish SHALL restore the three files.

#### Scenario: Two scripts with one overlap test

- **WHEN** `Move.ts` and `Hit.ts` each hold a function `overlaps`, and the scripted wish calls `readScript` for both, `writeHelper` for `rules.ts` with `overlaps`, and `writeScript` for both with an import of `overlaps` from `./rules.ts`
- **THEN** each result holds `ok: true`, neither script holds the body of `overlaps`, the change list of the wish names the three files, and after one undo `rules.ts` does not exist and `Move.ts` and `Hit.ts` have their first bytes

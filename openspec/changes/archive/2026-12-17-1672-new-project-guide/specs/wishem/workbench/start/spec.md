# Spec Delta

## ADDED Requirements

### Requirement: The page server gives the guide of the project

The page server SHALL answer `GET` and `HEAD` of `/@wishem/guide` with the file `PROJECT-GUIDE.md` of the project root of `--project`, as `text/plain; charset=utf-8` with `Cache-Control: no-store`, and read it at each request. With no `--project`, or no such file, it SHALL answer 404 with the text `This project has no PROJECT-GUIDE.md. A project that wishem new makes has one.` A different method SHALL get 405. No answer SHALL hold an absolute path.

#### Scenario: The guide of a project

- **WHEN** the workbench runs with `--project my-game`, and `my-game/PROJECT-GUIDE.md` exists, and the page requests `/@wishem/guide`
- **THEN** the answer is 200 with the bytes of `my-game/PROJECT-GUIDE.md` and the type `text/plain; charset=utf-8`

#### Scenario: A changed guide

- **WHEN** a person changes `PROJECT-GUIDE.md` while the workbench runs, and requests `/@wishem/guide` again
- **THEN** the answer holds the new text, with no restart

#### Scenario: A project with no guide

- **WHEN** the workbench runs with no `--project`, or the project root has no `PROJECT-GUIDE.md`
- **THEN** the answer is 404 with the text `This project has no PROJECT-GUIDE.md. A project that wishem new makes has one.`

#### Scenario: A different method

- **WHEN** a client sends `POST /@wishem/guide`
- **THEN** the answer is 405, and no file changes

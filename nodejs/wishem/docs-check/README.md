# @thrashplay/wishem-docs-check

Tests that the architecture document of Wishem agrees with the packages.

The tests run `nodejs/wishem/docs/architecture/render.mjs --check`. The check fails when the architecture document disagrees with the packages. Examples: a generated SVG file is out of date, a package has no layer, a package depends on a higher layer or in a cycle, or the table of the packages has no row for a package. `docs/architecture/README.md` names each case.

A test fails when the `test` script of a package selects a file in the folder `tests/` of that package. It lists the files with `vitest list --filesOnly`, which loads no test file.

The test `src/project-guide.test.ts` checks the guide of a project, `PROJECT-GUIDE.md` of `@thrashplay/wishem-agent`:

- Each shared part of the guide is in exactly one guide topic with the same text. Each shared part of a topic is in the guide. The guide has the shared parts `ids`, `field-types`, `model-files`, `script-files`, `view-files`, `view-sidecar`, `prop-map`, and `input-map`. A failure names the part, the two files, and the first line that is different.
- No line of the guide names a path of a computer: a path that starts with `/home/`, `/Users/`, `/root/`, `/workspace`, `/tmp/`, or `/var/`, or a drive letter with `:\` or `:/`.

The package has each other package of `nodejs/wishem/` as a development dependency. A change to any of them makes CI run these tests.

## Exports

- `renderScript`: the absolute path of `render.mjs`.
- `architectureFolder`: the absolute path of the folder of the architecture document.
- `sharedParts(text, file)`: the shared parts of a Markdown text, as a map from a name to `{ line, text }`. It throws for a marker with no partner, for a part inside a part, for a name two times, and for a name that does not match `^[a-z0-9]+(-[a-z0-9]+)*$`. The message starts with `<file>:<line>:`.
- `SharedPart`: the type of a value of that map.

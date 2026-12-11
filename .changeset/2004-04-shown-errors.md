---
'@thrashplay/wishem-ui': patch
'@thrashplay/wishem-workbench-app': minor
---

Report each error that the page shows to the session log. `Callout` with the variant `danger`, `TaskStatus` with the status `failed`, and the error text of `Field` have the attribute `data-shown-error`. The workbench serves `POST /@wishem/session/errors` when it writes a session log, and the page observer posts the text of each shown error.

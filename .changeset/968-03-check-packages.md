---
'@thrashplay/wishem-agent': minor
---

`checkScript` checks the imports of a script in a project against the packages of its side. The check resolves a package of `dependencies` or `devDependencies` from `<side>/node_modules`, and accepts only types of a package of `devDependencies`. A package of the other side and a name of a Node.js module are problems. A change of `node_modules/.pnpm/lock.yaml` makes the check resolve the packages again. `guide/script-api.md` gives the rule.

# Design record

Text that no implementer needs: the alternatives, the reconciliation, the decisions that a user sees, and what was not checked.

## Reconciliation with #967, #969, and #968

- "An install is not an input" (#967 **Proposed**, #969 scope). Kept: no input runs pnpm, and a replay installs nothing. The request for an install is a control input (`packages/install`), as pause sets `running` (R20): the page reaches the storage only through the hub. The results of an install (`packages/lock`, `packages/report`) are inputs of the storage, as a hand edit is an input of the code storage, so that a replay and a rewind give the same part (R3). Neither is a later change of an undo.
- "The `package.json` of each side and the lockfile are a part of the state" (#967, #969). The part `packages` holds the three texts. `node_modules` is not state: the install makes it agree with the files.
- "The panel and the agent use one path: the same input" (#967 **Agreed**). `packages/add` and `packages/remove` accept each source. #971 sends them with the wish as source.
- "A package that the designer adds in the Packages panel needs no further approval" (#967 **Agreed**). The panel sends the input at once.
- "The workbench shell has a Packages panel, as it has the settings panel" (#967 **Agreed**). The page has no settings panel. The Packages panel is the first panel of the shell that is not a tool of the product. It is in the main area (see "The place of the panel").
- #968 "Open work": "an install while the workbench runs must restart the script processes". Not done in this form. A new package is readable with no restart (#968 D6). A restart of the workbench script process with its part kept is a new mechanism (`startScriptHost` and the proxy have no restart; "A `down` host never starts the process again"), and a restart of a product construct loses its live state, against the code-state rule that a rewind keeps the live state. The safety reason of that note (a link in a read path) is met by the link stop (D6). The cost: a changed version stays loaded until Stop and Run or a restart; the panel says so.
- #968 "#969 and #971 refuse a range that starts with `link:`, `file:`, or `workspace:`". D2 is stricter: an allow-list of characters and a grammar.
- #968 record: the `minimumReleaseAge` facts are verified (on by default, 1440 minutes). The blueprint item can move to a fact. The local registry gives each version an old `time`.

## Decisions that a user sees

Each was decided here. None meets all three conditions of "When to ask the owner": each can change later with no migration of a project.

1. **The place of the panel.** Options: (a) a panel in the main area after the product panel; (b) a button in the shell that opens a side sheet; (c) a tab of the product panel. Chosen: (a). It needs no new shell control and no new token, it shows with the product it changes, and it is in the scrolling column, so it does not meet the wish dock of #877 at the bottom. (b) needs a shell toolbar that does not exist (the app bar is a workbench view). (c) mixes the workbench side into the product panel.
2. **The first range is `latest`.** The designer does not need to know a version. pnpm resolves it, and the lockfile pins it. Other tags are refused, so a typo is not a tag lookup. Alternative: no first value (the designer must type a range).
3. **An add moves a package out of `devDependencies`.** The panel adds runtime packages (#967: `dependencies` are the runtime packages). A remove takes the name out of both fields.
4. **The same add is refused** with a text, so the designer sees why nothing changed.
5. **No restart after an install** (see the reconciliation), with the info callout for a changed version.
6. **A hand edit with a range that is not of the registry** is not installed while the workbench runs; the start install still installs it, with the link check of #968. Alternative: install it and stop the workbench at a link. Refused: a `file:` or git range runs no check of the source while the workbench runs.
7. **A link out of the project after an install stops the workbench.** Alternatives: stop only the processes of that side (needs a block of the construct manager and of the script host), or ignore it until the next start (a read path then reaches outside the project). The stop is simple and safe; the case needs an exotic sub-dependency of a registry package.
8. **Reinstall all** is `pnpm install --force`. Alternative: remove the `node_modules` folders first; refused because a running process reads them.

## Alternatives

- **Inputs that carry the resolved lockfile.** The payload of `packages/add` is `{ name, range, side }` (#967); the lockfile exists only after pnpm resolves it, so it comes in a later input.
- **The install state outside the hub** (an HTTP route of the workbench server). Refused: R20 (a subsystem communicates only with the hub), and the page reads state only through the link.
- **The storage in `workbench-app`.** Refused: the code storage, the replaced folder, and the link refusals are in `host-nodejs`; the install function comes from the caller, so `host-nodejs` gets no dependency on pnpm or on `scripts`.
- **The pnpm runner in `host-nodejs`.** Refused: the pinned `pnpm` is a dependency of `@thrashplay/wishem` only; the launcher gives the function.
- **A parser of TypeScript in the page for the importing scripts.** Refused: too large for the page bundle; a miss changes only the list of the check.
- **Verdaccio as the local registry.** Refused: a server package with many dependencies; the tests need four packages and two routes.
- **`blockExoticSubdeps`.** Not added (as in #968): a probe of #968 showed that it did not stop a `link:` below a `file:` parent, and the link stop covers the case.

## Not checked

- No probe ran for this plan. Not checked with pnpm 11.25.0: that `--force` keeps the versions of the lockfile; that pnpm reads the full document of the local registry with `time` and accepts the old dates; that the 404 line names the package; the exact lines of the example.
- The pnpm lines in "Examples" are a sketch.
- The fit of the new labels in the container diagram and the component diagram (Task 3 renders them).
- Whether `checkScript` reads the `package.json` of the side at each check (the storage writes it before the install, so a check after an add sees it; #971 depends on this).

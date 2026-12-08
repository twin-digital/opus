# Packages

A package is an npm package that a script imports. Each side of the project has its own packages. `addPackage` adds a package after the designer allows it, and `removePackage` removes one. This topic gives the two sides, the approval and each answer, the install script, the types, and a removal.

## The two sides

The product and the workbench each have their own `package.json` and their own packages. The argument `side` is `product` or `workbench`. A script imports only the packages of its side. A package of the product is not visible to a script of the workbench, and a package of the workbench is not visible to a script of the product.

Give `name`, `range`, and `side` to `addPackage`. Ask for a package only when the wish needs it. A wish needs a package for work that a known npm package does, for example smooth noise, the PNG format, or path search. Do not write that work yourself.

## The approval

`addPackage` shows a request to the designer. The request gives the version, the size, the number of dependencies, and whether the package has an install script. The tool waits for the answer.

- **Allow**: the workbench adds the package and installs it. The result gives the installed version. A result with no `unchanged` means that the designer selected **Allow**. Do not say that such a package needed no approval.
- **Deny**: the result is an error. The package is not added. Do not ask for that package again in this wish. Say in your reply what needs it.
- No answer in 10 minutes: the result is an error, and the package is not added. Say in your reply what needs it.

The version of the request is the highest version of the range that is at least 24 hours old. A range with no such version gives an error. Ask for an older range.

One call of `addPackage` ends in about 4 minutes. When the designer has not answered, or the install still runs, the result is `pending` and not an error. Call `addPackage` again with the same input to keep waiting. The second call joins the open request: it shows no second request and starts no second install. While a request waits, a call for a different package is refused. Wait for the answer first.

A call of `addPackage` with the same range as a package that the side has needs no approval. The result has the field `unchanged` with the value `true`. Use it to read the entry points and the types of a package that the designer added by hand.

## The install script

The request shows only the install script of the package itself. It does not show the install scripts of the dependencies of the package. The workbench runs no install script. A package that needs its install script can fail, and the result then gives a warning. Tell the designer when a package fails for this reason.

## The types

The result of `addPackage` gives what a script needs to import the package:

- `version`: the installed version.
- `entryPoints`: one entry for each import specifier of the package. Each entry has the `specifier` and the path of its types file, or `null`.
- `types`: `package` when the package has its own types, `types-package` when a package `@types/<name>` gives them, and `none` when no types are found.
- `typesText`: the text of the types file of the first entry point. A long file is cut, and the last line names the number of characters that are not in the text.

Read `typesText` before you write the import. Import only the names that it declares. With `types: "none"`, add `@types/<name>` with `addPackage`. No tool writes a `.d.ts` file. When no types package exists, ask the designer to write `declare module '<name>'` in a `.d.ts` file of the scripts folder.

Check the script with `checkScript`. The check reads the types of the package.

This script imports a function of a package:

```ts
// fixture package
import type { Script } from '@thrashplay/wishem-scripts'
import { step } from 'noise'

interface Props {
  readonly count: number | undefined
}

const script: Script<Props> = {
  'time/advance': ({ count }) => (typeof count === 'number' ? { count: count + step() } : undefined),
}

export default script
```

A script can also use a package in a helper function:

```ts
// fixture package
import type { Script } from '@thrashplay/wishem-scripts'
import { step } from 'noise'

interface Props {
  readonly count: number | undefined
}

const next = (count: number): number => count + step()

const script: Script<Props> = {
  'time/advance': ({ count }) => (typeof count === 'number' ? { count: next(count) } : undefined),
}

export default script
```

The first line of such a block, `// fixture package`, marks a block that the tests check against a fixture package. Keep it out of the code that you write.

## Remove a package

`removePackage` takes `name` and `side`. It needs no approval. It waits for the install, and it gives an error when the side has no such package.

The result has `warnings`: one line for each script of the side that imports the package. The script fails to load after Stop and Run, or after a restart of the workbench. Change each script that the warnings name in the same wish: remove the import, or use a different package. Then check the script again.

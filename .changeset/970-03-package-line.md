---
'@thrashplay/wishem-product-build': minor
---

Check the load of `construct.mjs` in `wishem build`. `construct.mjs` gets the option `--check`. The builder starts it under the permission model, with a limit of 20 seconds and a reaper, and stops the build when a script or a package does not load. A package that cannot run in the product construct gives the line `wishem: the package <name> <version> cannot run in the product construct: <reason>`. `construct.mjs` has a hidden source map with no source text, which the builder removes after the check.

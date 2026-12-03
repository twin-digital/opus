## ADDED Requirements

### Requirement: The check of the product scripts gives the folder of a failed package

When the check process of `checkProductScripts` refuses the scripts with a `ScriptError` that has `packageFolder`, the result SHALL be `{ ok: false, reason: 'scripts', message, packageFolder }`. Each other result SHALL have no `packageFolder`.

#### Scenario: A package that throws at the load

- **WHEN** `checkProductScripts` checks a folder in which `Count.ts` imports a package that throws when it loads
- **THEN** the result has `reason` `scripts` and the folder of the package as `packageFolder`

#### Scenario: A script that throws at the load

- **WHEN** `checkProductScripts` checks a folder in which `Count.ts` throws when it loads
- **THEN** the result has `reason` `scripts` and no `packageFolder`

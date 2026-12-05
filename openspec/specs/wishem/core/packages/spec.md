# wishem/core/packages Specification

## Purpose

Defines the part `packages`: the package files of the workbench and the product, the inputs that change them, and the rules of a package name, a range, and a side.

## Requirements

### Requirement: The part packages holds the package files and the install state

`createPackages({ files, install?, installed? })` of `@thrashplay/wishem-core` SHALL make the model subsystem with the ID `packages`. Its part SHALL hold `files` (the text of `workbench/package.json`, `product/package.json`, and `pnpm-lock.yaml`, or `null` for a file that does not exist), `install` (the install state), and `installed` (the version of each package in `node_modules` of each side). The part SHALL be frozen. The subsystem SHALL use no Node.js API.

#### Scenario: The first part

- **WHEN** a hub starts with `createPackages` for the texts of a new project and `install` `{ status: 'installed' }`
- **THEN** the part `packages` holds the three texts, the status `installed`, and empty lists of installed versions

#### Scenario: A replay

- **WHEN** a record with `packages/add`, `packages/lock`, and `packages/report` goes to a new hub with the same first part
- **THEN** the replay gives a part `packages` that is equal to the part of the first hub

### Requirement: packages/add adds a package to the dependencies of a side

`packages/add` with `{ name, range, side }` SHALL set `dependencies[name]` to `range` in the text of `<side>/package.json`, SHALL remove `name` from `devDependencies`, SHALL sort the keys of `dependencies`, and SHALL write the text with an indent of 2 spaces and a final line break. It SHALL set the install state to `pending`. Each source can send it. It SHALL refuse a file that does not exist or that is not a JSON object, and a name that the side has with the same range in `dependencies`.

#### Scenario: An add to the product

- **WHEN** a client sends `packages/add` with `{ name: 'simplex-noise', range: '^4.0.0', side: 'product' }`
- **THEN** `product/package.json` of the part has `"simplex-noise": "^4.0.0"` in `dependencies`, `workbench/package.json` does not change, and the status is `pending`

#### Scenario: A package of devDependencies

- **WHEN** `product/package.json` has `noise` in `devDependencies` and a client adds `noise` with `^1.0.0` to the product
- **THEN** `noise` is in `dependencies` with `^1.0.0` and not in `devDependencies`

#### Scenario: The same package again

- **WHEN** the product has `noise` `^1.0.0` in `dependencies` and a client adds `noise` with `^1.0.0` to the product
- **THEN** the input is refused with `The product already has noise ^1.0.0.`, and the part does not change

#### Scenario: A file that is not valid JSON

- **WHEN** `product/package.json` of the part is `{ "dependencies": ` and a client adds a package to the product
- **THEN** the input is refused with `product/package.json is not a JSON object. Correct the file.`

### Requirement: packages/remove removes a package from a side

`packages/remove` with `{ name, side }` SHALL remove `name` from `dependencies` and from `devDependencies` of `<side>/package.json` and SHALL set the install state to `pending`. It SHALL refuse a name that the side does not have.

#### Scenario: A remove

- **WHEN** the product has `noise` in `dependencies` and a client sends `packages/remove` with `{ name: 'noise', side: 'product' }`
- **THEN** `product/package.json` of the part has no `noise`, and the status is `pending`

#### Scenario: A name that the side does not have

- **WHEN** a client removes `png` from the product, and only the workbench has `png`
- **THEN** the input is refused with `The product has no package png.`

### Requirement: The name of a package is an npm package name

`packages/add` and `packages/remove` SHALL refuse a name that does not match `^(@[a-z0-9][a-z0-9._~-]*/)?[a-z0-9][a-z0-9._~-]*$`, that is longer than 214 characters, or that is `node_modules`, `favicon.ico`, `workbench`, or `product`. The problem SHALL be `The name "<name>" is not the name of an npm package.` with the path `["payload", "name"]`.

#### Scenario: Hostile names

- **WHEN** a client sends `packages/add` with each of the names `--registry=http://x`, `-g`, `../x`, `a/../../b`, `/abs`, `C:\x`, `~/x`, `.`, `..`, `X`, `a b`, `a;b`, a name with a line break, an empty name, `@scope/`, `product`, and a name of 215 characters
- **THEN** each input is refused with the problem of the name, and the part does not change

#### Scenario: Correct names

- **WHEN** a client adds `simplex-noise`, `@scope/name`, and `lodash.merge`
- **THEN** each input is applied

### Requirement: The range of a package is a version range of the registry

`packages/add` SHALL accept a range that is `latest`, or a semver range of at most 64 characters of `[0-9A-Za-z.+\-^~<>=|* ]` that the grammar of D2 of the design accepts. It SHALL refuse each other range with `The range "<range>" is not a version range of the registry. Use a version, a range such as ^4.0.0, or latest.` and the path `["payload", "range"]`.

#### Scenario: Ranges that are refused

- **WHEN** a client adds `noise` with each of the ranges `file:../noise`, `link:/tmp/x`, `workspace:*`, `npm:other@1`, `git+https://example.com/x.git`, `github:user/repo`, `user/repo`, `https://example.com/x.tgz`, `../noise`, `.`, `~/x`, `--force`, `beta`, `1.0.0 && rm`, an empty range, and a range of 65 characters
- **THEN** each input is refused with the problem of the range

#### Scenario: Ranges that are accepted

- **WHEN** a client adds `noise` with `1.0.0`, `^4.0.0`, `~1.2`, `>=1.0.0 <2.0.0`, `1.x`, `*`, `1.0.0 - 2.0.0`, `^1.0.0 || ^2.0.0`, and `latest`, each time after a remove
- **THEN** each input is applied, and the text holds the range as it was sent

### Requirement: The side is workbench or product

`packages/add` and `packages/remove` SHALL refuse a side that is not `workbench` or `product` with `The side "<side>" is not "workbench" or "product".` and the path `["payload", "side"]`, and a payload that is not an object or that has a field that is not a text.

#### Scenario: A wrong side

- **WHEN** a client adds `noise` with the side `root`
- **THEN** the input is refused with the problem of the side

### Requirement: packages/install asks for an install

`packages/install` with `{}` or `{ force: true }` SHALL set the install state to `pending`, with `force: true` when the payload has it. Each source can send it. It SHALL change no file of the part.

#### Scenario: Reinstall all

- **WHEN** a client sends `packages/install` with `{ force: true }`
- **THEN** the status is `pending` with `force: true`, and `files` does not change

### Requirement: Only the package storage sends the inputs of the files

`packages/set-files`, `packages/lock`, and `packages/report` SHALL be refused with `Only the package storage sends <type>.` when the source is not `packages-files`.

#### Scenario: A client sends a lockfile

- **WHEN** a client with the ID `page-input` sends `packages/lock`
- **THEN** the input is refused, and the part does not change

### Requirement: A hand edit of a package file needs an install

`packages/set-files` with `{ files }` SHALL set each named file to its text or to `null`, and SHALL set the install state to `needed` when a file changes. An input that changes no file SHALL change no part.

#### Scenario: An edit of product/package.json

- **WHEN** the package storage sends `packages/set-files` with a new text of `product/package.json`
- **THEN** the part has the new text and the status `needed`

### Requirement: A lockfile applies only to the package.json files that made it

`packages/lock` with `{ lockfile, basis }` SHALL set the text of `pnpm-lock.yaml` when `basis` holds the texts of the two `package.json` files of the part. It SHALL refuse a different `basis` with `The lockfile is for different package.json files.`

#### Scenario: A change during the install

- **WHEN** an install starts for one text of `product/package.json`, a client adds a second package, and the storage then sends the lockfile of the install with the first text as `basis`
- **THEN** the input is refused, and the part keeps the earlier lockfile

### Requirement: packages/report sets the install state and the installed versions

`packages/report` with `{ install, installed }` SHALL replace the install state and the installed versions. The install state SHALL be one of `pending`, `running`, `installed` (with an optional list `restart` of the side and name of each package whose version changed), `needed`, and `failed` (with `message` and at most 20 `lines`).

#### Scenario: A failed install

- **WHEN** the storage reports `{ status: 'failed', message: 'pnpm ended with the exit code 1.', lines: ['ERR_PNPM_FETCH_404 ...'] }`
- **THEN** the part has the status `failed`, the message, and the lines

### Requirement: The limits of the package files

A text of a `package.json` SHALL have at most 262144 bytes, and the lockfile at most 4194304 bytes. An input that gives a larger text SHALL be refused with `The text of <file> has <n> bytes, and the limit is <limit>.`

#### Scenario: A large lockfile

- **WHEN** the storage sends `packages/lock` with a lockfile of 4194305 bytes
- **THEN** the input is refused with the problem of the limit

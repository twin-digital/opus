# Wishem workbench: guide for the designer

This guide shows how to install the Wishem workbench, how to get a new version, and how to remove it.

## What you need

- Node.js 24 with npm. The `wishem` command stops with a message on a different major version of Node.js.
- A network connection for the install. npm gets the third-party packages from the npm registry.

You do not need a checkout of the repository or pnpm.

## Install

Run this command:

```bash
npm install --global https://github.com/twin-digital/opus/releases/download/wishem-workbench-v0.1.0/wishem-workbench-0.1.0.tgz
```

npm installs the workbench and the `wishem` command. Run `wishem` with no argument to see the usage lines.

If npm stops with `EACCES`, the global folder of npm is not writable. Use one of these two methods:

- Install Node.js with a version manager, or with the installer of Node.js for Windows or macOS. The global folder is then writable and the command needs no `sudo`.
- Add `--prefix <folder>` to the command. Add `<folder>/bin` to your path.

## Install a new version

Run the install command again with the address of the new archive. npm replaces the old workbench.

## Remove

Run this command:

```bash
npm uninstall --global @thrashplay/wishem
```

After the removal, the `wishem` command does not exist. If you installed with `--prefix <folder>`, add the same `--prefix <folder>` to the command.

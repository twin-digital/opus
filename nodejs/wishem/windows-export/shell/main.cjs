// The entry of the game window.
const { spawn } = require('node:child_process')
const fs = require('node:fs')
const { startShell } = require('./shell.cjs')
// @ts-expect-error: the export writes package.json into resources/app
const { productName } = require('./package.json')
// @ts-expect-error: the Electron release holds the module
const electron = require('electron')

startShell({ electron, spawn, fs, appFolder: __dirname, name: productName })

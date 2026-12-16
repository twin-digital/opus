#!/usr/bin/env node
// A fake of `claude -p` for tests.
import { respond } from './respond.mjs'

const { code, stdout, stderr } = respond(process.argv.slice(2), { cwd: process.cwd(), env: process.env })
process.stdout.write(stdout)
process.stderr.write(stderr)
process.exitCode = code

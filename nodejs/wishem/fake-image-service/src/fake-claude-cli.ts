import { runFakeClaude } from './fake-claude.js'

const { code, stdout, stderr } = runFakeClaude(process.argv.slice(2), { cwd: process.cwd(), env: process.env })
process.stdout.write(stdout)
process.stderr.write(stderr)
process.exitCode = code

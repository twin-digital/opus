// A fake of the `claude` command for tests. The file of `WISHEM_FAKE_CLAUDE` holds its script (JSON):
//   record: path of the file that receives what the fake saw
//   fixture: name of a file of tests/claude-stream (without `.ndjson`) to print
//   calls: [{ tool, arguments }] that the fake calls through the MCP file of `--mcp-config`; the record of each result
//     is { tool, isError, structuredContent, text, overlap } (the text cut to 2000 characters; overlap is the number of
//     calls in flight when the call started)
//   parallel: send each call of `calls` at once, record each result when it ends, and wait for all
//   hold: print the lines before the result, then wait for a signal and make no call
//   sigtermMarker: path of a file that the fake writes in its SIGTERM handler before it ends with code 0
//   printLines: print only the first n lines of the fixture before the hold
//   afterSigterm: lines (strings) that the SIGTERM handler prints before it ends
//   wait: print `fake: waiting` and wait for a signal
//   child: start a child process in the group (it holds the standard output and the error output) and wait until it is ready
//   fifo: path of a FIFO that the fake and the child hold open for writing; the child writes one byte to it
//   ignoreSigterm: the fake and its child ignore SIGTERM
//   exitBeforeStdin: end before it reads the standard input
//   stderr, exitCode: text for the error output and the exit code
import { spawn } from 'node:child_process'
import { openSync, readFileSync, readdirSync, renameSync, statSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'

const script = JSON.parse(readFileSync(process.env.WISHEM_FAKE_CLAUDE, 'utf8'))
const argv = process.argv.slice(2)

const CHILD = `
const fs = require('node:fs')
if (process.argv[1]) {
  fs.open(process.argv[1], 'w', (error, fd) => {
    if (!error) {
      fs.writeSync(fd, 'r')
    }
    process.send('ready')
  })
} else {
  process.send('ready')
}
if (process.argv[2] === '1') {
  process.on('SIGTERM', () => {})
}
setInterval(() => {}, 1000)
`

const mode = (path) => (statSync(path).mode & 0o777).toString(8)

const configIndex = argv.indexOf('--mcp-config')
const mcpPath = configIndex === -1 ? undefined : argv[configIndex + 1]
const mcpConfig = mcpPath === undefined ? undefined : readFileSync(mcpPath, 'utf8')

const record = {
  argv,
  pid: process.pid,
  envNames: Object.keys(process.env),
  mcpToolTimeout: process.env.MCP_TOOL_TIMEOUT,
  cwd: process.cwd(),
  cwdEntries: readdirSync(process.cwd()),
  mcpPath,
  mcpMode: mcpPath === undefined ? undefined : mode(mcpPath),
  dirMode: mcpPath === undefined ? undefined : mode(dirname(mcpPath)),
  mcpConfig,
  calls: [],
}
const save = () => {
  // A rename keeps each read of the record complete.
  writeFileSync(`${script.record}.tmp`, JSON.stringify(record))
  renameSync(`${script.record}.tmp`, script.record)
}
save()

if (script.fifo !== undefined) {
  openSync(script.fifo, 'w')
}

if (script.sigtermMarker !== undefined || script.afterSigterm !== undefined) {
  process.on('SIGTERM', () => {
    if (script.sigtermMarker !== undefined) {
      writeFileSync(script.sigtermMarker, 'SIGTERM')
    }
    process.stdout.write((script.afterSigterm ?? []).map((line) => `${line}\n`).join(''), () => process.exit(0))
  })
}

if (script.ignoreSigterm) {
  process.on('SIGTERM', () => undefined)
}

const finish = (code) => {
  if (script.stderr) {
    process.stderr.write(`${script.stderr}\n`)
  }
  process.exitCode = code
  process.stdout.write('', () => process.exit(code))
}

if (script.exitBeforeStdin) {
  finish(script.exitCode ?? 0)
} else {
  let stdin = ''
  process.stdin.setEncoding('utf8')
  process.stdin.on('data', (chunk) => {
    stdin += chunk
  })
  await new Promise((resolve) => process.stdin.on('end', resolve))
  record.stdin = stdin
  const token = mcpConfig === undefined ? '' : JSON.parse(mcpConfig).mcpServers.wishem.headers.Authorization.slice(7)
  const text = stdin
  const argvText = argv.join('\n')
  const envText = Object.values(process.env).join('\n')
  record.leaks = {
    tokenInArgv: token !== '' && argvText.includes(token),
    tokenInEnv: token !== '' && envText.includes(token),
    textInArgv: text !== '' && argvText.includes(text),
    textInEnv: text !== '' && envText.includes(text),
  }
  save()

  const lines =
    script.fixture === undefined ?
      []
    : readFileSync(fileURLToPath(new URL(`claude-stream/${script.fixture}.ndjson`, import.meta.url)), 'utf8')
        .split('\n')
        .filter((line) => line !== '')
  const isResult = (line) => line.startsWith('{"type":"result"')
  for (const line of lines.filter((item) => !isResult(item)).slice(0, script.printLines)) {
    process.stdout.write(`${line}\n`)
  }

  if (script.hold) {
    process.stderr.write('fake: waiting\n')
    setInterval(() => undefined, 1000)
    await new Promise(() => undefined)
  }

  if (script.calls?.length > 0) {
    const { url, headers } = JSON.parse(mcpConfig).mcpServers.wishem
    const client = new Client({ name: 'fake-claude', version: '0.0.0' })
    await client.connect(new StreamableHTTPClientTransport(new URL(url), { requestInit: { headers } }))
    let inFlight = 0
    const callOne = async (call) => {
      const overlap = inFlight
      inFlight += 1
      const reply = await client.callTool({ name: call.tool, arguments: call.arguments })
      const text = (reply.content ?? [])
        .filter((part) => part.type === 'text')
        .map((part) => part.text)
        .join('\n')
      inFlight -= 1
      record.calls.push({
        tool: call.tool,
        isError: reply.isError === true,
        structuredContent: reply.structuredContent,
        text: text.slice(0, 2000),
        overlap,
      })
      save()
    }
    if (script.parallel) {
      await Promise.all(script.calls.map(callOne))
    } else {
      for (const call of script.calls) {
        await callOne(call)
      }
    }
    await client.close()
  }

  if (script.wait) {
    process.stderr.write('fake: waiting\n')
  }
  if (script.child) {
    const child = spawn(process.execPath, ['-e', CHILD, script.fifo ?? '', script.ignoreSigterm ? '1' : '0'], {
      stdio: ['ignore', 'inherit', 'inherit', 'ipc'],
    })
    record.childPid = child.pid
    save()
    await new Promise((resolve) => child.once('message', resolve))
    child.disconnect()
  }
  if (script.wait) {
    setInterval(() => undefined, 1000)
  } else {
    for (const line of lines.filter(isResult)) {
      process.stdout.write(`${line}\n`)
    }
    finish(script.exitCode ?? 0)
  }
}

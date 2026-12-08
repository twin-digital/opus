// Helpers of the tests of the test guide of the change 896 (`cli.bytes*.guide.test.ts`): real commands, real files.
import { vi } from 'vitest'
import { spawn, type ChildProcess } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { request as httpRequest, type IncomingHttpHeaders } from 'node:http'
import { connect as connectTcp } from 'node:net'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { openLink, webSocketChannel, type Port } from '@thrashplay/wishem-hub'
import { IMAGE_BYTES_FIELD, IMAGE_TYPE, SPRITE_IMAGE_FIELD, SPRITE_TYPE } from '@thrashplay/wishem-sample-product'

const packageRoot = path.resolve(import.meta.dirname, '..', '..')
const cli = path.join(packageRoot, 'dist', 'cli.js')
const workbenchModel = path.join(packageRoot, '..', 'workbench', 'model')
const sampleModel = path.join(packageRoot, '..', 'sample-product', 'model')

/**
 * The limit of each wait. The expected time of each wait is less than 1 second.
 */
export const WAIT_MS = 5000
/**
 * More than the sum of the waits of the cleanup of one test: 2 exits (5 s each) and 4 ends of 3 s.
 */
export const HOOK_TIMEOUT_MS = 30000
/**
 * The limit of the wait for the end of a process after the exit of its command.
 */
const GONE_MS = 3000

/**
 * The PNG files `RING` and `RING2` of the design, with their hashes.
 */
export const RING =
  'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEklEQVR42mM4sUDjxAINBggFAC5OBkHZQ0R9AAAAAElFTkSuQmCC'
export const RING2 = 'iVBORw0KGgoAAAANSUhEUgAAAAMAAAABCAIAAACUgoPjAAAADUlEQVR42mPQCDgBQQAQ6gPBPg3YTwAAAABJRU5ErkJggg=='
export const H1 = 'sha256-e10544b438d900eec0fafef3aac64a68857cd189e4ba24d0a84985931bcdd228'
export const H2 = 'sha256-41ac191451363711c1db22216e91eed834d33e80357885581766ab2ffc2007d0'
export const ENTRY_1 = { mediaType: 'image/png', size: 75, width: 2, height: 2 }
export const ENTRY_2 = { mediaType: 'image/png', size: 70, width: 3, height: 1 }

const SPRITE_COMPONENT = 'c_4e5f6a7b-8c9d-4e0f-9a1b-2c3d4e5f6a7b'
export const ASSET = 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
export const ASSET_COMPONENT = 'c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a'
export const ASSET_2 = 'a_6a1f2e3d-4c5b-4d6e-8f9a-0b1c2d3e4f5a'
const ASSET_2_COMPONENT = 'c_0a1b2c3d-4e5f-4a6b-9c7d-8e9f0a1b2c3d'

export const bytesOf = (base64: string) => Buffer.from(base64, 'base64')

export interface Run {
  child: ChildProcess
  output: () => string
  exit: Promise<number | null>
}

export interface Folders {
  folder: string
  model: string
  product: string
}

/**
 * Makes a temporary folder with the model of the workbench and the sample product.
 */
export const makeFolders = (): Folders => {
  const folder = mkdtempSync(path.join(tmpdir(), 'wishem-bytes-guide-'))
  const model = path.join(folder, 'model')
  const product = path.join(folder, 'product')
  cpSync(workbenchModel, model, { recursive: true })
  cpSync(sampleModel, product, { recursive: true })
  return { folder, model, product }
}

/**
 * Writes a file in one step: a temporary file with a name that starts with `.`, and a rename.
 */
export const save = (file: string, bytes: Buffer | string) => {
  const part = path.join(path.dirname(file), `.save-${path.basename(file)}`)
  mkdirSync(path.dirname(file), { recursive: true })
  writeFileSync(part, bytes)
  renameSync(part, file)
}

export const readJson = (file: string) => JSON.parse(readFileSync(file, 'utf8')) as unknown

/**
 * Step 1 of the guide: the asset with the value `value`, and a `Sprite` component that uses it. With `second`, the
 * product also has the asset `ASSET_2` with that value, and no use.
 */
export const writeProduct = (product: string, value: string, second?: string) => {
  const stateFile = path.join(product, 'state.json')
  const state = readJson(stateFile) as { entities: { components: unknown[] }[]; assets?: unknown[] }
  state.entities[0].components.push({
    id: SPRITE_COMPONENT,
    type: SPRITE_TYPE,
    enabled: true,
    fields: { [SPRITE_IMAGE_FIELD]: ASSET },
  })
  const assetOf = (id: string, component: string, hash: string) => ({
    id,
    enabled: true,
    components: [{ id: component, type: IMAGE_TYPE, enabled: true, fields: { [IMAGE_BYTES_FIELD]: hash } }],
  })
  state.assets = [assetOf(ASSET, ASSET_COMPONENT, value)]
  if (second !== undefined) {
    state.assets.push(assetOf(ASSET_2, ASSET_2_COMPONENT, second))
  }
  save(stateFile, JSON.stringify(state, null, 2))
}

/**
 * Writes the map of the asset files of the product of the guide.
 */
export const writeMap = (product: string) => {
  save(
    path.join(product, 'asset-files.json'),
    JSON.stringify({
      files: [{ path: 'assets/ring.png', asset: ASSET, component: ASSET_COMPONENT, field: IMAGE_BYTES_FIELD }],
    }),
  )
}

/**
 * Writes the bytes of a hash to the hidden store of a product folder.
 */
export const writeBlob = (product: string, hash: string, base64: string) => {
  save(path.join(product, '.wishem', 'blobs', hash), bytesOf(base64))
}

/**
 * Starts `wishem start` with the test lines of the asset files, in a process group of its own.
 */
export const startCommand = (runs: Run[], { model, product }: { model: string; product: string }): Run => {
  const child = spawn(process.execPath, [cli, 'start', model, '--product', product, '--port', '0'], {
    detached: true,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, WISHEM_TEST_ASSET_EVENTS: '1' },
  })
  let text = ''
  child.stdout.on('data', (chunk: Buffer) => (text += chunk.toString()))
  child.stderr.on('data', (chunk: Buffer) => (text += chunk.toString()))
  const run = {
    child,
    output: () => text,
    exit: new Promise<number | null>((resolve) => child.once('close', resolve)),
  }
  runs.push(run)
  return run
}

/**
 * Resolves when `check` is true. `check` runs now and after each chunk of output of the command, so a wait ends at a
 * known event. It fails after `ms`, or when the command ends and `check` is still false.
 */
export const until = (run: Run, check: () => boolean, what: string, ms = WAIT_MS) =>
  new Promise<void>((resolve, reject) => {
    const finish = (error?: Error) => {
      clearTimeout(timer)
      run.child.stdout?.off('data', test)
      run.child.stderr?.off('data', test)
      run.child.off('close', closed)
      if (error === undefined) {
        resolve()
      } else {
        reject(error)
      }
    }
    const test = () => {
      if (check()) {
        finish()
      }
    }
    const closed = () => {
      finish(new Error(`the command ended: ${what}\n${run.output()}`))
    }
    const timer = setTimeout(() => {
      finish(new Error(`timeout: ${what}\n${run.output()}`))
    }, ms)
    run.child.stdout?.on('data', test)
    run.child.stderr?.on('data', test)
    run.child.once('close', closed)
    test()
  })

/**
 * The position after the first match of the text (or the pattern) at or after `from`, or -1.
 */
const endOf = (output: string, pattern: string | RegExp, from: number) => {
  if (typeof pattern === 'string') {
    const index = output.indexOf(pattern, from)
    return index < 0 ? -1 : index + pattern.length
  }
  const match = new RegExp(pattern.source, 'g')
  match.lastIndex = from
  const found = match.exec(output)
  return found === null ? -1 : found.index + found[0].length
}

/**
 * Waits for the text (or the pattern) in the output at or after the position `from`, and gives the end position.
 */
export const line = async (run: Run, pattern: string | RegExp, from = 0) => {
  await until(run, () => endOf(run.output(), pattern, from) >= 0, `no ${String(pattern)}`)
  return endOf(run.output(), pattern, from)
}

/**
 * Rejects after `ms`. The limit of one wait for a promise.
 */
export const within = <T>(promise: Promise<T>, what: string, ms = WAIT_MS) => {
  let timer: NodeJS.Timeout | undefined
  const limit = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`timeout: ${what}`))
    }, ms)
  })
  return Promise.race([promise, limit]).finally(() => {
    clearTimeout(timer)
  })
}

/**
 * Waits for the exit of the command, and gives its exit code.
 */
export const exited = (run: Run, ms = WAIT_MS) => {
  let timer: NodeJS.Timeout | undefined
  const limit = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`no exit: ${run.output()}`))
    }, ms)
  })
  return Promise.race([run.exit, limit]).finally(() => {
    clearTimeout(timer)
  })
}

/**
 * Starts the command and waits for its line of the link. Gives the run and the address.
 */
export const started = async (runs: Run[], folders: { model: string; product: string }) => {
  const run = startCommand(runs, folders)
  await until(run, () => run.output().includes('link at '), 'no link line')
  const address = /^wishem: link at (ws:\/\/127\.0\.0\.1:\d+\/link)$/m.exec(run.output())?.[1] ?? ''
  return { run, address }
}

/**
 * Stops the command with an interrupt signal for its process group, and gives its exit code.
 */
export const stopped = (run: Run) => {
  process.kill(-(run.child.pid ?? 0), 'SIGINT')
  return exited(run)
}

/**
 * A link client. `close` closes it.
 */
export const connect = async (address: string, id: string) => {
  const link = await openLink(await webSocketChannel(new WebSocket(address)), [{ id, kind: 'input' }])
  return {
    port: link.ports[id],
    close: () => {
      link.close()
    },
  }
}

export interface Welcome {
  seq: number
  state: Record<string, unknown>
}

let welcomes = 0

/**
 * What a new client of the link gets as the `welcome` message: the sequence number and the parts.
 */
export const welcome = (address: string) =>
  new Promise<Welcome>((resolve, reject) => {
    // Each call has its own ID: the hub detaches the port of a closed socket after the close.
    welcomes += 1
    const id = `raw-${String(process.pid)}-${String(welcomes)}`
    const socket = new WebSocket(address)
    const timer = setTimeout(() => {
      socket.close()
      reject(new Error(`no welcome from ${address}`))
    }, WAIT_MS)
    socket.addEventListener('open', () => {
      socket.send(
        JSON.stringify({
          t: 'hello',
          protocol: 1,
          subsystems: [{ id, kind: 'input' }],
        }),
      )
    })
    socket.addEventListener('message', ({ data }) => {
      const message = JSON.parse(String(data)) as { t: string } & Partial<Welcome>
      if (message.t === 'welcome') {
        clearTimeout(timer)
        socket.close()
        resolve({ seq: message.seq ?? NaN, state: message.state ?? {} })
      }
    })
    socket.addEventListener('error', () => {
      clearTimeout(timer)
      reject(new Error(`the link ${address} failed`))
    })
  })

/**
 * Resolves when the part of the port satisfies `check`: now, and after each event of the port.
 */
export const partWhen = (port: Port, check: () => boolean, what: string, ms = WAIT_MS) =>
  new Promise<void>((resolve, reject) => {
    if (check()) {
      resolve()
      return
    }
    const timer = setTimeout(() => {
      off()
      reject(new Error(`timeout: ${what}`))
    }, ms)
    const off = port.subscribe(() => {
      if (check()) {
        clearTimeout(timer)
        off()
        resolve()
      }
    })
  })

/**
 * True when the process exists and is not a zombie.
 */
export const alive = (pid: number) => {
  try {
    process.kill(pid, 0)
  } catch {
    return false
  }
  try {
    return !/^\d+ \(.*\) Z /.test(readFileSync(`/proc/${String(pid)}/stat`, 'utf8'))
  } catch {
    return false
  }
}

/**
 * The limit of the wait for the end of a process that the test killed. The expected time is less than 1 second.
 */
const KILLED_GONE_MS = 20000

/**
 * Waits until the process is gone. The test gets no exit event of a process that is not its child, so the wait polls.
 * It fails after `ms` when the process stays.
 */
export const untilGone = async (pid: number, ms = KILLED_GONE_MS) => {
  if (!(await waitGone(() => !alive(pid), ms))) {
    throw new Error(`the process ${String(pid)} stays`)
  }
}

/**
 * True when a process of the process group exists.
 */
export const groupAlive = (pgid: number) => {
  try {
    process.kill(-pgid, 0)
    return true
  } catch {
    return false
  }
}

/**
 * Waits until each process of the group is gone. It fails after `ms` when a process stays.
 */
export const untilGroupGone = async (group: number, ms = KILLED_GONE_MS) => {
  if (!(await waitGone(() => !groupAlive(group), ms))) {
    throw new Error(`the process group ${String(group)} stays`)
  }
}

/**
 * Waits until `gone` is true, with its own limit. Gives true when it is.
 */
const waitGone = async (gone: () => boolean, ms = GONE_MS) => {
  // The assertion of the result reports a passed time limit.
  await vi
    .waitFor(
      () => {
        if (!gone()) {
          throw new Error('not yet')
        }
      },
      { timeout: ms, interval: 50 },
    )
    .catch(() => undefined)
  return gone()
}

/**
 * Ends each run: `SIGTERM` for the group and a wait for the exit. Then it waits for the end of each process group and each
 * product construct process, with a limit of its own, then it sends `SIGKILL` to what stays. Gives the problems that it found.
 */
export const endRuns = async (runs: Run[]) => {
  const problems: string[] = []
  const pids = new Set<number>()
  const groups = runs.map((run) => run.child.pid ?? 0)
  for (const run of runs) {
    for (const match of run.output().matchAll(/runs in the process (\d+)/g)) {
      pids.add(Number(match[1]))
    }
    if (run.child.exitCode === null && run.child.signalCode === null) {
      try {
        process.kill(-(run.child.pid ?? 0), 'SIGTERM')
      } catch {
        // the group ended
      }
      await exited(run).catch((error: unknown) => {
        problems.push(`no exit after SIGTERM: ${String(error)}`)
      })
    }
  }
  for (const group of groups) {
    if (group > 1 && !(await waitGone(() => !groupAlive(group)))) {
      problems.push(`the process group ${String(group)} stays`)
    }
  }
  for (const pid of pids) {
    if (pid > 1 && !(await waitGone(() => !alive(pid)))) {
      problems.push(`the process ${String(pid)} stays`)
    }
  }
  for (const group of groups) {
    if (group > 1) {
      try {
        process.kill(-group, 'SIGKILL')
      } catch {
        // the group ended
      }
    }
  }
  for (const pid of pids) {
    if (pid > 1) {
      try {
        process.kill(pid, 'SIGKILL')
      } catch {
        // the process ended
      }
    }
  }
  runs.length = 0
  return problems
}

/**
 * The limit of each request to a bytes path. The expected time is less than 100 ms.
 */
export const REQUEST_MS = 1500

/**
 * The HTTP base address of a link address: `ws://127.0.0.1:1/link` gives `http://127.0.0.1:1`.
 */
export const baseOf = (address: string) => address.replace(/^ws:/, 'http:').replace(/\/link$/, '')

export interface Answer {
  status: number
  headers: IncomingHttpHeaders
  body: Buffer
}

/**
 * Sends one request with the path as given (no normalization), and gives the status, the headers, and the body.
 */
export const request = (base: string, target: string, options: { method?: string; origin?: string } = {}) =>
  new Promise<Answer>((resolve, reject) => {
    const url = new URL(base)
    const req = httpRequest(
      {
        host: url.hostname,
        port: url.port,
        path: target,
        method: options.method ?? 'GET',
        headers: options.origin === undefined ? {} : { Origin: options.origin },
        signal: AbortSignal.timeout(REQUEST_MS),
        agent: false,
      },
      (response) => {
        const parts: Buffer[] = []
        response.on('data', (part: Buffer) => parts.push(part))
        response.on('error', reject)
        response.on('end', () => {
          resolve({ status: response.statusCode ?? 0, headers: response.headers, body: Buffer.concat(parts) })
        })
      },
    )
    req.on('error', reject)
    req.end()
  })

/**
 * The headers of a response with bytes: the seven headers of the guide.
 */
export const bytesHeaders = (size: number) => ({
  'content-type': 'image/png',
  'content-length': String(size),
  'cache-control': 'public, max-age=31536000, immutable',
  'x-content-type-options': 'nosniff',
  'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox",
  'access-control-allow-origin': '*',
  vary: 'Origin',
})

/**
 * The headers of an error response, with the extra headers of the status.
 */
export const errorHeaders = (extra: Record<string, string> = {}) => ({
  'content-type': 'application/json',
  'cache-control': 'no-store',
  vary: 'Origin',
  ...extra,
})

/**
 * True when the TCP port of the base address refuses a connection.
 */
export const refuses = (base: string) =>
  new Promise<boolean>((resolve) => {
    const url = new URL(base)
    const socket = connectTcp({ host: url.hostname, port: Number(url.port) })
    socket.setTimeout(REQUEST_MS, () => {
      socket.destroy()
      resolve(false)
    })
    socket.once('connect', () => {
      socket.destroy()
      resolve(false)
    })
    socket.once('error', (error: NodeJS.ErrnoException) => {
      resolve(error.code === 'ECONNREFUSED')
    })
  })

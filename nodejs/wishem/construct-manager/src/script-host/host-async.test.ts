import { fork } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import { rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Model } from '@thrashplay/wishem-core'
import { afterEach, describe, expect, it } from 'vitest'
import { startScriptHost } from './host.js'
import type { ScriptHost } from './host.js'
import { C1, E1, MODEL, input, makeScripts, send, untilNone } from './host-test-support.js'
import { context } from './host-test-support.js'
import { alive } from './test-support.js'

const CODE = `
import { connect } from 'node:net'
export default {
  float: () => {
    ;(async () => {
      throw new Error('float boom')
    })()
    return { title: 'floated' }
  },
  socket: () => {
    connect(1, '127.0.0.1')
    return { title: 'connected' }
  },
  'async-boom': async () => {
    throw new Error('async boom')
  },
  'async-ok': async () => ({ title: 'async' }),
  reset: () => ({ title: 'reset' }),
  hostile: () => {
    const error = new Error('a')
    Object.defineProperty(error, 'message', { value: Symbol('m') })
    void Promise.reject(error)
    return { title: 'hostile' }
  },
  'message-leak': () => {
    const error = new Error('a')
    Object.defineProperty(error, 'message', {
      value: {
        toString() {
          void Promise.reject(new Error('leak boom'))
          return 'object text'
        },
      },
    })
    throw error
  },
  'message-json': () => {
    const error = new Error('a')
    Object.defineProperty(error, 'message', {
      value: {
        toJSON() {
          void Promise.reject(new Error('json boom'))
          return {}
        },
      },
    })
    throw error
  },
  'proxy-leak': () => {
    throw new Proxy(
      {},
      {
        getPrototypeOf() {
          void Promise.reject(new Error('trap boom'))
          throw 1
        },
      },
    )
  },
  inspect: () => {
    console.log({
      [Symbol.for('nodejs.util.inspect.custom')]() {
        void Promise.reject(new Error('inspect boom'))
        return 'inspected'
      },
    })
    return { title: 'inspected' }
  },
}
`

const GETTER_CODE = `
export default {
  get reset() {
    void Promise.reject(new Error('getter boom'))
    return () => ({ title: 'reset' })
  },
}
`

const PROCESS_FILE = fileURLToPath(new URL('../../dist/script-host/process.js', import.meta.url))
const OWN_ERROR_PRELOAD = fileURLToPath(new URL('../script-errors.own-error.preload.ts', import.meta.url))

/**
 * The text of a socket error: Node.js 25 or later gives the script process no `--allow-net`.
 */
const SOCKET_TEXT = process.allowedNodeEnvironmentFlags.has('--allow-net') ? 'ERR_ACCESS_DENIED' : 'ECONNREFUSED'

/**
 * The limit of a wait for a line or for the end of the process: at least 3 times the expected time of less than 1 second.
 */
const EVENT_MS = 9000

/**
 * The send of a line that starts an error in a later turn, as asynchronous work of the process does.
 */
const SEND_ERROR = `
const original = process.send.bind(process)
process.send = (message, ...rest) => {
  const sent = original(message, ...rest)
  if (message?.type === 'line' && message.text === 'trigger') {
    setImmediate(() => {
      throw new Error('send boom')
    })
  }
  return sent
}
export default {
  log: () => {
    console.log('trigger')
    return { title: 'logged' }
  },
}
`

const GADGET = 'ct_22222222-2222-4222-8222-222222222222'
const LABEL = 'fld_33333333-3333-4333-8333-333333333333'
const C2 = 'c_22222222-2222-4222-8222-222222222222'

/**
 * The script `Gadget` is a second script, with handlers that never return a promise.
 */
const GADGET_CODE = `
export default {
  ping: () => ({ label: 'pong' }),
}
`

const TWO: Model = {
  ...MODEL,
  definitions: [
    ...MODEL.definitions,
    { id: GADGET, label: 'Gadget', fields: [{ id: LABEL, label: 'label', type: 'string' }] },
  ],
  entities: [
    {
      id: E1,
      enabled: true,
      components: [
        ...(MODEL.entities[0]?.components ?? []),
        { id: C2, type: GADGET, enabled: true, fields: { [LABEL]: 'ping' } },
      ],
    },
  ],
}

/**
 * The limit of the start of the script process: at least 3 times the expected time of less than 3 seconds.
 */
const START_MS = 9000

describe('an async handler in the workbench script process', () => {
  const hosts: ScriptHost[] = []
  const folders: string[] = []
  let lines: string[] = []
  let waiters: (() => void)[] = []
  let ownChild: ChildProcess | undefined

  afterEach(async () => {
    ownChild?.kill('SIGKILL')
    ownChild = undefined
    try {
      while (hosts.length > 0) {
        await hosts[0]?.close()
        hosts.shift()
      }
      for (const folder of folders) {
        expect(await untilNone(folder, 9000)).toEqual([])
      }
    } finally {
      for (const host of hosts.splice(0)) {
        try {
          process.kill(host.pid, 'SIGKILL')
        } catch {
          // The process is gone.
        }
      }
      for (const folder of folders.splice(0)) {
        await rm(folder, { recursive: true, force: true })
      }
    }
  }, 30_000)

  const open = async (code = CODE) => {
    lines = []
    waiters = []
    const folder = await makeScripts(code)
    folders.push(folder)
    await writeFile(
      join(folder, 'Gadget.script.json'),
      JSON.stringify({ componentType: GADGET, props: { label: LABEL } }),
    )
    await writeFile(join(folder, 'Gadget.ts'), GADGET_CODE)
    const downs: string[] = []
    const host = await startScriptHost({
      folder,
      onLine: (line) => {
        lines.push(line)
        for (const waiter of [...waiters]) {
          waiter()
        }
      },
      startTimeoutMs: START_MS,
    })
    hosts.push(host)
    host.onDown((message) => downs.push(message))
    const started = host.update.apply(host.update.initial, input('update/start'), context(TWO))
    return { host, downs, started }
  }

  it.each(['async-boom', 'async-ok'])(
    'is a fault of the script for %s, and the other handlers keep working',
    async (name) => {
      const { host, downs, started } = await open()
      const faulted = host.update.apply(started, send(name), context(TWO))
      expect(faulted.fault).toMatchObject({ script: 'Widget', event: name, message: 'The handler gives a promise.' })
      // The next call ends after the turn in which a rejection would end the process.
      const resumed = host.update.apply(faulted, input('update/resume'), context(TWO))
      expect(resumed.fault).toBeNull()
      const reset = host.update.apply(resumed, send('reset'), context(TWO))
      expect(reset.fault).toBeNull()
      expect(reset.writes).toMatchObject([{ type: 'set-field', payload: { component: C1, value: 'reset' } }])
      const pinged = host.update.apply(reset, input('update/send', { component: C2, name: 'ping' }), context(TWO))
      expect(pinged.fault).toBeNull()
      expect(pinged.writes).toMatchObject([
        { type: 'set-field', payload: { component: C2, field: LABEL, value: 'pong' } },
      ])
      expect(host.state).toBe('running')
      expect(alive(host.pid)).toBe(true)
      expect(downs).toEqual([])
    },
    60_000,
  )

  /**
   * The `index`-th line that matches `LINE`, raced with the end of the process. Rejects after `EVENT_MS`.
   */
  const lineBeforeDown = (host: ScriptHost, index = 0): Promise<string> =>
    new Promise((resolve, reject) => {
      const found = () =>
        lines.filter((line) => line.startsWith('the script Widget has an asynchronous error: ')).at(index)
      const done = (action: () => void) => {
        clearTimeout(timer)
        waiters = waiters.filter((candidate) => candidate !== waiter)
        off()
        action()
      }
      const waiter = () => {
        const line = found()
        if (line !== undefined) {
          done(() => {
            resolve(line)
          })
        }
      }
      const timer = setTimeout(() => {
        done(() => {
          reject(new Error(`no line in ${String(EVENT_MS)} ms:\n${lines.join('\n')}`))
        })
      }, EVENT_MS)
      const off = host.onDown((message) => {
        done(() => {
          reject(new Error(`the process ended before the line: ${message}`))
        })
      })
      waiters.push(waiter)
      waiter()
    })

  it.each([
    ['float', 'float boom', 'floated'],
    ['socket', SOCKET_TEXT, 'connected'],
  ])(
    'gives one line for the asynchronous error of the handler %s, and the process runs',
    async (name, message, title) => {
      const { host, downs, started } = await open()
      const applied = host.update.apply(started, send(name), context(TWO))
      expect(applied.fault).toBeNull()
      expect(applied.writes).toMatchObject([{ type: 'set-field', payload: { component: C1, value: title } }])
      expect(await lineBeforeDown(host)).toContain(message)
      // The next call ends after the turn in which a second line would arrive.
      const reset = host.update.apply(applied, send('reset'), context(TWO))
      expect(reset.fault).toBeNull()
      const pinged = host.update.apply(reset, input('update/send', { component: C2, name: 'ping' }), context(TWO))
      expect(pinged.writes).toMatchObject([
        { type: 'set-field', payload: { component: C2, field: LABEL, value: 'pong' } },
      ])
      expect(host.state).toBe('running')
      expect(alive(host.pid)).toBe(true)
      expect(downs).toEqual([])
      // The process has ended after the close, so no later line is possible.
      await host.close()
      expect(lines.filter((line) => line.startsWith('the script Widget has an asynchronous error: '))).toHaveLength(1)
    },
    60_000,
  )

  it('gives the text of a message that is a Symbol, and the process runs', async () => {
    const { host, downs, started } = await open()
    const applied = host.update.apply(started, send('hostile'), context(TWO))
    expect(applied.fault).toBeNull()
    expect(await lineBeforeDown(host)).toContain('Symbol(m)')
    expect(host.state).toBe('running')
    expect(downs).toEqual([])
    await host.close()
    expect(lines.filter((line) => line.startsWith('the script Widget has an asynchronous error: '))).toHaveLength(1)
  }, 60_000)

  it.each([
    ['message-leak', 'object text', 'leak boom'],
    ['message-json', '[object Object]', undefined],
    ['proxy-leak', 'The error has no text.', 'trap boom'],
  ])(
    'gives a fault with a string for the hostile value of %s, and the process runs',
    async (name, message, leak) => {
      const { host, downs, started } = await open()
      const faulted = host.update.apply(started, send(name), context(TWO))
      expect(faulted.fault).toMatchObject({ script: 'Widget', event: name, message })
      if (leak !== undefined) {
        expect(await lineBeforeDown(host)).toContain(leak)
      }
      const resumed = host.update.apply(faulted, input('update/resume'), context(TWO))
      expect(resumed.fault).toBeNull()
      expect(host.state).toBe('running')
      expect(alive(host.pid)).toBe(true)
      expect(downs).toEqual([])
      // The process has ended after the close, so no later line is possible.
      await host.close()
      expect(lines.filter((line) => line.startsWith('the script Widget has an asynchronous error: '))).toHaveLength(
        leak === undefined ? 0 : 1,
      )
    },
    60_000,
  )

  it('gives a line for an error that the format of the console starts in a script, and the process runs', async () => {
    const { host, downs, started } = await open()
    const applied = host.update.apply(started, send('inspect'), context(TWO))
    expect(applied.fault).toBeNull()
    expect(await lineBeforeDown(host)).toContain('inspect boom')
    expect(host.state).toBe('running')
    expect(downs).toEqual([])
  }, 60_000)

  it('gives a line for an error that a getter of the default export starts in the check', async () => {
    const { host, downs } = await open(GETTER_CODE)
    expect(await lineBeforeDown(host)).toContain('getter boom')
    expect(host.state).toBe('running')
    expect(downs).toEqual([])
  }, 60_000)

  it('gives one line for the top-level code and a handler of one load', async () => {
    const { host, downs, started } = await open(`void Promise.reject(new Error('top boom'))\n${CODE}`)
    expect(await lineBeforeDown(host)).toContain('top boom')
    const applied = host.update.apply(started, send('float'), context(TWO))
    expect(applied.fault).toBeNull()
    expect(downs).toEqual([])
    // The process has ended after the close, so no later line is possible.
    await host.close()
    expect(lines.filter((line) => line.startsWith('the script Widget has an asynchronous error: '))).toHaveLength(1)
  }, 60_000)

  it('gives a line for an error of the top-level code, and the process runs', async () => {
    const { host, downs } = await open(`setTimeout(() => { throw new Error('top boom') }, 0)\n${CODE}`)
    expect(await lineBeforeDown(host)).toContain('top boom')
    expect(host.state).toBe('running')
    expect(downs).toEqual([])
  }, 60_000)

  it('ends the process for an asynchronous error of the log function, which runs outside the scope', async () => {
    const { host, downs, started } = await open(SEND_ERROR)
    try {
      host.update.apply(started, send('log'), context(TWO))
    } catch {
      // The process can end before the answer.
    }
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error(`the process did not end in ${String(EVENT_MS)} ms`))
      }, EVENT_MS)
      const check = () => {
        if (downs.length > 0) {
          clearTimeout(timer)
          resolve()
        }
      }
      host.onDown(check)
      check()
    })
    expect(downs[0]).toContain('exit code 1')
    expect(lines.filter((line) => line.startsWith('the script Widget has an asynchronous error: '))).toEqual([])
  }, 60_000)

  it('ends the process with exit code 1 and its text for an error of our own code', async () => {
    const child = fork(PROCESS_FILE, [], {
      execArgv: ['--import', OWN_ERROR_PRELOAD],
      stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
    })
    ownChild = child
    let stderr = ''
    child.stderr?.on('data', (chunk: Buffer) => {
      stderr += chunk.toString()
    })
    const code = await new Promise<number | null>((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error(`the process did not end in ${String(EVENT_MS)} ms`))
      }, EVENT_MS)
      child.once('close', (exit) => {
        clearTimeout(timer)
        resolve(exit)
      })
    })
    expect(code).toBe(1)
    expect(stderr).toContain('own boom')
  }, 60_000)
})

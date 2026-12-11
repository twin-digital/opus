import { spawn, type ChildProcess, type SpawnOptions } from 'node:child_process'
import { afterEach, describe, expect, it } from 'vitest'
import { childEnded, type ChildEnd } from './child-ended.js'

const LIMIT_MS = 2000

const KEEP_ALIVE = `
setInterval(() => undefined, 1000)
process.send('up')
`

const EXIT_ON_DISCONNECT = `
setInterval(() => undefined, 1000)
process.on('disconnect', () => process.exit(0))
process.send('up')
`

const WRITE_LAST = `
process.send('up')
process.stdout.write('x'.repeat(300000) + '\\n')
process.stdout.write('last\\n', () => process.exit(0))
`

const within = async <T>(promise: Promise<T>, what: string): Promise<T> => {
  let timer: NodeJS.Timeout | undefined
  const limit = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`${what} did not come in ${String(LIMIT_MS)} ms`))
    }, LIMIT_MS)
  })
  try {
    return await Promise.race([promise, limit])
  } finally {
    clearTimeout(timer)
  }
}

describe('childEnded', () => {
  const children: ChildProcess[] = []

  const start = (code: string, stdio: SpawnOptions['stdio'] = ['ignore', 'pipe', 'pipe', 'ipc']): ChildProcess => {
    const child = spawn(process.execPath, ['-e', code], { stdio, serialization: 'json' })
    children.push(child)
    return child
  }

  const up = (child: ChildProcess): Promise<void> =>
    within(
      new Promise<void>((resolve) => {
        child.once('message', () => {
          resolve()
        })
      }),
      'the message up',
    )

  afterEach(() => {
    for (const child of children.splice(0)) {
      if (child.exitCode === null && child.signalCode === null) {
        child.kill('SIGKILL')
      }
    }
  })

  it('ends with the signal after a kill and no disconnect', async () => {
    const child = start(KEEP_ALIVE)
    const ended = childEnded(child)
    await up(child)
    child.kill('SIGKILL')
    expect(await within(ended, 'the end')).toEqual<ChildEnd>({ code: null, signal: 'SIGKILL' })
  })

  it('ends with the signal after a disconnect and a kill', async () => {
    const child = start(KEEP_ALIVE)
    const ended = childEnded(child)
    await up(child)
    child.disconnect()
    child.kill('SIGKILL')
    expect(await within(ended, 'the end')).toEqual<ChildEnd>({ code: null, signal: 'SIGKILL' })
  })

  it('ends with the code 0 after a disconnect and a normal end', async () => {
    const child = start(EXIT_ON_DISCONNECT)
    const ended = childEnded(child)
    await up(child)
    child.disconnect()
    expect(await within(ended, 'the end')).toEqual<ChildEnd>({ code: 0, signal: null })
  })

  it('ends after a disconnect and a kill when stdout and stderr are ignored', async () => {
    const child = start(KEEP_ALIVE, ['ignore', 'ignore', 'ignore', 'ipc'])
    const ended = childEnded(child)
    await up(child)
    child.disconnect()
    child.kill('SIGKILL')
    expect(await within(ended, 'the end')).toEqual<ChildEnd>({ code: null, signal: 'SIGKILL' })
  })

  it('gives the last output line before the end', async () => {
    const child = start(WRITE_LAST)
    const ended = childEnded(child)
    let text = ''
    // A slow reader: the process ends while its last lines are still unread.
    child.stdout?.on('data', (chunk: Buffer) => {
      text += chunk.toString()
      child.stdout?.pause()
      setTimeout(() => child.stdout?.resume(), 20)
    })
    expect(await within(ended, 'the end')).toEqual<ChildEnd>({ code: 0, signal: null })
    expect(text.endsWith('\nlast\n')).toBe(true)
  })
})

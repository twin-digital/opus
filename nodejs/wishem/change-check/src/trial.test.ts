import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { PALETTE, png } from './test-world.js'
import { sentenceFor } from './trial-requests.js'
import { cli, makeWorld, OTHER, startRun, START_P, useTrialWorlds } from './trial-world.js'

useTrialWorlds()

const tries = (run: string): { request: string; try: number; pass: boolean; damage: boolean; replaced?: string[] }[] =>
  readFileSync(join(run, 'tries.jsonl'), 'utf8')
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line) as never)

describe('start', () => {
  it('shows request 1 only, and keeps a copy of the start pieces', async () => {
    const world = makeWorld()
    const result = await startRun(world)
    expect(result.code).toBe(0)
    expect(result.out).toContain('Request 1, try 1 of 3.')
    expect(result.out).toContain('TEXT-ONE')
    expect(result.out).not.toContain('TEXT-TWO')
    expect(existsSync(join(world.run, 'start', 'p.png'))).toBe(true)
    expect(existsSync(join(world.run, 'start', 'q.png'))).toBe(true)
  })

  it('shows the open request again on a second start and keeps the count of tries', async () => {
    const world = makeWorld()
    await startRun(world)
    world.save('p', OTHER)
    await cli(['done', world.run])
    const again = await startRun(world)
    expect(again.code).toBe(0)
    expect(again.out).toContain('Request 1, try 2 of 3.')
    expect((await cli(['status', world.run])).out).toContain('try 2 of 3')
  })

  it('refuses a second start for another project or request file', async () => {
    const world = makeWorld()
    await startRun(world)
    const other = makeWorld()
    const result = await cli(['start', world.run, '--project', other.project, '--requests', world.requests])
    expect(result.code).toBe(1)
    expect(result.err).toContain('another project')
  })

  it('refuses a request file inside the project', async () => {
    const world = makeWorld()
    const inside = join(world.project, 'requests.json')
    writeFileSync(inside, readFileSync(world.requests))
    const result = await cli(['start', world.run, '--project', world.project, '--requests', inside])
    expect(result.code).toBe(1)
    expect(result.err).toContain('outside the project and the run folder')
    expect(existsSync(world.run)).toBe(false)
  })

  it('refuses a request file inside the run folder', async () => {
    const world = makeWorld()
    mkdirSync(world.run)
    const inside = join(world.run, 'requests.json')
    writeFileSync(inside, readFileSync(world.requests))
    const result = await cli(['start', world.run, '--project', world.project, '--requests', inside])
    expect(result.code).toBe(1)
    expect(result.err).toContain('outside the project and the run folder')
  })

  it('refuses a run folder that is not empty and has no run', async () => {
    const world = makeWorld()
    mkdirSync(world.run)
    writeFileSync(join(world.run, 'other.txt'), 'x')
    const result = await startRun(world)
    expect(result.code).toBe(1)
    expect(result.err).toContain('is not empty')
  })

  it('starts in a run folder that holds only run.json and dispatch.md', async () => {
    const world = makeWorld()
    mkdirSync(world.run)
    writeFileSync(join(world.run, 'run.json'), '{}')
    writeFileSync(join(world.run, 'dispatch.md'), 'x')
    const result = await startRun(world)
    expect(result.code).toBe(0)
    expect(result.out).toContain('Request 1, try 1 of 3.')
    expect(readFileSync(join(world.run, 'dispatch.md'), 'utf8')).toBe('x')
  })

  it('refuses a request without a reference folder', async () => {
    const world = makeWorld()
    writeFileSync(
      world.requests,
      JSON.stringify({ requests: [{ text: 'x', rules: [{ rule: 'general' }], references: 'nowhere' }] }),
    )
    const result = await startRun(world)
    expect(result.code).toBe(1)
    expect(result.err).toContain('no reference folder')
  })
})

describe('start without --requests', () => {
  it('finds requests.json in the nearest folder above the run folder', async () => {
    const world = makeWorld()
    const found = join(dirname(world.run), 'requests.json')
    writeFileSync(
      found,
      readFileSync(world.requests, 'utf8').replaceAll('"references":"', `"references":"${dirname(world.requests)}/`),
    )
    const run = join(world.run, 'script')
    const result = await cli(['start', run, '--project', world.project])
    expect(result.err).toBe('')
    expect(result.out).toContain('TEXT-ONE')
    expect((await cli(['status', run])).code).toBe(0)
  })

  it('refuses when no folder above the run folder has requests.json', async () => {
    const world = makeWorld()
    const result = await cli(['start', world.run, '--project', world.project])
    expect(result.code).toBe(1)
    expect(result.err).toContain('no requests.json in a folder above the run folder')
    expect(existsSync(world.run)).toBe(false)
  })

  it('starts in a run folder that holds a refusal line of the designer guard', async () => {
    const world = makeWorld()
    mkdirSync(world.run)
    writeFileSync(join(world.run, 'designer-guard.log'), 'x\n')
    const result = await startRun(world)
    expect(result.code).toBe(0)
  })
})

describe('done', () => {
  it('passes at try 1 and shows the next request only', async () => {
    const world = makeWorld()
    await startRun(world)
    const result = await cli(['done', world.run])
    expect(result.code).toBe(0)
    expect(result.out).toContain('Request 1 passed at try 1.')
    expect(result.out).toContain('Request 2, try 1 of 3.')
    expect(result.out).toContain('TEXT-TWO')
    expect(result.out).not.toContain('TEXT-THREE')
    expect(tries(world.run).map((line) => [line.request, line.try, line.pass])).toEqual([['one', 1, true]])
  })

  it('passes at try 3 after two failed tries with one sentence each', async () => {
    const world = makeWorld()
    await startRun(world)
    world.save('p', OTHER)
    const first = await cli(['done', world.run])
    expect(first.out).toBe('The piece p is not as before.\nRequest 1, try 2 of 3.\n')
    const second = await cli(['done', world.run])
    expect(second.out).toContain('Request 1, try 3 of 3.')
    world.save('p', START_P)
    const third = await cli(['done', world.run])
    expect(third.out).toContain('Request 1 passed at try 3.')
    expect(tries(world.run).map((line) => [line.try, line.pass])).toEqual([
      [1, false],
      [2, false],
      [3, true],
    ])
  })

  it('puts the reference pieces in place after the third failed try and continues', async () => {
    const world = makeWorld()
    await startRun(world)
    world.save('p', OTHER)
    await cli(['done', world.run])
    await cli(['done', world.run])
    const third = await cli(['done', world.run])
    expect(third.code).toBe(0)
    expect(third.out).toContain('Request 1 failed after 3 tries.')
    expect(third.out).toContain('Request 2, try 1 of 3.')
    expect(third.out).not.toContain('TEXT-THREE')
    expect(readFileSync(join(world.assets, 'p.png'))).toEqual(Buffer.from(png(START_P)))
    const last = tries(world.run).at(-1)
    expect(last?.replaced).toEqual(['p'])
    expect(last?.pass).toBe(false)
    expect((await cli(['done', world.run])).out).toContain('Request 2 passed at try 1.')
  })

  it('reports a damaged piece with the sentence for damage', async () => {
    const world = makeWorld()
    await startRun(world)
    world.save('q', OTHER)
    const result = await cli(['done', world.run])
    expect(result.out).toBe('Another piece also changed.\nRequest 1, try 2 of 3.\n')
    expect(tries(world.run)[0]?.damage).toBe(true)
  })

  it('counts a failed play test as a failed try', async () => {
    const world = makeWorld()
    await startRun(world)
    writeFileSync(join(world.project, 'fail-tests'), '')
    const result = await cli(['done', world.run])
    expect(result.out).toBe('A check failed.\nRequest 1, try 2 of 3.\n')
    expect(tries(world.run)[0]?.pass).toBe(false)
  })

  it('stops with a message and counts no try when the play tests cannot run', async () => {
    const world = makeWorld()
    await cli([
      'start',
      world.run,
      '--project',
      world.project,
      '--requests',
      world.requests,
      '--wishem',
      '/nonexistent/wishem',
      '--driver',
      world.driver,
    ])
    const result = await cli(['done', world.run])
    expect(result.code).toBe(1)
    expect(result.err).toContain('play tests cannot run')
    expect(existsSync(join(world.run, 'tries.jsonl'))).toBe(false)
    expect((await cli(['status', world.run])).out).toContain('try 1 of 3')
  })

  it('refuses done after the last request', async () => {
    const world = makeWorld()
    await startRun(world)
    for (let index = 0; index < 3; index++) {
      await cli(['done', world.run])
    }
    const result = await cli(['done', world.run])
    expect(result.code).toBe(1)
    expect(result.err).toContain('no request is left')
    expect((await cli(['status', world.run])).out).toContain('No request is left.')
    expect(tries(world.run)).toHaveLength(3)
  })

  it('refuses a request file that changed after start', async () => {
    const world = makeWorld()
    await startRun(world)
    writeFileSync(world.requests, readFileSync(world.requests, 'utf8').replace('TEXT-TWO', 'TEXT-2'))
    const result = await cli(['done', world.run])
    expect(result.code).toBe(1)
    expect(result.err).toContain('changed after start')
  })
})

const WRITER = `
const { writeFileSync } = require('node:fs')
let count = Number(process.argv[2])
const file = process.argv[1]
const timer = setInterval(() => {
  writeFileSync(file, 'x'.repeat(count++ % 50 + 1))
  if (count > Number(process.argv[3])) clearInterval(timer)
}, 40)
`

const startWriter = (file: string, writes: number) => {
  const child = spawn(process.execPath, ['-e', WRITER, file, '0', String(writes)], { stdio: 'ignore' })
  const ended = new Promise<void>((finish) => {
    child.once('exit', () => {
      finish()
    })
  })
  return { child, ended }
}

const waitForFile = (file: string) =>
  vi.waitFor(
    () => {
      expect(existsSync(file)).toBe(true)
    },
    { timeout: 5000, interval: 20 },
  )

describe('done while the workbench writes', () => {
  it('counts no try while a file of the pictures still changes', async () => {
    const world = makeWorld()
    await startRun(world)
    const writer = startWriter(join(world.assets, 'w.txt'), 100_000)
    try {
      await waitForFile(join(world.assets, 'w.txt'))
      const result = await cli(['done', world.run], { quietMs: 400, quietLimitMs: 1500 })
      expect(result.code).toBe(2)
      expect(result.out).toContain('No try is counted')
      expect(existsSync(join(world.run, 'tries.jsonl'))).toBe(false)
    } finally {
      writer.child.kill('SIGKILL')
      await writer.ended
    }
    expect((await cli(['status', world.run])).out).toContain('try 1 of 3')
  })

  it('counts no try while a workbench task works', async () => {
    const world = makeWorld()
    await startRun(world)
    writeFileSync(join(world.project, 'driver-task-working'), '')
    const result = await cli(['done', world.run], { quietMs: 300, quietLimitMs: 900 })
    expect(result.code).toBe(2)
    expect(result.out).toContain('No try is counted')
    expect(existsSync(join(world.run, 'tries.jsonl'))).toBe(false)
  })

  it('waits for the end of the writes and then counts the try', async () => {
    const world = makeWorld()
    await startRun(world)
    const writer = startWriter(join(world.assets, 'w.txt'), 25)
    try {
      await waitForFile(join(world.assets, 'w.txt'))
      const result = await cli(['done', world.run], { quietMs: 300, quietLimitMs: 15_000 })
      expect(result.code).toBe(0)
      expect(result.out).toContain('Request 1 passed at try 1.')
    } finally {
      writer.child.kill('SIGKILL')
      await writer.ended
    }
  })
})

describe('status', () => {
  it('shows the request, the try, and the limits that are left, and no later request', async () => {
    const world = makeWorld()
    let now = 1_000_000
    const clock = { now: () => now, sleep: () => Promise.resolve() }
    await startRun(world, { clock })
    mkdirSync(join(world.project, '.wishem', 'driver'), { recursive: true })
    writeFileSync(join(world.project, '.wishem', 'driver', 'wishes.jsonl'), '{"a":1}\n{"a":2}\n')
    now += 10 * 60_000
    const result = await cli(['status', world.run], { clock })
    expect(result.out).toBe('Request 1, try 1 of 3.\nMinutes left: 140. Wishes left: 38.\n')
  })

  it('counts one wish when the driver logged several replies for it', async () => {
    const world = makeWorld()
    const clock = { now: () => 1_000_000, sleep: () => Promise.resolve() }
    await startRun(world, { clock })
    mkdirSync(join(world.project, '.wishem', 'driver'), { recursive: true })
    const line = (wishAt: string) => JSON.stringify({ wishAt, text: 't' })
    writeFileSync(
      join(world.project, '.wishem', 'driver', 'wishes.jsonl'),
      [line('a'), line('a'), line('a'), line('b'), line('b')].join('\n') + '\n',
    )
    const result = await cli(['status', world.run], { clock })
    expect(result.out).toBe('Request 1, try 1 of 3.\nMinutes left: 150. Wishes left: 38.\n')
  })

  it('refuses a folder that is not a run', async () => {
    const world = makeWorld()
    const result = await cli(['status', world.root])
    expect(result.code).toBe(1)
    expect(result.err).toContain('not a run folder')
  })
})

describe('usage', () => {
  it('prints the usage for an unknown command', async () => {
    const result = await cli(['jump', '/x'])
    expect(result.code).toBe(1)
    expect(result.err).toContain('usage:')
  })
})

const sha = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex')

const NEWP = ['tt', 'oo']

const useRequests = (world: ReturnType<typeof makeWorld>, requests: object[]) => {
  writeFileSync(join(world.root, 'outside', 'ref-1', 'p.png'), png(NEWP))
  writeFileSync(world.requests, JSON.stringify({ requests }))
}

const general = (named: string) => ({ rule: 'general', palette: PALETTE, named: [named] })

describe('the pieces before each request', () => {
  const two = [
    { text: 'A', references: 'ref-1', rules: [general('p')] },
    { text: 'B', references: 'ref-2', rules: [general('q')] },
  ]

  it('holds the pieces after a passed request as the before pieces of the next one', async () => {
    const world = makeWorld()
    useRequests(world, two)
    await startRun(world)
    world.save('p', NEWP)
    expect((await cli(['done', world.run])).out).toContain('Request 1 passed')
    expect((await cli(['done', world.run])).out).toContain('Request 2 passed')
  })

  it('fails the next request when a piece that it does not name changed after the pass', async () => {
    const world = makeWorld()
    useRequests(world, two)
    await startRun(world)
    world.save('p', NEWP)
    await cli(['done', world.run])
    world.save('p', OTHER)
    const result = await cli(['done', world.run])
    expect(result.out).toContain('Request 2, try 2 of 3.')
    expect(tries(world.run).at(-1)?.damage).toBe(true)
  })

  it('holds the reference pieces as the before pieces after a replacement', async () => {
    const world = makeWorld()
    useRequests(world, [
      { text: 'A', references: 'ref-1', rules: [{ rule: 'equals', piece: 'p', state: 'start' }] },
      two[1],
    ])
    await startRun(world)
    world.save('p', OTHER)
    for (let index = 0; index < 3; index++) {
      await cli(['done', world.run])
    }
    expect((await cli(['done', world.run])).out).toContain('Request 2 passed')
  })
})

describe('the log line of a replacement', () => {
  it('holds the hashes of the try, and the hashes after the replacement in another field', async () => {
    const world = makeWorld()
    useRequests(world, [{ text: 'A', references: 'ref-1', rules: [{ rule: 'equals', piece: 'p', state: 'start' }] }])
    await startRun(world)
    world.save('p', OTHER)
    for (let index = 0; index < 3; index++) {
      await cli(['done', world.run])
    }
    const last = tries(world.run).at(-1) as unknown as { pieces: { p: string }; afterReplacement: { p: string } }
    expect(last.pieces.p).toBe(sha(png(OTHER)))
    expect(last.afterReplacement.p).toBe(sha(png(NEWP)))
  })
})

describe('done and the state of the driver', () => {
  it('waits while the agent is busy, then counts the try', async () => {
    const world = makeWorld()
    await startRun(world)
    writeFileSync(join(world.project, 'driver-busy'), '6')
    const result = await cli(['done', world.run], { quietMs: 40, quietLimitMs: 6000, pollMs: 20 })
    expect(result.out).toContain('Request 1 passed at try 1.')
    expect(readFileSync(join(world.project, 'driver-busy'), 'utf8')).toBe('0')
  })

  it('waits while a row is saving, then counts the try', async () => {
    const world = makeWorld()
    await startRun(world)
    writeFileSync(join(world.project, 'driver-saving'), '6')
    const result = await cli(['done', world.run], { quietMs: 40, quietLimitMs: 6000, pollMs: 20 })
    expect(result.out).toContain('Request 1 passed at try 1.')
    expect(readFileSync(join(world.project, 'driver-saving'), 'utf8')).toBe('0')
  })

  it('ends with exit code 2 and counts no try when the agent stays busy past the limit', async () => {
    const world = makeWorld()
    await startRun(world)
    writeFileSync(join(world.project, 'driver-always-busy'), '')
    const result = await cli(['done', world.run], { quietMs: 40, quietLimitMs: 800, pollMs: 20 })
    expect(result.code).toBe(2)
    expect(result.out).toContain('the agent is busy')
    expect(existsSync(join(world.run, 'tries.jsonl'))).toBe(false)
    expect((await cli(['status', world.run])).out).toContain('try 1 of 3')
  })

  it('ends with exit code 2 and counts no try when the state fails', async () => {
    const world = makeWorld()
    await startRun(world)
    writeFileSync(join(world.project, 'driver-fail'), '')
    const result = await cli(['done', world.run])
    expect(result.code).toBe(2)
    expect(result.out).toContain('cannot be read (state: no open session)')
    expect(existsSync(join(world.run, 'tries.jsonl'))).toBe(false)
    expect((await cli(['status', world.run])).out).toContain('try 1 of 3')
  })
})

describe('sentenceFor', () => {
  const file = {
    sha: '',
    limits: { minutes: 1, wishes: 1 },
    requests: [],
    sentences: { default: 'DEFAULT', damage: 'DAMAGE' },
  }
  const request = {
    id: 'r',
    text: '',
    references: '',
    rules: [],
    sentences: { 'k-gone': 'GONE.', 'k-outline': 'OUTLINE.' },
  }

  it('gives only the sentences of the keys that apply', () => {
    expect(sentenceFor(request, file, ['k-gone'], false)).toBe('GONE.')
    expect(sentenceFor(request, file, ['k-outline'], false)).toBe('OUTLINE.')
    expect(sentenceFor(request, file, ['k-gone', 'k-outline'], false)).toBe('GONE. OUTLINE.')
  })

  it('gives the sentence for damage alone, and the default for an unknown key', () => {
    expect(sentenceFor(request, file, ['k-gone'], true)).toBe('DAMAGE')
    expect(sentenceFor(request, file, ['other'], false)).toBe('DEFAULT')
  })
})

describe('the sentence of a clear-area failure', () => {
  const setup = async (rows: string[]) => {
    const world = makeWorld()
    writeFileSync(
      world.requests,
      JSON.stringify({
        sentences: { default: 'DEFAULT' },
        requests: [
          {
            id: 'one',
            text: 'TEXT-ONE',
            references: 'ref-1',
            sentences: { 'clear-area-gone': 'GONE.', 'clear-area-outline': 'OUTLINE.' },
            rules: [{ rule: 'clear-area', piece: 'p', areas: [{ x: 0, y: 0, w: 1, h: 1 }], join: 1, ink: '#222222' }],
          },
        ],
      }),
    )
    await startRun(world)
    world.save('p', rows)
    return (await cli(['done', world.run])).out
  }

  it('says the part is not gone when the area is not clear', async () => {
    expect(await setup(['tt', 'tt'])).toBe('GONE.\nRequest 1, try 2 of 3.\n')
  })

  it('says the outline is not closed when the edge has not the ink color', async () => {
    expect(await setup(['.t', 'tt'])).toBe('OUTLINE.\nRequest 1, try 2 of 3.\n')
  })
})

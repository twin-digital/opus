import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { createHub } from '../hub.js'
import type { ModelSubsystem } from '../types.js'
import { createChannelPair } from './channel.js'
import type { Channel } from './channel.js'
import { examples, malformedPatches, patchExamples } from './examples.js'
import { parseClientMessage, parseHubMessage } from './messages.js'
import { openLink } from './open-link.js'
import { applyPatch, PatchError } from './patch.js'
import { serveLink } from './serve-link.js'

const document = readFileSync(new URL('../../LINK.md', import.meta.url), 'utf8')

const blocksOf = (text: string) =>
  [...text.matchAll(/```json\n([\s\S]*?)```/g)].map((match) => JSON.parse(match[1]) as unknown)

// The JSON text also holds the order of the keys.
const textsOf = (values: readonly unknown[]) => values.map((value) => JSON.stringify(value))

const sections = document.split(/^(?=## )/m)
const patchSection = sections.filter((section) => section.startsWith('## A patch\n')).join('')
const jsonBlocks = blocksOf(sections.filter((section) => !section.startsWith('## A patch\n')).join(''))
const patchBlocks = blocksOf(patchSection) as { name: string; before: unknown; patch: unknown; after?: unknown }[]

const counter: ModelSubsystem<{ count: number }> = {
  id: 'counter',
  inputs: ['counter/add'],
  initial: { count: 0 },
  apply: (part, input) => ({ count: part.count + (input.payload as { by: number }).by }),
}

describe('the examples', () => {
  it.each(Object.entries(examples))('the example %s is a message that a reader accepts', (_name, message) => {
    const text = JSON.stringify(message)
    const parsed = ['hello', 'submit'].includes(message.t) ? parseClientMessage(text) : parseHubMessage(text)
    expect(parsed).toEqual({ kind: 'message', message })
  })
})

describe('LINK.md', () => {
  it('has only JSON blocks that equal an example', () => {
    expect(jsonBlocks.length).toBeGreaterThan(0)
    for (const block of jsonBlocks) {
      expect(textsOf(Object.values(examples))).toContain(JSON.stringify(block))
    }
  })

  it('shows each example', () => {
    for (const [name, example] of Object.entries(examples)) {
      expect(textsOf(jsonBlocks), `The example ${name} is not in LINK.md.`).toContain(JSON.stringify(example))
    }
  })
})

describe('the section A patch of LINK.md', () => {
  const all = [...patchExamples, ...malformedPatches]

  it('has only JSON blocks that equal a patch example', () => {
    expect(patchBlocks.length).toBeGreaterThan(0)
    for (const block of patchBlocks) {
      expect(textsOf(all)).toContain(JSON.stringify(block))
    }
  })

  it('shows each patch example', () => {
    for (const example of all) {
      expect(textsOf(patchBlocks), `The example "${example.name}" is not in LINK.md.`).toContain(
        JSON.stringify(example),
      )
    }
  })

  it('The examples of a patch', () => {
    const good = patchBlocks.filter((block) => 'after' in block)
    expect(good).toHaveLength(patchExamples.length)
    for (const { name, before, patch, after } of good) {
      expect(JSON.stringify(applyPatch(before, patch)), name).toBe(JSON.stringify(after))
    }
  })

  it('A malformed example', () => {
    const bad = patchBlocks.filter((block) => !('after' in block))
    expect(bad).toHaveLength(malformedPatches.length)
    for (const { name, before, patch } of bad) {
      const text = JSON.stringify(before)
      expect(() => applyPatch(before, patch), name).toThrow(PatchError)
      expect(JSON.stringify(before), name).toBe(text)
    }
  })

  it('shows each key of a patch', () => {
    const shown = new Set(patchExamples.flatMap((example) => JSON.stringify(example.patch).match(/"[ndps]":/g)))
    expect([...shown].sort()).toEqual(['"d":', '"n":', '"p":', '"s":'])
  })
})

describe('a real link', () => {
  it('puts the example messages on the channel', async () => {
    const hub = createHub({ subsystems: [counter] })
    hub.start()
    const early = hub.attach({ id: 'early', kind: 'input' })
    await early.submit({ type: 'counter/add', payload: { by: 1 } })
    await early.submit({ type: 'counter/add', payload: { by: 2 } })
    await early.submit({ type: 'counter/add', payload: { by: 3 } })
    early.close()

    const [client, server] = createChannelPair()
    const seen: unknown[] = []
    const tapped: Channel = {
      ...server,
      send: (text) => {
        seen.push(JSON.parse(text))
        server.send(text)
      },
      onMessage: (listener) => {
        server.onMessage((text) => {
          seen.push(JSON.parse(text))
          listener(text)
        })
      },
    }
    serveLink(hub, tapped)

    const link = await openLink(client, [
      { id: 'page', kind: 'output' },
      { id: 'page-controls', kind: 'input' },
    ])
    const result = await link.ports['page-controls'].submit({ type: 'counter/add', payload: { by: 2 } })

    expect(result).toEqual({ ok: true, seq: 4 })
    expect(seen).toEqual([examples.hello, examples.welcome, examples.submit, examples.appliedPatch, examples.result])
  })
})

describe('a rewind on a real link', () => {
  const play = async (messages: unknown[]) => {
    const hub = createHub({ subsystems: [counter] })
    hub.start()
    const [client, server] = createChannelPair()
    serveLink(hub, server)
    const seen: Record<string, unknown>[] = []
    client.onMessage((text) => seen.push(JSON.parse(text) as Record<string, unknown>))
    for (const message of messages) {
      client.send(JSON.stringify(message))
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
    return seen
  }

  const add = (request: number) => ({
    t: 'submit',
    request,
    subsystem: 'page-controls',
    input: { type: 'counter/add', payload: { by: 2 } },
  })

  it('puts the rewind messages on the channel', async () => {
    const seen = await play([
      examples.hello,
      add(1),
      add(2),
      add(3),
      add(4),
      examples.rewind,
      { ...examples.rewind, request: 6, input: { type: 'hub/rewind', payload: { seq: 9 } } },
    ])

    const applied = ['applied', 'result']
    expect(seen.map((message) => message.t)).toEqual([
      'welcome',
      ...applied,
      ...applied,
      ...applied,
      ...applied,
      ...applied,
      'result',
    ])
    expect(seen.slice(-3)).toEqual([
      examples.rewound,
      examples.rewindResult,
      {
        ...examples.rewindRejected,
        result: {
          ...examples.rewindRejected.result,
          problems: [{ message: expect.any(String) as string, path: ['payload', 'seq'] }],
        },
      },
    ])
  })

  it('refuses the ID hub', async () => {
    const seen = await play([{ ...examples.hello, subsystems: [{ id: 'hub', kind: 'input' }] }])
    expect(seen).toEqual([examples.refusedHub])
  })
})

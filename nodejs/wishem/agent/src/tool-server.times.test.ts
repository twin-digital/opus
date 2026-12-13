import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { connect, sampleProductModel, startFixture, wishemPath } from './test-support.js'
import type { Fixture } from './test-support.js'
import { newWishId } from './wish-id.js'

const failure = vi.hoisted(() => ({ checkFails: false }))

vi.mock('./check/checker.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./check/checker.js')>()
  return {
    ...actual,
    createCodeChecker: (...args: Parameters<typeof actual.createCodeChecker>) => {
      const checker = actual.createCodeChecker(...args)
      return {
        ...checker,
        checkCode: (...checkArgs: Parameters<typeof checker.checkCode>) =>
          failure.checkFails ? Promise.reject(new Error('the check failed')) : checker.checkCode(...checkArgs),
      }
    },
  }
})

let fixture: Fixture | undefined

afterEach(async () => {
  failure.checkFails = false
  await fixture?.stop()
  fixture = undefined
})

const start = async () => {
  const scripts = wishemPath('sample-product/scripts')
  const code = await readFile(join(scripts, 'Count.ts'), 'utf8')
  const sidecar = await readFile(join(scripts, 'Count.script.json'), 'utf8')
  fixture = await startFixture({
    product: await sampleProductModel(),
    folders: { product: { scripts } },
    code: { 'product-code': { 'scripts/Count.ts': code, 'scripts/Count.script.json': sidecar } },
  })
  return { code, server: fixture.server }
}

describe('the rows of the calls of a session', () => {
  it('gives a row for readScript and then for writeScript, with the check time of the write', async () => {
    const { code, server } = await start()
    const session = server.openSession(newWishId())
    const connection = await connect(session)
    try {
      await connection.client.callTool({ name: 'readScript', arguments: { target: 'product', name: 'Count' } })
      const written = await connection.client.callTool({
        name: 'writeScript',
        arguments: { target: 'product', name: 'Count', code: code.replace('count + 1', 'count + 10') },
      })
      expect(written.isError).not.toBe(true)
      const { rows, dropped } = session.calls()
      expect(dropped).toBe(0)
      expect(rows.map((row) => [row.tool, row.ok])).toEqual([
        ['readScript', true],
        ['writeScript', true],
      ])
      expect(rows[0]?.checkMs).toBe(0)
      expect(rows[1]?.checkMs).toBeGreaterThan(0)
      expect(rows[1]?.checkMs).toBeLessThanOrEqual(rows[1]?.ms ?? 0)
      expect(rows[1]?.start).toBeGreaterThanOrEqual((rows[0]?.start ?? 0) + (rows[0]?.ms ?? 0))
    } finally {
      await connection.close()
    }
  }, 60_000)

  it('gives 15 code bytes for a read of the code with a two-byte character', async () => {
    const scripts = wishemPath('sample-product/scripts')
    const sidecar = await readFile(join(scripts, 'Count.script.json'), 'utf8')
    fixture = await startFixture({
      product: await sampleProductModel(),
      folders: { product: { scripts } },
      code: { 'product-code': { 'scripts/Count.ts': "const a = 'é'\n", 'scripts/Count.script.json': sidecar } },
    })
    const session = fixture.server.openSession(newWishId())
    const connection = await connect(session)
    try {
      await connection.client.callTool({ name: 'readScript', arguments: { target: 'product', name: 'Count' } })
      expect(session.calls().rows[0]?.codeBytes).toBe(Buffer.byteLength("const a = 'é'\n", 'utf8'))
    } finally {
      await connection.close()
    }
  }, 60_000)

  it('gives no code bytes for a refused read and for a write', async () => {
    const { code, server } = await start()
    const session = server.openSession(newWishId())
    const connection = await connect(session)
    try {
      await connection.client.callTool({ name: 'readScript', arguments: { target: 'product', name: 'Nope' } })
      const wrote = await connection.client.callTool({
        name: 'writeScript',
        arguments: { target: 'product', name: 'Count', code: code.replace('count + 1', 'count + 2') },
      })
      expect(wrote.isError).not.toBe(true)
      const { rows } = session.calls()
      expect(rows.map((row) => [row.tool, row.ok])).toEqual([
        ['readScript', false],
        ['writeScript', true],
      ])
      expect(rows[0]).not.toHaveProperty('codeBytes')
      expect(rows[1]).not.toHaveProperty('codeBytes')
    } finally {
      await connection.close()
    }
  }, 60_000)

  it('gives an error row with the check time for a write that the check refuses', async () => {
    const { server } = await start()
    const session = server.openSession(newWishId())
    const connection = await connect(session)
    try {
      const refused = await connection.client.callTool({
        name: 'writeScript',
        arguments: { target: 'product', name: 'Count', code: 'const x: number = "a"\nexport default {}\n' },
      })
      expect(refused.isError).toBe(true)
      const { rows } = session.calls()
      expect(rows).toHaveLength(1)
      expect(rows[0]).toMatchObject({ tool: 'writeScript', ok: false })
      expect(rows[0]?.checkMs).toBeGreaterThan(0)
    } finally {
      await connection.close()
    }
  }, 60_000)

  it('gives no row for a call whose arguments fail the schema', async () => {
    const { server } = await start()
    const session = server.openSession(newWishId())
    const connection = await connect(session)
    try {
      await connection.client
        .callTool({ name: 'readScript', arguments: { target: 'product', name: 42 } })
        .catch(() => undefined)
      expect(session.calls()).toEqual({ rows: [], dropped: 0 })
    } finally {
      await connection.close()
    }
  }, 60_000)

  it('counts the check of a checkScript call in its row', async () => {
    const { code, server } = await start()
    const session = server.openSession(newWishId())
    const connection = await connect(session)
    try {
      await connection.client.callTool({
        name: 'checkScript',
        arguments: { target: 'product', name: 'Count', code },
      })
      const row = session.calls().rows[0]
      expect(row).toMatchObject({ tool: 'checkScript', ok: true })
      expect(row.checkMs).toBeGreaterThan(0)
    } finally {
      await connection.close()
    }
  }, 60_000)

  it('gives an error row for a call that throws', async () => {
    const { code, server } = await start()
    const session = server.openSession(newWishId())
    const connection = await connect(session)
    try {
      failure.checkFails = true
      const result = await connection.client
        .callTool({ name: 'checkScript', arguments: { target: 'product', name: 'Count', code } })
        .catch(() => undefined)
      expect(result === undefined || result.isError === true).toBe(true)
      const { rows } = session.calls()
      expect(rows).toHaveLength(1)
      expect(rows[0]).toMatchObject({ tool: 'checkScript', ok: false })
    } finally {
      await connection.close()
    }
  }, 60_000)
})

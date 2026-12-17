import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { createConnection, createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Socket } from 'node:net'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TOOL_NAMES } from './mcp.js'
import { connect, portOf, sampleProductModel, startFixture, wishemPath } from './test-support.js'
import type { Fixture } from './test-support.js'
import { WishSessionError } from './tool-server.js'
import { newWishId } from './wish-id.js'

let fixture: Fixture

beforeEach(async () => {
  fixture = await startFixture()
})

afterEach(async () => {
  await fixture.stop()
})

const tryConnect = (host: string, port: number): Promise<'connected' | 'refused'> =>
  new Promise((resolve) => {
    const socket: Socket = createConnection({ host, port })
    socket.once('connect', () => {
      socket.destroy()
      resolve('connected')
    })
    socket.once('error', () => {
      socket.destroy()
      resolve('refused')
    })
  })

describe('the address', () => {
  it('has the form http://127.0.0.1:<port>/mcp with a port that the system selected', () => {
    expect(fixture.server.url).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/mcp$/)
    expect(portOf(fixture.server.url)).toBeGreaterThan(0)
  })

  it('listens on 127.0.0.1 only', async () => {
    const port = portOf(fixture.server.url)
    expect(await tryConnect('127.0.0.1', port)).toBe('connected')
    expect(await tryConnect('127.0.0.2', port)).toBe('refused')
    expect(await tryConnect('::1', port)).toBe('refused')
  })
})

describe('tools/list', () => {
  it('names the tools, with their annotations', async () => {
    const connection = await connect(fixture.server.openSession(newWishId()))
    try {
      const { tools } = await connection.client.listTools()
      const names = [
        'guide',
        'query',
        'readScript',
        'readView',
        'checkScript',
        'checkView',
        'writeScript',
        'writeView',
        'editScript',
        'editView',
        'removeScript',
        'removeView',
        'readInputMap',
        'checkInputMap',
        'writeInputMap',
        'addComponentType',
        'addStageType',
        'deriveStageType',
        'removeComponentType',
        'addField',
        'removeField',
        'addEntity',
        'removeEntity',
        'duplicateEntity',
        'addComponent',
        'removeComponent',
        'setField',
        'clearField',
        'setEnabled',
        'setEntityName',
        'putImage',
        'addAsset',
        'setAssetName',
        'removeAsset',
        'readPipeline',
        'addImageAsset',
        'setResult',
        'addStage',
        'removeStage',
        'moveStage',
        'setStage',
        'runStage',
        'stopStage',
        'selectOutput',
        'keepOutput',
        'setReferences',
        'listPipelineStates',
        'restorePipelineState',
        'removePictures',
        'collectGarbage',
        'promotePicture',
        'addPackage',
        'removePackage',
        'playTest',
        'keepPlayTest',
        'listPlayTests',
        'readPlayTest',
        'removePlayTest',
        'runPlayTests',
        'readGame',
        'listProjectFiles',
        'readProjectFile',
        'reply',
      ]
      expect(tools.map((tool) => tool.name)).toEqual(names)
      expect(TOOL_NAMES).toEqual(names)
      const schemaOf = (name: string) => tools.find((tool) => tool.name === name)?.inputSchema
      expect(Object.keys(schemaOf('listProjectFiles')?.properties ?? {})).toEqual(['folder'])
      expect(schemaOf('listProjectFiles')?.required ?? []).toEqual([])
      expect(Object.keys(schemaOf('readProjectFile')?.properties ?? {})).toEqual(['path'])
      expect(schemaOf('readProjectFile')?.required).toEqual(['path'])
      expect(schemaOf('runStage')?.required).toEqual(['asset'])
      expect(schemaOf('stopStage')?.required).toEqual(['asset'])
      expect(schemaOf('keepOutput')?.required).toEqual(['asset', 'stage'])
      expect(schemaOf('setReferences')?.required).toEqual(['asset', 'stage', 'references'])
      expect(schemaOf('restorePipelineState')?.required).toEqual(['asset', 'state'])
      expect(schemaOf('collectGarbage')?.required ?? []).toEqual([])
      expect(Object.keys(schemaOf('readPipeline')?.properties ?? {})).toEqual(['asset', 'wait', 'timeout'])
      for (const tool of tools) {
        const reads =
          names.indexOf(tool.name) < 6 ||
          [
            'readPipeline',
            'listPipelineStates',
            'readInputMap',
            'checkInputMap',
            'playTest',
            'listPlayTests',
            'readPlayTest',
            'runPlayTests',
            'readGame',
            'listProjectFiles',
            'readProjectFile',
            'reply',
          ].includes(tool.name)
        const removes = tool.name.startsWith('remove') || tool.name === 'collectGarbage'
        const writes = ['writeScript', 'writeView', 'writeInputMap']
        expect(tool.annotations?.readOnlyHint === true).toBe(reads)
        expect(tool.annotations?.destructiveHint).toBe(reads ? undefined : removes)
        expect(tool.annotations?.idempotentHint === true).toBe(
          [
            ...writes,
            'setField',
            'clearField',
            'setEnabled',
            'setEntityName',
            'putImage',
            'setStage',
            'selectOutput',
            'setResult',
            'setReferences',
          ].includes(tool.name),
        )
      }
    } finally {
      await connection.close()
    }
  })
})

describe('the descriptions of the asset-list tools', () => {
  it('name the asset-list field in addField, addComponentType, and removeAsset', async () => {
    const connection = await connect(fixture.server.openSession(newWishId()))
    try {
      const { tools } = await connection.client.listTools()
      const description = (name: string) => tools.find((tool) => tool.name === name)?.description ?? ''
      expect(description('addField')).toContain('asset-list')
      expect(description('addComponentType')).toContain('asset-list')
      expect(description('removeAsset')).toMatch(/item of a list/)
      expect(description('removeAsset')).toMatch(/candidate of an item/)
      expect(description('addField')).toContain('image-list')
      expect(JSON.stringify(tools.find((tool) => tool.name === 'setField')?.inputSchema)).toContain('candidate')
      expect(JSON.stringify(tools.find((tool) => tool.name === 'setField')?.inputSchema)).toContain('asset IDs')
      expect(JSON.stringify(tools.find((tool) => tool.name === 'addField')?.inputSchema)).toContain('asset-list')
    } finally {
      await connection.close()
    }
  })
})

describe('the descriptions of requires', () => {
  it('give the prop name of a label in addField and addComponentType', async () => {
    const connection = await connect(fixture.server.openSession(newWishId()))
    try {
      const { tools } = await connection.client.listTools()
      for (const name of ['addField', 'addComponentType']) {
        expect(tools.find((tool) => tool.name === name)?.description ?? '', name).toContain(
          'tileSize matches Tile size',
        )
      }
    } finally {
      await connection.close()
    }
  })
})

describe('the argument clear of removeAsset', () => {
  it('A clear that is not a boolean', async () => {
    const connection = await connect(fixture.server.openSession(newWishId()))
    try {
      const before = fixture.hub.record().length
      const result = await connection.client.callTool({
        name: 'removeAsset',
        arguments: { target: 'product', asset: 'a_dddddddd-1111-4111-8111-dddddddddddd', clear: 'yes' },
      })
      expect(result.isError).toBe(true)
      expect(JSON.stringify(result.content)).toContain('clear')
      expect(fixture.hub.record()).toHaveLength(before)
    } finally {
      await connection.close()
    }
  })

  it('The description names clear', async () => {
    const connection = await connect(fixture.server.openSession(newWishId()))
    try {
      const { tools } = await connection.client.listTools()
      const tool = tools.find((candidate) => candidate.name === 'removeAsset')
      expect(tool?.description).toContain('clear: true')
      const schema = tool?.inputSchema as { properties: Record<string, { type?: string }>; required?: string[] }
      expect(schema.properties.clear.type).toBe('boolean')
      expect(schema.required ?? []).not.toContain('clear')
    } finally {
      await connection.close()
    }
  })
})

describe('the tool setAssetName', () => {
  it('The list has it, its description says that an empty name clears the name, and asset and name are required', async () => {
    const connection = await connect(fixture.server.openSession(newWishId()))
    try {
      const { tools } = await connection.client.listTools()
      const tool = tools.find((candidate) => candidate.name === 'setAssetName')
      expect(tool).toBeDefined()
      expect(tool?.description).toContain('An empty name clears the name.')
      const schema = tool?.inputSchema as { required?: string[] }
      expect(schema.required).toEqual(expect.arrayContaining(['asset', 'name']))
    } finally {
      await connection.close()
    }
  })
})

describe('putImage through the transport', () => {
  it('calls the byte storage of the option, and sends no input of the wish', async () => {
    await fixture.stop()
    const puts: string[] = []
    const entry = { mediaType: 'image/png', size: 1, width: 2, height: 2 }
    fixture = await startFixture({
      product: { assets: [], definitions: [], entities: [] },
      bytes: {
        product: {
          fileOf: () => undefined,
          read: () => Promise.resolve(undefined),
          put: (_data, options) => {
            puts.push(options?.name ?? '')
            return Promise.resolve({ ok: true, hash: `sha256-${'0'.repeat(64)}`, entry })
          },
        },
      },
    })
    const before = fixture.hub.record().length
    const connection = await connect(fixture.server.openSession(newWishId()))
    try {
      const pixels = { palette: { a: '#fff' }, rows: ['a'] }
      const ok = await connection.client.callTool({
        name: 'putImage',
        arguments: { target: 'product', name: 'dot', pixels },
      })
      expect(ok.isError).not.toBe(true)
      expect(ok.structuredContent).toEqual({
        ok: true,
        hash: `sha256-${'0'.repeat(64)}`,
        mediaType: 'image/png',
        size: 1,
        width: 2,
        height: 2,
      })
      const none = await connection.client.callTool({ name: 'putImage', arguments: { target: 'workbench', pixels } })
      expect(none.isError).toBe(true)
      expect(JSON.stringify(none.content)).toContain('The workbench has no byte storage.')
      expect(puts).toEqual(['dot'])
      expect(fixture.hub.record()).toHaveLength(before)
    } finally {
      await connection.close()
    }
  })
})

describe('writeScript through a session', () => {
  it('sends one input of the code part with the wish ID as the source', async () => {
    await fixture.stop()
    const scripts = wishemPath('sample-product/scripts')
    const code = await readFile(join(scripts, 'Count.ts'), 'utf8')
    const sidecar = await readFile(join(scripts, 'Count.script.json'), 'utf8')
    fixture = await startFixture({
      product: await sampleProductModel(),
      folders: { product: { scripts } },
      code: { 'product-code': { 'scripts/Count.ts': code, 'scripts/Count.script.json': sidecar } },
    })
    const wish = 'wish-3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73'
    const connection = await connect(fixture.server.openSession(wish))
    try {
      const next = code.replace('count + 1', 'count + 10')
      const result = await connection.client.callTool({
        name: 'writeScript',
        arguments: { target: 'product', name: 'Count', code: next },
      })
      expect(result.isError).not.toBe(true)
      expect(result.structuredContent).toMatchObject({
        ok: true,
        files: ['scripts/Count.ts'],
      })
      expect(fixture.hub.record().map((input) => [input.type, input.source])).toEqual([
        ['product-code/set-files', wish],
      ])
      expect((fixture.hub.read()['product-code'] as Record<string, string>)['scripts/Count.ts']).toBe(next)
    } finally {
      await connection.close()
    }
  }, 60_000)
})

describe('readScript through a session', () => {
  it('gives the code of the part, and changedBy wish after a write of the wish', async () => {
    await fixture.stop()
    const scripts = wishemPath('sample-product/scripts')
    const code = await readFile(join(scripts, 'Count.ts'), 'utf8')
    fixture = await startFixture({ product: await sampleProductModel(), folders: { product: { scripts } } })
    const connection = await connect(fixture.server.openSession(newWishId()))
    try {
      const read = (): Promise<unknown> =>
        connection.client
          .callTool({ name: 'readScript', arguments: { target: 'product', name: 'Count' } })
          .then((result) => result.structuredContent)
      expect(await read()).toMatchObject({ code, changedBy: 'start', warnings: [] })
      const next = code.replace('count + 1', 'count + 10')
      const written = await connection.client.callTool({
        name: 'writeScript',
        arguments: { target: 'product', name: 'Count', code: next },
      })
      expect(written.isError).not.toBe(true)
      expect(await read()).toMatchObject({ code: next, changedBy: 'wish', warnings: [] })
    } finally {
      await connection.close()
    }
  }, 60_000)
})

describe('saveCode of the tool server', () => {
  const start = async () => {
    await fixture.stop()
    const scripts = wishemPath('sample-product/scripts')
    const code = await readFile(join(scripts, 'Count.ts'), 'utf8')
    const sidecar = await readFile(join(scripts, 'Count.script.json'), 'utf8')
    fixture = await startFixture({
      product: await sampleProductModel(),
      folders: { product: { scripts } },
      code: { 'product-code': { 'scripts/Count.ts': code, 'scripts/Count.script.json': sidecar } },
    })
    return code
  }

  it('writes through the port code-editor, so readScript gives changedBy person', async () => {
    const code = await start()
    const connection = await connect(fixture.server.openSession(newWishId()))
    try {
      const next = code.replace('count + 1', 'count + 10')
      const outcome = await fixture.server.saveCode({
        target: 'product',
        path: 'scripts/Count.ts',
        code: next,
        base: code,
      })
      expect(outcome).toMatchObject({ status: 'saved', problems: [], more: 0 })
      expect(fixture.hub.record().map((input) => [input.type, input.source])).toEqual([
        ['product-code/set-files', 'code-editor'],
      ])
      const read = await connection.client.callTool({
        name: 'readScript',
        arguments: { target: 'product', name: 'Count' },
      })
      expect(read.structuredContent).toMatchObject({ code: next, changedBy: 'person' })
    } finally {
      await connection.close()
    }
  }, 60_000)

  it('refuses after close, and sends no input', async () => {
    const code = await start()
    await fixture.server.close()
    const outcome = await fixture.server.saveCode({
      target: 'product',
      path: 'scripts/Count.ts',
      code: `${code}\n`,
      base: code,
    })
    expect(outcome).toEqual({ status: 'refused', text: 'The workbench is stopping, so the code was not saved.' })
    expect(fixture.hub.record()).toHaveLength(0)
  }, 60_000)
})

describe('newCode and addProps of the tool server', () => {
  const IMAGE = 'ct_2835dcbe-2648-4881-90d5-75a8893d41c2'
  const BYTES = 'fld_88820135-b958-4773-8066-73a2691fafa5'
  const start = async () => {
    await fixture.stop()
    fixture = await startFixture({
      product: await sampleProductModel(),
      folders: { product: { scripts: wishemPath('sample-product/scripts') } },
      code: { 'product-code': {} },
    })
  }

  it('writes a script and adds props through the port code-new, each one input', async () => {
    await start()
    const made = await fixture.server.newCode({ kind: 'script', componentType: IMAGE, name: 'Player' })
    expect(made).toMatchObject({ status: 'made', path: 'scripts/Player.ts', problems: [] })
    const sidecar = (fixture.hub.read()['product-code'] as Record<string, string>)['scripts/Player.script.json']
    expect(JSON.parse(sidecar)).toEqual({ componentType: IMAGE, props: { bytes: BYTES } })
    const added = await fixture.server.addProps({ path: 'scripts/Player.script.json', fields: [BYTES] })
    expect(added).toEqual({ status: 'unchanged' })
    expect(fixture.hub.record().map((input) => [input.type, input.source])).toEqual([
      ['product-code/set-files', 'code-new'],
    ])
  }, 60_000)

  it('refuses after close, and sends no input', async () => {
    await start()
    await fixture.server.close()
    const made = await fixture.server.newCode({ kind: 'script', componentType: IMAGE, name: 'Player' })
    expect(made).toEqual({ status: 'refused', text: 'The workbench is stopping, so the files were not written.' })
    const added = await fixture.server.addProps({ path: 'scripts/Player.script.json', fields: [BYTES] })
    expect(added.status).toBe('refused')
    expect(fixture.hub.record()).toHaveLength(0)
  }, 60_000)
})

describe('readProjectFile through a session', () => {
  it('reads a project file through a session', async () => {
    const root = await mkdtemp(join(tmpdir(), 'wishem-project-'))
    try {
      await writeFile(join(root, 'a.json'), '{"a": 1}\n')
      await fixture.stop()
      fixture = await startFixture({ project: { root, hidden: [] } })
      const connection = await connect(fixture.server.openSession(newWishId()))
      try {
        const result = await connection.client.callTool({ name: 'readProjectFile', arguments: { path: 'a.json' } })
        expect(result.isError).not.toBe(true)
        expect(result.structuredContent).toMatchObject({ path: 'a.json', text: '{"a": 1}\n' })
      } finally {
        await connection.close()
      }
    } finally {
      await rm(root, { recursive: true, force: true })
    }
  })

  it('gives an error with no project folder', async () => {
    const connection = await connect(fixture.server.openSession(newWishId()))
    try {
      const result = await connection.client.callTool({ name: 'readProjectFile', arguments: { path: 'a.json' } })
      expect(result.isError).toBe(true)
      expect(result.content).toEqual([{ type: 'text', text: 'The workbench has no project folder.' }])
    } finally {
      await connection.close()
    }
  })
})

describe('the tool guide through the transport', () => {
  it('gives the list of topics and the text of a topic', async () => {
    const connection = await connect(fixture.server.openSession(newWishId()))
    try {
      const list = await connection.client.callTool({ name: 'guide', arguments: {} })
      expect(list.isError).not.toBe(true)
      expect(list.structuredContent).toEqual({
        topics: [{ name: 'model-contract', title: 'Model contract', summary: 'The model has entities.' }],
      })
      const topic = await connection.client.callTool({ name: 'guide', arguments: { topic: 'model-contract' } })
      expect(topic.content).toEqual([{ type: 'text', text: '# Model contract\n\nThe model has entities.\n' }])
      expect(topic.structuredContent).toEqual({
        topic: 'model-contract',
        text: '# Model contract\n\nThe model has entities.\n',
      })
      const missing = await connection.client.callTool({ name: 'guide', arguments: { topic: 'physics' } })
      expect(missing.isError).toBe(true)
      expect(JSON.stringify(missing.content)).toContain(
        'No guide topic has the name \\"physics\\". The topics are: model-contract.',
      )
    } finally {
      await connection.close()
    }
  })
})

describe('close', () => {
  it('ends with no wait for a client that holds a connection open, and then refuses connections', async () => {
    const session = fixture.server.openSession(newWishId())
    const port = portOf(fixture.server.url)

    // A POST whose body never ends, and an open event stream.
    const hanging = createConnection({ host: '127.0.0.1', port })
    await new Promise<void>((resolve) => hanging.once('connect', resolve))
    hanging.write(
      [
        'POST /mcp HTTP/1.1',
        'Host: 127.0.0.1',
        `Authorization: Bearer ${session.token}`,
        'Content-Type: application/json',
        'Accept: application/json, text/event-stream',
        'Content-Length: 1000',
        '',
        '{"jsonrpc":',
      ].join('\r\n'),
    )
    const stream = createConnection({ host: '127.0.0.1', port })
    await new Promise<void>((resolve) => stream.once('connect', resolve))
    stream.write(
      [
        'GET /mcp HTTP/1.1',
        'Host: 127.0.0.1',
        `Authorization: Bearer ${session.token}`,
        'Accept: text/event-stream',
        '',
        '',
      ].join('\r\n'),
    )
    stream.on('error', () => undefined)
    hanging.on('error', () => undefined)

    const closed = await Promise.race([
      fixture.server.close().then(() => 'closed'),
      new Promise<string>((resolve) =>
        setTimeout(() => {
          resolve('waited')
        }, 5000),
      ),
    ])
    hanging.destroy()
    stream.destroy()
    expect(closed).toBe('closed')
    expect(await tryConnect('127.0.0.1', port)).toBe('refused')
  }, 15_000)

  it('gives the same promise on each call', () => {
    expect(fixture.server.close()).toBe(fixture.server.close())
  })

  it('throws WishSessionError for openSession after the close', async () => {
    await fixture.server.close()
    expect(() => fixture.server.openSession(newWishId())).toThrow(WishSessionError)
    expect(() => fixture.server.openSession(newWishId())).toThrow('The tool server is closed.')
  })

  it('leaves the port free', async () => {
    const port = portOf(fixture.server.url)
    await fixture.server.close()
    await new Promise<void>((resolve, reject) => {
      const probe = createServer()
      probe.once('error', reject)
      probe.listen(port, '127.0.0.1', () => {
        probe.close(() => {
          resolve()
        })
      })
    })
  })
})

describe('the token is not in the terminal', () => {
  it('prints no token on a call of each tool, in console.log or in console.error', async () => {
    const lines: string[] = []
    const record = (...args: unknown[]) => {
      lines.push(args.map((arg) => (typeof arg === 'string' ? arg : JSON.stringify(arg))).join(' '))
    }
    const log = vi.spyOn(console, 'log').mockImplementation(record)
    const error = vi.spyOn(console, 'error').mockImplementation(record)
    const warn = vi.spyOn(console, 'warn').mockImplementation(record)
    try {
      const session = fixture.server.openSession(newWishId())
      const connection = await connect(session)
      await connection.client.listTools()
      await connection.client.callTool({ name: 'guide', arguments: {} })
      await connection.client.callTool({ name: 'guide', arguments: { topic: 'physics' } })
      await connection.close()
      await fetch(session.url, { method: 'POST', headers: { Authorization: 'Bearer wrong' }, body: '{}' })
      await session.close()
      expect(lines.filter((line) => line.includes(session.token))).toEqual([])
    } finally {
      log.mockRestore()
      error.mockRestore()
      warn.mockRestore()
    }
  })
})

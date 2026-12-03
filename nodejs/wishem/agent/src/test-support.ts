import { randomUUID } from 'node:crypto'
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import { createCode, createStore } from '@thrashplay/wishem-core'
import type { CodePart, Model } from '@thrashplay/wishem-core'
import { createHub } from '@thrashplay/wishem-hub'
import type { Hub } from '@thrashplay/wishem-hub'
import { createCodeChecker } from './check/checker.js'
import type { CodeChecker } from './check/checker.js'
import { startToolServer } from './tool-server.js'
import type { ToolContext } from './tools/types.js'
import type { ToolServer, ToolServerOptions, WishSession } from './tool-server.js'

export const CT = 'ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34'
export const FLD = 'fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62'

export const MODEL: Model = {
  assets: [],
  definitions: [{ id: CT, label: 'AppBar', fields: [{ id: FLD, label: 'title', type: 'string' }] }],
  entities: [],
}

const WISHEM = new URL('../../', import.meta.url)

/** The absolute path of a folder of the Wishem packages, for example `sample-product/scripts`. */
export const wishemPath = (relative: string): string => fileURLToPath(new URL(relative, WISHEM))

/** The model of the sample product, read from its model folder. */
export const sampleProductModel = async (): Promise<Model> => {
  const folder = wishemPath('sample-product/model/')
  const names = (await readdir(join(folder, 'definitions'))).sort()
  const definitions = await Promise.all(
    names.map(async (name) => JSON.parse(await readFile(join(folder, 'definitions', name), 'utf8')) as unknown),
  )
  const state = JSON.parse(await readFile(join(folder, 'state.json'), 'utf8')) as { entities: unknown[] }
  return { assets: [], definitions, entities: state.entities } as Model
}

/** A tool context for a hub, with a new input port. */
export const toolContext = (
  hub: Hub,
  folders: ToolContext['folders'] = {},
  checker: CodeChecker = createCodeChecker(),
): ToolContext => ({
  port: hub.attach({ id: `wish-${randomUUID()}`, kind: 'input' }),
  stores: { workbench: 'store', product: 'product' },
  folders,
  bytes: {},
  byteIndexes: { workbench: 'bytes', product: 'product-bytes' },
  codeParts: { workbench: 'code', product: 'product-code' },
  guideFolder: '',
  checker,
  isOpen: () => true,
  record: () => hub.record(),
})

export interface Fixture {
  hub: Hub
  server: ToolServer
  guideFolder: string
  stop(): Promise<void>
}

/** A hub with a store, code parts, a tool server on port 0, and a guide folder of `mkdtemp`. */
export const startFixture = async (
  options: Partial<ToolServerOptions> & {
    model?: Model
    product?: Model
    /** The files of each code part, by the ID of the part. */
    code?: Readonly<Record<string, CodePart>>
  } = {},
): Promise<Fixture> => {
  const { model = MODEL, product, code = {}, ...serverOptions } = options
  const guideFolder = await mkdtemp(join(tmpdir(), 'wishem-agent-'))
  await writeFile(join(guideFolder, 'model-contract.md'), '# Model contract\n\nThe model has entities.\n')
  const stores = [
    createStore({ model }),
    ...(product === undefined ? [] : [createStore({ id: 'product', model: product })]),
    ...Object.entries(code).map(([id, files]) => createCode({ id, files })),
  ]
  const hub = createHub({ subsystems: stores })
  hub.start()
  const server = await startToolServer({ hub, folders: {}, guideFolder, ...serverOptions })
  return {
    hub,
    server,
    guideFolder,
    stop: async () => {
      await server.close()
      if (hub.status === 'running') {
        hub.stop()
      }
      await rm(guideFolder, { recursive: true, force: true })
    },
  }
}

export interface Connection {
  client: Client
  close(): Promise<void>
}

export const connect = async (session: Pick<WishSession, 'url' | 'token'>): Promise<Connection> => {
  const client = new Client({ name: 'test', version: '0.0.0' })
  const transport = new StreamableHTTPClientTransport(new URL(session.url), {
    requestInit: { headers: { Authorization: `Bearer ${session.token}` } },
  })
  await client.connect(transport)
  return { client, close: () => client.close() }
}

/** The port of a URL. */
export const portOf = (url: string): number => Number(new URL(url).port)

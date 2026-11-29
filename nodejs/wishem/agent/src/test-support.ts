import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import { createStore } from '@thrashplay/wishem-core'
import type { Model } from '@thrashplay/wishem-core'
import { createHub } from '@thrashplay/wishem-hub'
import type { Hub } from '@thrashplay/wishem-hub'
import { startToolServer } from './tool-server.js'
import type { ToolServer, ToolServerOptions, WishSession } from './tool-server.js'

export const CT = 'ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34'
export const FLD = 'fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62'

export const MODEL: Model = {
  assets: [],
  definitions: [{ id: CT, label: 'AppBar', fields: [{ id: FLD, label: 'title', type: 'string' }] }],
  entities: [],
}

export interface Fixture {
  hub: Hub
  server: ToolServer
  guideFolder: string
  stop(): Promise<void>
}

/** A hub with a store, a tool server on port 0, and a guide folder of `mkdtemp`. */
export const startFixture = async (options: Partial<ToolServerOptions> = {}): Promise<Fixture> => {
  const guideFolder = await mkdtemp(join(tmpdir(), 'wishem-agent-'))
  await writeFile(join(guideFolder, 'model-contract.md'), '# Model contract\n\nThe model has entities.\n')
  const hub = createHub({ subsystems: [createStore({ model: MODEL })] })
  hub.start()
  const server = await startToolServer({ hub, folders: {}, guideFolder, ...options })
  return {
    hub,
    server,
    guideFolder,
    stop: async () => {
      await server.close()
      hub.stop()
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

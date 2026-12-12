// @vitest-environment node
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServer, type ViteDevServer } from 'vite'
import { afterEach, describe, expect, it } from 'vitest'
import { packageServeFolders } from '../scripts/serve-folders.ts'

const TEST_TIMEOUT = 30_000

describe('the folders that the page server may read', () => {
  let root = ''
  let server: ViteDevServer | undefined

  afterEach(async () => {
    await server?.close()
    server = undefined
    if (root !== '') {
      rmSync(root, { recursive: true, force: true })
      root = ''
    }
  })

  it(
    'serves a file of the hoisted node_modules folder of a nested install',
    async () => {
      root = realpathSync(mkdtempSync(join(tmpdir(), 'wishem-serve-')))
      const outer = join(root, 'install', 'node_modules')
      const packageRoot = join(outer, '@thrashplay', 'wishem', 'node_modules', '@thrashplay', 'wishem-workbench-app')
      const font = join(outer, '@fontsource-variable', 'inter', 'files', 'inter.woff2')
      mkdirSync(packageRoot, { recursive: true })
      mkdirSync(join(font, '..'), { recursive: true })
      writeFileSync(join(packageRoot, 'package.json'), JSON.stringify({ name: 'app' }))
      writeFileSync(font, 'font-bytes')
      server = await createServer({
        root: packageRoot,
        configFile: false,
        logLevel: 'silent',
        server: { host: '127.0.0.1', port: 0, fs: { allow: packageServeFolders(packageRoot) } },
      })
      await server.listen()
      const address = server.httpServer?.address()
      const port = typeof address === 'object' && address !== null ? address.port : 0
      const response = await fetch(`http://127.0.0.1:${String(port)}/@fs${font}`, {
        signal: AbortSignal.timeout(10_000),
      })
      expect(response.status).toBe(200)
      expect(await response.text()).toBe('font-bytes')
    },
    TEST_TIMEOUT,
  )
})

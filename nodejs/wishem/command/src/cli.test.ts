import { spawn } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import { mkdir, mkdtemp, realpath, rename, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Model } from '@thrashplay/wishem-core'
import { openLink, webSocketChannel } from '@thrashplay/wishem-hub'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { comp } from './test/components.js'

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const cli = path.join(packageRoot, 'dist', 'cli.js')

const CT = 'ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34'
const FLD = 'fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62'
const E = 'e_c0d5e6f1-7a82-4b93-a104-5d6e7f8091a2'
const PRODUCT_CT = 'ct_6af38bd9-a91d-49d9-9370-fa4e6c04769d'
const PRODUCT_FLD = 'fld_ef085a2e-22ef-4409-bac4-9cd5648d0705'
const PRODUCT_CT2 = 'ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512'
const PRODUCT_FLD2 = 'fld_694d6cb2-97e8-444e-961e-aa76744837fb'
const PRODUCT_E = 'e_99969ed3-f499-4dbb-bf6d-958db4542884'

interface Run {
  child: ChildProcess
  stdout: () => string
  stderr: () => string
  exit: Promise<number | null>
}

interface RunOptions {
  nodeArgs?: string[]
  cwd?: string
  env?: Record<string, string>
}

const run = (args: string[], options: RunOptions = {}): Run => {
  const child = spawn(process.execPath, [...(options.nodeArgs ?? []), cli, ...args], {
    stdio: ['ignore', 'pipe', 'pipe'],
    cwd: options.cwd,
    env: { ...process.env, ...options.env },
  })
  let out = ''
  let err = ''
  child.stdout.on('data', (chunk: Buffer) => (out += chunk.toString()))
  child.stderr.on('data', (chunk: Buffer) => (err += chunk.toString()))
  const exit = new Promise<number | null>((resolve) => child.on('close', resolve))
  return { child, stdout: () => out, stderr: () => err, exit }
}

const until = async (check: () => boolean, ms = 4000) => {
  await vi.waitFor(
    () => {
      if (!check()) {
        throw new Error('timeout')
      }
    },
    { timeout: ms, interval: 20 },
  )
}

describe('wishem command', () => {
  let folder: string
  let productFolder: string
  let running: Run[]
  let sockets: WebSocket[]

  const start = (args: string[], options?: RunOptions) => {
    const process_ = run(args, options)
    running.push(process_)
    return process_
  }

  beforeEach(async () => {
    running = []
    sockets = []
    folder = await mkdtemp(path.join(tmpdir(), 'wishem-cli-'))
    productFolder = await mkdtemp(path.join(tmpdir(), 'wishem-cli-product-'))
    await mkdir(path.join(folder, 'definitions'))
    await writeFile(
      path.join(folder, 'definitions', `${CT}.json`),
      JSON.stringify({ id: CT, label: 'AppBar', fields: [{ id: FLD, label: 'title', type: 'string' }] }),
    )
    await writeFile(
      path.join(folder, 'state.json'),
      JSON.stringify({ entities: [{ id: E, enabled: true, components: [comp(E, CT, { [FLD]: 'Wishem' })] }] }),
    )
    await mkdir(path.join(productFolder, 'definitions'))
    for (const [id, label, field] of [
      [PRODUCT_CT, 'Counter', PRODUCT_FLD],
      [PRODUCT_CT2, 'Color', PRODUCT_FLD2],
    ]) {
      await writeFile(
        path.join(productFolder, 'definitions', `${id}.json`),
        JSON.stringify({ id, label, fields: [{ id: field, label: 'value', type: 'string' }] }),
      )
    }
    await writeFile(
      path.join(productFolder, 'state.json'),
      JSON.stringify({
        entities: [{ id: PRODUCT_E, enabled: true, components: [comp(PRODUCT_E, PRODUCT_CT, { [PRODUCT_FLD]: '0' })] }],
      }),
    )
  })

  afterEach(async () => {
    sockets.forEach((socket) => {
      socket.close()
    })
    running.forEach(({ child }) => child.kill('SIGKILL'))
    await Promise.all(running.map(({ exit }) => exit))
    await rm(folder, { recursive: true, force: true })
    await rm(productFolder, { recursive: true, force: true })
  })

  it('names two assets in the count line of the model', async () => {
    const asset = (id: string) => ({ id, enabled: true, components: [comp(id, CT, { [FLD]: 'x' })] })
    await writeFile(
      path.join(folder, 'state.json'),
      JSON.stringify({
        entities: [{ id: E, enabled: true, components: [comp(E, CT, { [FLD]: 'Wishem' })] }],
        assets: [asset('a_5b3f9c2d-7e41-4a86-9d0c-1f2e3a4b5c6d'), asset('a_6c4a0d3e-8f52-4b97-8e1d-2a3f4b5c6d7e')],
      }),
    )
    const process_ = start(['start', folder, '--port', '0'])
    await until(() => process_.stdout().includes('link at'))
    expect(process_.stdout()).toContain('wishem: 1 component type, 1 entity, 2 assets\n')
  })

  it('prints the address of a correct model and keeps running', async () => {
    const process_ = start(['start', folder, '--port', '0'])
    await until(() => process_.stdout().includes('link at'))
    expect(process_.stdout()).toContain(`wishem: model ${folder}`)
    expect(process_.stdout()).toContain('wishem: 1 component type, 1 entity')
    const url = /link at (\S+)/.exec(process_.stdout())?.[1] ?? ''
    expect(url).toMatch(/^ws:\/\/127\.0\.0\.1:\d+\/link$/)
    const socket = new WebSocket(url)
    sockets.push(socket)
    const link = await openLink(await webSocketChannel(socket), [{ id: 'cli-test', kind: 'output' }])
    expect((link.ports['cli-test'].read().store as Model).entities).toHaveLength(1)
  })

  it.each(['SIGINT', 'SIGTERM'] as const)('exits with code 0 after the signal %s', async (signal) => {
    const process_ = start(['start', folder, '--port', '0'])
    await until(() => process_.stdout().includes('link at'))
    process_.child.kill(signal)
    expect(await process_.exit).toBe(0)
  })

  it('stops the server before it exits after an interrupt signal', async () => {
    const hook = path.join(folder, 'hook.mjs')
    await writeFile(
      hook,
      [
        "import http from 'node:http'",
        'const close = http.Server.prototype.close',
        'http.Server.prototype.close = function (...args) {',
        "  console.log('test: server closed')",
        '  return close.apply(this, args)',
        '}',
      ].join('\n'),
    )
    const process_ = start(['start', folder, '--port', '0'], { nodeArgs: ['--import', hook] })
    await until(() => process_.stdout().includes('link at'))
    process_.child.kill('SIGINT')
    expect(await process_.exit).toBe(0)
    expect(process_.stdout()).toContain('test: server closed')
  })

  it('prints the absolute path of a folder that is given as a relative path', async () => {
    const parent = await realpath(path.dirname(folder))
    const process_ = start(['start', path.basename(folder), '--port', '0'], { cwd: parent })
    await until(() => process_.stdout().includes('link at'))
    expect(process_.stdout().split('\n')[0]).toBe(`wishem: model ${path.join(parent, path.basename(folder))}`)
  })

  it('exits with code 1 when the watch fails during a run', async () => {
    const hook = path.join(folder, 'hook.mjs')
    await writeFile(
      hook,
      [
        "import { EventEmitter } from 'node:events'",
        "import fs from 'node:fs'",
        "import { syncBuiltinESMExports } from 'node:module'",
        'fs.watch = () => {',
        '  const watcher = new EventEmitter()',
        '  watcher.close = () => undefined',
        "  setTimeout(() => watcher.emit('error', new Error('watch broke')), 300)",
        '  return watcher',
        '}',
        'syncBuiltinESMExports()',
      ].join('\n'),
    )
    const process_ = start(['start', folder, '--port', '0'], { nodeArgs: ['--import', hook] })
    expect(await process_.exit).toBe(1)
    expect(process_.stdout()).toContain('wishem: the watch failed: watch broke')
  })

  it('prints the error and exits with code 1 when the watch cannot start', async () => {
    const hook = path.join(folder, 'hook.mjs')
    await writeFile(
      hook,
      [
        "import fs from 'node:fs'",
        "import { syncBuiltinESMExports } from 'node:module'",
        'fs.watch = () => {',
        "  throw new Error('no watcher')",
        '}',
        'syncBuiltinESMExports()',
      ].join('\n'),
    )
    const process_ = start(['start', folder, '--port', '0'], { nodeArgs: ['--import', hook] })
    expect(await process_.exit).toBe(1)
    expect(process_.stderr()).toContain('wishem: no watcher')
    expect(process_.stdout()).not.toContain('link at')
  })

  it.each([
    ['stop', 'folder'],
    ['folder', 'start'],
    ['starts', 'folder'],
  ])('prints the usage and exits with a non-zero code for the command "%s %s"', async (first, second) => {
    const arg = (name: string) => (name === 'folder' ? folder : name)
    const process_ = start([arg(first), arg(second), '--port', '0'])
    expect(await process_.exit).not.toBe(0)
    expect(process_.stderr()).toContain(
      'usage: wishem start <folder> [--product <folder>] [--product-scripts <folder>] [--port <number>]',
    )
    expect(process_.stdout()).not.toContain('link at')
  })

  it('names wishem test in the usage lines', async () => {
    const process_ = start(['start', folder, '--nope'])
    expect(await process_.exit).toBe(2)
    expect(process_.stderr()).toContain(
      '       wishem test --product <folder> [--product-scripts <folder>] [--tests <folder>]',
    )
  })

  it('prints the usage and exits with a non-zero code for an unknown option', async () => {
    const process_ = start(['start', folder, '--nope'])
    expect(await process_.exit).not.toBe(0)
    expect(process_.stderr()).toContain(
      'usage: wishem start <folder> [--product <folder>] [--product-scripts <folder>] [--port <number>]',
    )
  })

  it('accepts the highest port number', async () => {
    const process_ = start(['start', folder, '--port', '65535'])
    await until(() => process_.stdout().includes('link at') || process_.stderr() !== '')
    expect(process_.stderr()).not.toContain('usage:')
    expect(process_.stderr()).not.toContain('the port must be')
  })

  it('prints the address with the port of --port', async () => {
    const probe = createServer()
    await new Promise<void>((resolve) => probe.listen(0, '127.0.0.1', resolve))
    const address = probe.address()
    const port = typeof address === 'object' && address ? address.port : 0
    await new Promise((resolve) => probe.close(resolve))
    const process_ = start(['start', folder, '--port', String(port)])
    await until(() => process_.stdout().includes('link at') || process_.stderr() !== '')
    expect(process_.stdout()).toContain(`wishem: link at ws://127.0.0.1:${port}/link`)
  })

  it('uses the port 4747 when --port is not given', async () => {
    // Port 4747 can be in use on a development computer, so the test accepts both outcomes.
    const defaults = start(['start', folder])
    await until(() => defaults.stdout().includes('link at') || defaults.stderr().includes('in use'))
    expect(defaults.stdout() + defaults.stderr()).toMatch(/ws:\/\/127\.0\.0\.1:4747\/link|port 4747 is in use/)
  })

  it('exits with code 1 and names the file for a model that is not correct', async () => {
    await writeFile(path.join(folder, 'state.json'), '{')
    const process_ = start(['start', folder, '--port', '0'])
    expect(await process_.exit).toBe(1)
    expect(process_.stderr()).toContain('problem in state.json')
    expect(process_.stderr()).toContain('wishem: the model is not correct, so the hub did not start')
    expect(process_.stdout()).not.toContain('link at')
  })

  it('exits with code 1 when the folder does not exist', async () => {
    const process_ = start(['start', path.join(folder, 'nope')])
    expect(await process_.exit).toBe(1)
    expect(process_.stderr()).toContain('nope')
  })

  it('exits with code 1 and says that the port is in use', async () => {
    const blocker = createServer()
    await new Promise<void>((resolve) => blocker.listen(0, '127.0.0.1', resolve))
    const address = blocker.address()
    const port = typeof address === 'object' && address ? address.port : 0
    const process_ = start(['start', folder, '--port', String(port)])
    expect(await process_.exit).toBe(1)
    expect(process_.stderr()).toContain(`port ${port} is in use`)
    await new Promise((resolve) => blocker.close(resolve))
  })

  it('prints the usage and exits with a non-zero code when no folder is given', async () => {
    const process_ = start(['start'])
    expect(await process_.exit).not.toBe(0)
    expect(process_.stderr()).toContain(
      'usage: wishem start <folder> [--product <folder>] [--product-scripts <folder>] [--port <number>]',
    )
  })

  it.each(['', '0x10', '1e3', ' 5000 ', '65536', '70000', '-1'])(
    'prints the usage and exits with a non-zero code for --port "%s"',
    async (value) => {
      const process_ = start(['start', folder, '--port', value])
      expect(await process_.exit).not.toBe(0)
      expect(process_.stderr()).toContain(
        'usage: wishem start <folder> [--product <folder>] [--product-scripts <folder>] [--port <number>]',
      )
      expect(process_.stdout()).not.toContain('link at')
    },
  )

  it('says what a port is when the port is not a number', async () => {
    const process_ = start(['start', folder, '--port', 'abc'])
    expect(await process_.exit).not.toBe(0)
    expect(process_.stderr()).toContain('the port must be a number from 0 to 65535, not "abc"')
  })

  it('shows a problem during a run, and that the model is correct again', async () => {
    const process_ = start(['start', folder, '--port', '0'])
    await until(() => process_.stdout().includes('link at'))
    await writeFile(path.join(folder, 'state.json'), '{')
    await until(() => process_.stdout().includes('wishem: the last correct model stays'))
    expect(process_.stdout()).toContain('problem in state.json')
    await writeFile(
      path.join(folder, 'state.json'),
      JSON.stringify({ entities: [{ id: E, enabled: true, components: [comp(E, CT, { [FLD]: 'Again' })] }] }),
    )
    await until(() => process_.stdout().includes('wishem: the model is correct: 1 component type, 1 entity'))
  })

  describe('the option --product', () => {
    it('prints the five start lines in their order', async () => {
      const process_ = start(['start', folder, '--product', productFolder, '--port', '0'])
      await until(() => process_.stdout().includes('link at'))
      const lines = process_.stdout().trimEnd().split('\n')
      expect(lines.slice(0, 4)).toEqual([
        `wishem: model ${folder}`,
        `wishem: product ${productFolder}`,
        'wishem: 1 component type, 1 entity',
        'wishem: product: 2 component types, 1 entity',
      ])
      expect(lines[4]).toMatch(/^wishem: link at ws:\/\/127\.0\.0\.1:\d+\/link$/)
      expect(lines).toHaveLength(5)
    })

    it('names the assets of the product in the count line', async () => {
      const asset = 'a_5b3f9c2d-7e41-4a86-9d0c-1f2e3a4b5c6d'
      await writeFile(
        path.join(productFolder, 'state.json'),
        JSON.stringify({
          entities: [
            { id: PRODUCT_E, enabled: true, components: [comp(PRODUCT_E, PRODUCT_CT, { [PRODUCT_FLD]: '0' })] },
          ],
          assets: [{ id: asset, enabled: true, components: [comp(asset, PRODUCT_CT2, { [PRODUCT_FLD2]: 'x' })] }],
        }),
      )
      const process_ = start(['start', folder, '--product', productFolder, '--port', '0'])
      await until(() => process_.stdout().includes('link at'))
      expect(process_.stdout()).toContain('wishem: product: 2 component types, 1 entity, 1 asset\n')
      expect(process_.stdout()).toContain('wishem: 1 component type, 1 entity\n')
    })

    it('mounts the product as the part product on the link', async () => {
      const process_ = start(['start', folder, '--product', productFolder, '--port', '0'])
      await until(() => process_.stdout().includes('link at'))
      const url = /link at (\S+)/.exec(process_.stdout())?.[1] ?? ''
      const socket = new WebSocket(url)
      sockets.push(socket)
      const link = await openLink(await webSocketChannel(socket), [{ id: 'cli-test', kind: 'output' }])
      const read = link.ports['cli-test'].read()
      expect((read.product as Model).definitions).toHaveLength(2)
      expect((read.store as Model).definitions).toHaveLength(1)
    })

    it('gives the link no part code and no part product-code', async () => {
      const productScripts = path.join(folder, 'product-scripts')
      await mkdir(productScripts)
      const process_ = start([
        'start',
        folder,
        '--product',
        productFolder,
        '--product-scripts',
        productScripts,
        '--port',
        '0',
      ])
      await until(() => process_.stdout().includes('link at'))
      const url = /link at (\S+)/.exec(process_.stdout())?.[1] ?? ''
      const socket = new WebSocket(url)
      sockets.push(socket)
      const link = await openLink(await webSocketChannel(socket), [{ id: 'cli-test', kind: 'output' }])
      const parts = Object.keys(link.ports['cli-test'].read())
      expect(parts).not.toContain('code')
      expect(parts).not.toContain('product-code')
    })

    it('prints no product line when the option is not given', async () => {
      const process_ = start(['start', folder, '--port', '0'])
      await until(() => process_.stdout().includes('link at'))
      expect(process_.stdout()).not.toContain('product')
    })

    it('prints the absolute path of a product folder that is given as a relative path', async () => {
      const parent = await realpath(path.dirname(productFolder))
      const process_ = start(['start', folder, '--product', path.basename(productFolder), '--port', '0'], {
        cwd: parent,
      })
      await until(() => process_.stdout().includes('link at'))
      expect(process_.stdout().split('\n')[1]).toBe(
        `wishem: product ${path.join(parent, path.basename(productFolder))}`,
      )
    })

    it('exits with code 1 and names the file for a product file that is not valid JSON', async () => {
      await writeFile(path.join(productFolder, 'state.json'), '{ nope')
      const process_ = start(['start', folder, '--product', productFolder, '--port', '0'])
      expect(await process_.exit).toBe(1)
      expect(process_.stderr()).toContain(
        `wishem: problem in ${path.join(productFolder, 'state.json')}:1:3: the text is not valid JSON`,
      )
      expect(process_.stderr()).toContain('wishem: the model is not correct, so the hub did not start')
      expect(process_.stdout()).not.toContain('link at')
    })

    it('exits with code 1 for the same folder', async () => {
      const process_ = start(['start', folder, '--product', folder, '--port', '0'])
      expect(await process_.exit).toBe(1)
      expect(process_.stderr()).toContain('wishem: the product folder and the model folder are the same folder')
      expect(process_.stdout()).toContain(`wishem: product ${folder}`)
      expect(process_.stdout()).not.toContain('link at')
    })

    it.each([[['--product', '']], [['--product']]])(
      'prints the usage and exits with code 2 for the arguments %j',
      async (extra) => {
        const process_ = start(['start', folder, ...extra, '--port', '0'])
        expect(await process_.exit).toBe(2)
        expect(process_.stderr()).toContain(
          'usage: wishem start <folder> [--product <folder>] [--product-scripts <folder>] [--port <number>]',
        )
        expect(process_.stdout()).not.toContain('link at')
      },
    )

    describe('the test lines of the asset files', () => {
      /**
       * Resolves at the data event after which the output holds the text.
       */
      const line = (process_: Run, text: string, ms = 10000) =>
        new Promise<void>((resolve, reject) => {
          const timer = setTimeout(() => {
            reject(new Error(`no line "${text}": ${process_.stdout()}`))
          }, ms)
          const check = () => {
            if (process_.stdout().includes(text)) {
              clearTimeout(timer)
              process_.child.stdout?.off('data', check)
              resolve()
            }
          }
          process_.child.stdout?.on('data', check)
          check()
        })
      const strayFile = () => path.join(productFolder, 'assets', 'notes.png')
      const saveStray = async () => {
        await mkdir(path.join(productFolder, 'assets'), { recursive: true })
        await writeFile(`${strayFile()}.part`, 'x')
        await rename(`${strayFile()}.part`, strayFile())
      }

      it('prints the test line of a scan with WISHEM_TEST_ASSET_EVENTS=1', async () => {
        const process_ = start(['start', folder, '--product', productFolder, '--port', '0'], {
          env: { WISHEM_TEST_ASSET_EVENTS: '1' },
        })
        await line(process_, 'link at')
        await saveStray()
        await line(process_, 'wishem: test: asset scan of product: read 1, sent 0\n')
        expect(process_.stdout()).toContain(
          `wishem: warning in ${strayFile()}: no asset has this file, so it is ignored\n`,
        )
      })

      it('prints no test line with no variable', async () => {
        const process_ = start(['start', folder, '--product', productFolder, '--port', '0'])
        await line(process_, 'link at')
        await saveStray()
        await line(process_, 'no asset has this file')
        process_.child.kill('SIGINT')
        expect(await process_.exit).toBe(0)
        expect(process_.stdout()).not.toContain('wishem: test:')
      })
    })

    describe('the option --product-scripts', () => {
      const USAGE = 'usage: wishem start <folder> [--product <folder>] [--product-scripts <folder>] [--port <number>]'
      let scripts: string

      beforeEach(async () => {
        scripts = path.join(folder, 'scripts')
        await mkdir(scripts)
      })

      it('prints the usage and exits with code 2 when no product folder is given', async () => {
        const process_ = start(['start', folder, '--product-scripts', scripts, '--port', '0'])
        expect(await process_.exit).toBe(2)
        expect(process_.stderr()).toContain('wishem: --product-scripts needs --product')
        expect(process_.stderr()).toContain(USAGE)
        expect(process_.stdout()).not.toContain('link at')
      })

      it('prints the usage and exits with code 2 for an empty value', async () => {
        const process_ = start(['start', folder, '--product', productFolder, '--product-scripts', '', '--port', '0'])
        expect(await process_.exit).toBe(2)
        expect(process_.stderr()).toContain(USAGE)
        expect(process_.stdout()).not.toContain('link at')
      })

      it('exits with code 1 for a folder that does not exist, and starts no server', async () => {
        const missing = path.join(folder, 'missing')
        const process_ = start([
          'start',
          folder,
          '--product',
          productFolder,
          '--product-scripts',
          missing,
          '--port',
          '0',
        ])
        expect(await process_.exit).toBe(1)
        expect(process_.stderr()).toContain(`wishem: the product scripts folder ${missing} does not exist`)
        expect(process_.stdout()).not.toContain('link at')
      })

      it('exits with code 1 for a file in the place of the folder, and starts no server', async () => {
        const file = path.join(folder, 'scripts-file')
        await writeFile(file, '')
        const process_ = start(['start', folder, '--product', productFolder, '--product-scripts', file, '--port', '0'])
        expect(await process_.exit).toBe(1)
        expect(process_.stderr()).toContain(`wishem: the product scripts folder ${file} does not exist`)
        expect(process_.stdout()).not.toContain('link at')
      })

      it('names the absolute path of a relative folder that does not exist', async () => {
        const process_ = start(
          ['start', folder, '--product', productFolder, '--product-scripts', './missing', '--port', '0'],
          { cwd: folder },
        )
        expect(await process_.exit).toBe(1)
        const expected = path.join(await realpath(folder), 'missing')
        expect(process_.stderr()).toContain(`wishem: the product scripts folder ${expected} does not exist`)
      })

      it('prints the reason for a sidecar with no prop map, and starts no server', async () => {
        await writeFile(path.join(scripts, 'Count.script.json'), JSON.stringify({ componentType: PRODUCT_CT }))
        await writeFile(path.join(scripts, 'Count.ts'), 'export default {}\n')
        const process_ = start([
          'start',
          folder,
          '--product',
          productFolder,
          '--product-scripts',
          scripts,
          '--port',
          '0',
        ])
        expect(await process_.exit).toBe(1)
        expect(process_.stderr()).toContain(
          'wishem: the product scripts are not correct: Count.script.json: the sidecar has no prop map. Run the generator to write it.',
        )
        expect(process_.stdout()).toContain(`wishem: product scripts ${scripts}`)
        expect(process_.stdout()).not.toContain('link at')
      })

      it(
        'prints the line of the scripts after the line of the product, and each line of the check',
        { timeout: 20_000 },
        async () => {
          await writeFile(
            path.join(scripts, 'Count.script.json'),
            JSON.stringify({ componentType: PRODUCT_CT, props: { value: PRODUCT_FLD } }),
          )
          await writeFile(path.join(scripts, 'Count.ts'), "console.log('hello')\nexport default {}\n")
          const process_ = start([
            'start',
            folder,
            '--product',
            productFolder,
            '--product-scripts',
            scripts,
            '--port',
            '0',
          ])
          await until(() => process_.stdout().includes('link at'), 12_000)
          expect(process_.stdout().split('\n').slice(0, 5)).toEqual([
            `wishem: model ${folder}`,
            `wishem: product ${productFolder}`,
            `wishem: product scripts ${scripts}`,
            'wishem: check: hello',
            'wishem: 1 component type, 1 entity',
          ])
        },
      )
    })

    it('prints a problem of the product during a run with the prefix, and that the model is correct again', async () => {
      const process_ = start(['start', folder, '--product', productFolder, '--port', '0'])
      await until(() => process_.stdout().includes('link at'))
      await writeFile(path.join(productFolder, 'state.json'), '{')
      await until(() => process_.stdout().includes('wishem: product: the last correct model stays'))
      expect(process_.stdout()).toContain(
        `wishem: problem in ${path.join(productFolder, 'state.json')}:1:2: the text is not valid JSON`,
      )
      await writeFile(
        path.join(productFolder, 'state.json'),
        JSON.stringify({
          entities: [
            { id: PRODUCT_E, enabled: true, components: [comp(PRODUCT_E, PRODUCT_CT, { [PRODUCT_FLD]: '1' })] },
          ],
        }),
      )
      await until(() =>
        process_.stdout().includes('wishem: product: the model is correct: 2 component types, 1 entity'),
      )
    })
  })
})

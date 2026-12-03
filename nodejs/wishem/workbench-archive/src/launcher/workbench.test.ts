import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { USAGE } from './usage.js'
import { parseWorkbenchArgs, runWorkbenchCommand, workbenchOptions } from './workbench.js'

const root = '/install/root'

describe('workbenchOptions', () => {
  it('maps a project to the options of runWorkbench', () => {
    const project = {
      root: '/p',
      workbenchModel: '/p/workbench/model',
      productModel: '/p/product/model',
      productViews: '/p/product/views/react',
      productScripts: '/p/product/scripts',
      workbenchScripts: '/p/workbench/scripts',
    }
    expect(workbenchOptions(project, { port: 5000, hubPort: 6000 }, root)).toEqual({
      model: '/p/workbench/model',
      product: '/p/product/model',
      productScripts: '/p/product/scripts',
      productViews: '/p/product/views/react',
      scripts: '/p/workbench/scripts',
      port: 5000,
      hubPort: 6000,
      viewTypes: false,
      writeViews: false,
      cacheDir: join('/p', '.wishem', 'vite'),
      serveFolders: [root, '/p'],
    })
  })

  it('leaves out productScripts when the project has none', () => {
    const options = workbenchOptions(
      { root: '/p', workbenchModel: '/p/w', productModel: '/p/m', productViews: '/p/v' },
      { port: 0, hubPort: 0 },
      root,
    )
    expect(options).not.toHaveProperty('productScripts')
    expect(options.port).toBe(0)
  })

  it('leaves out scripts when the project has no workbench scripts', () => {
    const options = workbenchOptions(
      { root: '/p', workbenchModel: '/p/w', productModel: '/p/m', productViews: '/p/v' },
      { port: 0, hubPort: 0 },
      root,
    )
    expect(options).not.toHaveProperty('scripts')
    expect(options).not.toHaveProperty('noScripts')
  })
})

describe('parseWorkbenchArgs', () => {
  it('uses the defaults', () => {
    expect(parseWorkbenchArgs([])).toEqual({ folder: undefined, port: 5173, hubPort: 4747 })
  })

  it('reads the folder and the ports', () => {
    expect(parseWorkbenchArgs(['my-game', '--port', '0', '--hub-port', '12'])).toEqual({
      folder: 'my-game',
      port: 0,
      hubPort: 12,
    })
  })

  it.each([
    ['--port', 'x'],
    ['--port', '70000'],
    ['--hub-port', '1.5'],
  ])('refuses %s %s', (name, value) => {
    expect(() => parseWorkbenchArgs([name, value])).toThrow(`${name} must be a number from 0 to 65535`)
  })

  it('refuses a second folder', () => {
    expect(() => parseWorkbenchArgs(['a', 'b'])).toThrow()
  })
})

describe('runWorkbenchCommand', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  const failure = async (args: string[]) => {
    const lines: string[] = []
    vi.spyOn(console, 'error').mockImplementation((line: string) => {
      lines.push(line)
    })
    vi.spyOn(process, 'exit').mockImplementation((code) => {
      throw new Error(`exit ${String(code)}`)
    })
    const error = await runWorkbenchCommand(args).catch((caught: unknown) => caught)
    return { lines, error }
  }

  it('prints the error and the usage for an unknown option, and ends with exit code 2', async () => {
    const { lines, error } = await failure(['--nope'])
    expect((error as Error).message).toBe('exit 2')
    expect(lines[0]).toMatch(/^wishem: Unknown option '--nope'/)
    expect(lines.slice(1)).toEqual([USAGE])
  })

  it('prints the error and the usage for a port that is not a number', async () => {
    const { lines, error } = await failure(['--port', 'x'])
    expect((error as Error).message).toBe('exit 2')
    expect(lines).toEqual(['wishem: --port must be a number from 0 to 65535', USAGE])
  })

  it('prints no usage for a folder that is not a project', async () => {
    const { lines, error } = await failure(['/nonexistent-wishem-folder'])
    expect((error as Error).message).toBe('exit 1')
    expect(lines).toHaveLength(1)
  })
})

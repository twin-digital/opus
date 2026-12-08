import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const root = resolve(import.meta.dirname, '..')
const source = readFileSync(resolve(root, 'scripts', 'e2e-server.ts'), 'utf8')
const ignored = readFileSync(resolve(root, '.gitignore'), 'utf8').split('\n')
const playwrightConfig = readFileSync(resolve(root, 'playwright.config.ts'), 'utf8')
const sliceOf = (from: string, to: string) => {
  const start = source.indexOf(from)
  const end = source.indexOf(to, start)
  return start < 0 || end < 0 ? '' : source.slice(start + from.length, end)
}
const lines = (text: string) => text.split('\n').map((line) => line.trim())
const block = /const modeName =([\s\S]*?)\nconst workbenchViewsCopy/.exec(source)?.[1] ?? ''
const modes = [...block.matchAll(/(?:(\w+) \?\s*|: )'([\w-]+)'/g)].map((match) => ({
  flag: match[1],
  name: match[2],
}))

describe('e2e-server workbench views folders', () => {
  it('gives each mode its own folder', () => {
    const names = modes.map((mode) => mode.name)
    expect(names.length).toBeGreaterThan(8)
    expect(new Set(names).size).toBe(names.length)
  })

  it('has a mode for the agent ring', () => {
    expect(modes.find((mode) => mode.flag === 'withAgentRing')?.name).toBe('agent-ring')
  })

  it('has a mode for the write tools', () => {
    expect(modes.find((mode) => mode.flag === 'withWriteTools')?.name).toBe('write-tools')
  })

  it('has a mode for the wish box with its port, its folders, and its routes', () => {
    expect(modes.find((mode) => mode.flag === 'withWishBox')?.name).toBe('wish-box')
    expect(source).toMatch(/withWishBox \? 4198/)
    for (const name of ['model', 'product', 'scripts', 'views']) {
      expect(source).toContain(`mkdtemp(resolve(root, '.e2e-wish-box-${name}-'))`)
      expect(ignored).toContain(`.e2e-wish-box-${name}-*/`)
    }
    expect(source).toContain("'/__wish-requests'")
    expect(source).toContain("'/__wish-box-syncs'")
  })

  it('has a mode for the stage fit with its own port and its own folders', () => {
    expect(modes.find((mode) => mode.flag === 'withStageFit')?.name).toBe('stage-fit')
    expect(source).toMatch(/withStageFit \? 4201/)
    for (const name of ['model', 'product', 'scripts', 'views']) {
      expect(source).toContain(`mkdtemp(resolve(root, '.e2e-stage-fit-${name}-'))`)
      expect(ignored).toContain(`.e2e-stage-fit-${name}-*/`)
    }
  })

  it('has a mode for the component type panel with its port, its folders, and the routes of the wish box', () => {
    expect(modes.find((mode) => mode.flag === 'withTypePanel')?.name).toBe('type-panel')
    expect(source).toMatch(/withTypePanel \? 4200/)
    for (const name of ['model', 'product', 'scripts', 'views']) {
      expect(source).toContain(`mkdtemp(resolve(root, '.e2e-type-panel-${name}-'))`)
      expect(ignored).toContain(`.e2e-type-panel-${name}-*/`)
    }
    expect(source).toContain("'type-panel'")
    expect(source).toContain("withTypePanel ? 'type-panel' : 'wish-box', 'scripts.json'")
    expect(source).toContain("'fixtures', 'type-panel', 'entity.json'")
    expect(source.match(/'\/__wish-requests'/g)).toHaveLength(1)
    expect(source.match(/'\/__wish-box-syncs'/g)).toHaveLength(1)
  })

  it('has a mode for a list of assets with its port, its folders, and no code of the product', () => {
    expect(modes.find((mode) => mode.flag === 'withAssetList')?.name).toBe('asset-list')
    expect(source).toMatch(/withAssetList \? 4202/)
    for (const name of ['model', 'product']) {
      expect(source).toContain(`mkdtemp(resolve(root, '.e2e-asset-list-${name}-'))`)
      expect(ignored).toContain(`.e2e-asset-list-${name}-*/`)
    }
    expect(source).toMatch(/const withProduct =[^]*withAssetList/)
    expect(source).not.toMatch(/const withProductCode =[^\n]*withAssetList/)
    expect(source).toContain("'fixtures', 'asset-list', 'model'")
  })

  it('has a mode for a list of images with its port, its folders, and no code of the product', () => {
    expect(modes.find((mode) => mode.flag === 'withImageList')?.name).toBe('image-list')
    expect(source).toMatch(/withImageList \? 4205/)
    for (const name of ['model', 'product']) {
      expect(source).toContain(`mkdtemp(resolve(root, '.e2e-image-list-${name}-'))`)
      expect(ignored).toContain(`.e2e-image-list-${name}-*/`)
    }
    expect(lines(sliceOf('const withProduct =\n', '\n\n'))).toContain('withImageList ||')
    expect(source).not.toMatch(/const withProductCode =[^\n]*withImageList/)
    expect(source).toContain("'fixtures', 'image-list', 'model'")
    expect(playwrightConfig).toContain("const IMAGE_LIST_URL = 'http://127.0.0.1:4205'")
    expect(playwrightConfig).toContain("server('node scripts/e2e-server.ts --image-list', IMAGE_LIST_URL),")
    expect(playwrightConfig).toContain('baseURL: IMAGE_LIST_URL,')
  })

  it('has a mode for the packages with its port, its folders, and its routes', () => {
    expect(modes.find((mode) => mode.flag === 'withPackages')?.name).toBe('packages')
    expect(source).toMatch(/withPackages \? 4199/)
    for (const name of ['model', 'product', 'scripts', 'views', 'project']) {
      expect(source).toContain(`mkdtemp(resolve(root, '.e2e-packages-${name}-'))`)
      expect(ignored).toContain(`.e2e-packages-${name}-*/`)
    }
    for (const route of ['/__packages-hold', '/__packages-release', '/__packages-info']) {
      expect(source.match(new RegExp(`'${route}'`, 'g'))).toHaveLength(1)
    }
  })

  it('has a mode for the agent packages with its port, its folders, and its scripts', () => {
    expect(modes.find((mode) => mode.flag === 'withAgentPackages')?.name).toBe('agent-packages')
    expect(source).toMatch(/withAgentPackages \? 4204/)
    for (const name of ['model', 'product', 'views', 'project']) {
      expect(source).toContain(`mkdtemp(resolve(root, '.e2e-agent-packages-${name}-'))`)
      expect(ignored).toContain(`.e2e-agent-packages-${name}-*/`)
    }
    expect(source).toContain("'fixtures', 'agent-packages', 'scripts.json'")
    expect(source).toContain('createWishBoxAdapter(')
  })

  it('has a mode for the secrets with its port, its fixture, and its route', () => {
    expect(modes.find((mode) => mode.flag === 'withSecrets')?.name).toBe('secrets')
    expect(source).toMatch(/withSecrets \? 4206/)
    expect(source).toContain("'fixtures', 'secrets', 'workbench'")
    expect(source.match(/'\/__secrets-info'/g)).toHaveLength(1)
    expect(ignored).toContain('.e2e-secrets-model/')
    expect(ignored).toContain('.e2e-secrets-scripts/')
    expect(ignored).toContain('.e2e-secrets-product/')
  })

  it('has a mode for the project views with its port, its folders, and its two projects', () => {
    expect(modes.find((mode) => mode.flag === 'withProjectViews')?.name).toBe('project-views')
    expect(source).toMatch(/withProjectViews \? 4207/)
    for (const folder of ['model', 'views', 'wb-views']) {
      expect(ignored).toContain(`.e2e-project-views-${folder}/`)
    }
    for (const folder of ['model', 'views']) {
      const removed = source.indexOf(
        `await rm(project${folder === 'model' ? 'Model' : 'Views'}Copy, { recursive: true, force: true })`,
      )
      const made = source.indexOf(`resolve(fixture, '${folder}'), project${folder === 'model' ? 'Model' : 'Views'}Copy`)
      expect(removed).toBeGreaterThan(0)
      expect(made).toBeGreaterThan(removed)
    }
    expect(source).toContain("'fixtures', 'project-views'")
    expect(source).toMatch(/views: withProjectViews \? projectViewsCopy : workbenchViewsCopy,/)
    expect(playwrightConfig).toContain("const PROJECT_VIEWS_URL = 'http://127.0.0.1:4207'")
    expect(playwrightConfig).toContain("server('node scripts/e2e-server.ts --project-views', PROJECT_VIEWS_URL),")
    expect(playwrightConfig).toContain("testMatch: 'project-views.guide.spec.ts',")
    expect(playwrightConfig).toContain("testMatch: 'project-views-files.guide.spec.ts',")
    expect(playwrightConfig.match(/baseURL: PROJECT_VIEWS_URL,/g)).toHaveLength(2)
  })

  it('has a mode for the tasks with its port, its folder, and no server of the config', () => {
    expect(modes.find((mode) => mode.flag === 'withTasks')?.name).toBe('tasks')
    expect(source).toMatch(/withTasks \? 4208/)
    expect(source).toContain("'tasks-root': { type: 'string' }")
    expect(source).toContain("owned(await mkdtemp(resolve(root, '.e2e-tasks-')))")
    expect(source).toContain("'fixtures', 'tasks-status'")
    expect(ignored).toContain('.e2e-tasks-*/')
    expect(playwrightConfig).toContain("const TASKS_URL = 'http://127.0.0.1:4208'")
    expect(playwrightConfig).toContain('baseURL: TASKS_URL,')
    expect(playwrightConfig).not.toContain('e2e-server.ts --tasks')
  })

  it('gives the check of the fixture the text of its view file', () => {
    const fixture = resolve(root, 'tests', 'fixtures', 'project-views')
    const calls = JSON.parse(readFileSync(resolve(fixture, 'calls', 'check-note.json'), 'utf8')) as {
      arguments: { code: string }
    }[]
    expect(calls[0]?.arguments.code).toBe(readFileSync(resolve(fixture, 'views', 'Note.tsx'), 'utf8'))
  })

  it('gives each mode its own secret store file outside the default place', () => {
    expect(source).toContain('mkdtemp(resolve(root, `.e2e-${modeName}-secrets-`))')
    expect(source).toContain("resolve(secretsFolder, 'secrets.json')")
    expect(source).toMatch(/^ {2}secretsFile,$/m)
    expect(source).not.toMatch(/\.wishem/)
    expect(ignored).toContain('.e2e-*-secrets-*/')
  })

  it('ignores the folder of each mode in git', () => {
    for (const mode of modes) {
      expect(ignored).toContain(`.e2e-${mode.name}-wb-views/`)
    }
  })

  it('removes the workbench views folder, makes it again, and copies no view file into it', () => {
    const removed = source.indexOf('await rm(workbenchViewsCopy, { recursive: true, force: true })')
    const made = source.indexOf('await mkdir(workbenchViewsCopy, { recursive: true })')
    expect(removed).toBeGreaterThan(0)
    expect(made).toBeGreaterThan(removed)
    expect(source).not.toMatch(/cp\(resolve\(root, 'src', 'views'\), workbenchViewsCopy/)
  })

  it('leaves the workbench views folder empty after a start with a stale file in it', { timeout: 90_000 }, async () => {
    const START_MS = 30_000
    const CLOSE_MS = 15_000
    const folder = resolve(root, '.e2e-base-wb-views')
    mkdirSync(folder, { recursive: true })
    writeFileSync(resolve(folder, 'Stale.tsx'), 'export default () => null\n')
    const child = spawn('node', [resolve(root, 'scripts', 'e2e-server.ts'), '--port', '0'], {
      cwd: root,
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    let output = ''
    const exited = new Promise<void>((done) => {
      child.once('exit', () => {
        done()
      })
    })
    const within = <T>(what: string, promise: Promise<T>, ms: number) =>
      new Promise<T>((done, fail) => {
        const timer = setTimeout(() => {
          fail(new Error(`no ${what} in ${String(ms)} ms: ${output}`))
        }, ms)
        promise.then(done, fail).finally(() => {
          clearTimeout(timer)
        })
      })
    try {
      const ready = new Promise<void>((done, fail) => {
        const onData = (chunk: Buffer) => {
          output += chunk.toString()
          if (output.includes('wishem: workbench at')) {
            done()
          }
        }
        child.stdout.on('data', onData)
        child.stderr.on('data', onData)
        child.once('exit', () => {
          fail(new Error(`the server stopped: ${output}`))
        })
      })
      await within('start', ready, START_MS)
      expect(existsSync(folder)).toBe(true)
      expect(readdirSync(folder)).toEqual([])
    } finally {
      child.kill('SIGTERM')
      await within('close', exited, CLOSE_MS).catch(() => child.kill('SIGKILL'))
    }
  })
})

describe('e2e-server signal handlers', () => {
  it('are in place before the first new folder', () => {
    const firstFolder = source.indexOf('await mkdtemp(')
    for (const signal of ['SIGINT', 'SIGTERM']) {
      const handler = source.indexOf(`process.on('${signal}', stop)`)
      expect(handler).toBeGreaterThan(-1)
      expect(handler).toBeLessThan(firstFolder)
    }
  })
})

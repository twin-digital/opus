// @vitest-environment node
import { spawn, type ChildProcess } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'
import { agentInputs, newWishId, type AgentPart } from '@thrashplay/wishem-agent'
import type { Model } from '@thrashplay/wishem-core'
import { openLink, webSocketChannel, type RemoteLink } from '@thrashplay/wishem-hub'
import { builtInDefinitions } from '@thrashplay/wishem-image-pipeline'
import { buildInputs, type BuildPart } from '@thrashplay/wishem-product-build/part'
import { exportInputs, type ExportPart } from '@thrashplay/wishem-windows-export/part'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { endServer, FOLDER_LINE, runEach } from '../tests/server-cleanup.js'

const root = resolve(import.meta.dirname, '..')
const source = readFileSync(resolve(root, 'scripts', 'e2e-server.ts'), 'utf8')
const ignored = readFileSync(resolve(root, '.gitignore'), 'utf8').split('\n')
const playwrightConfig = readFileSync(resolve(root, 'playwright.config.ts'), 'utf8')
const tasksSupport = readFileSync(resolve(root, 'tests', 'tasks-support.ts'), 'utf8')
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

  it('has a mode for the wish box with its folders, and its routes', () => {
    expect(modes.find((mode) => mode.flag === 'withWishBox')?.name).toBe('wish-box')
    for (const name of ['model', 'product', 'scripts', 'views']) {
      expect(source).toContain(`mkdtemp(resolve(root, '.e2e-wish-box-${name}-'))`)
      expect(ignored).toContain(`.e2e-wish-box-${name}-*/`)
    }
    expect(source).toContain("'/__wish-requests'")
    expect(source).toContain("'/__wish-box-syncs'")
  })

  it('has a mode for the stage fit with its own folders', () => {
    expect(modes.find((mode) => mode.flag === 'withStageFit')?.name).toBe('stage-fit')
    for (const name of ['model', 'product', 'scripts', 'views']) {
      expect(source).toContain(`mkdtemp(resolve(root, '.e2e-stage-fit-${name}-'))`)
      expect(ignored).toContain(`.e2e-stage-fit-${name}-*/`)
    }
  })

  it('has a mode for the code editor with its own folders', () => {
    expect(modes.find((mode) => mode.flag === 'withCodeEdit')?.name).toBe('code-edit')
    for (const name of ['model', 'product', 'scripts', 'views']) {
      expect(source).toContain(`mkdtemp(resolve(root, '.e2e-code-edit-${name}-'))`)
      expect(ignored).toContain(`.e2e-code-edit-${name}-*/`)
    }
    expect(playwrightConfig).toContain("server('code-edit'),")
    expect(playwrightConfig).toContain("baseURL: e2eUrl('code-edit'),")
  })

  it('has a mode for the new code with its own folders, and the fixture of the product', () => {
    expect(modes.find((mode) => mode.flag === 'withNewCode')?.name).toBe('new-code')
    for (const name of ['model', 'product', 'scripts', 'views']) {
      expect(source).toContain(`mkdtemp(resolve(root, '.e2e-new-code-${name}-'))`)
      expect(ignored).toContain(`.e2e-new-code-${name}-*/`)
    }
    expect(source).toContain("'fixtures', 'new-code', 'model'")
    expect(playwrightConfig).toContain("server('new-code'),")
    expect(playwrightConfig).toContain("baseURL: e2eUrl('new-code'),")
  })

  it('has a mode for the input map with its own folders, and a product with no input map', () => {
    expect(modes.find((mode) => mode.flag === 'withInputMap')?.name).toBe('input-map')
    for (const name of ['model', 'product', 'scripts', 'views']) {
      expect(source).toContain(`mkdtemp(resolve(root, '.e2e-input-map-${name}-'))`)
      expect(ignored).toContain(`.e2e-input-map-${name}-*/`)
    }
    expect(source).toContain("!source.endsWith('.input.json')")
    expect(playwrightConfig).toContain("server('input-map'),")
    expect(playwrightConfig).toContain("baseURL: e2eUrl('input-map'),")
  })

  it('has a mode for the run keys with its own folders, and the fixture of the input map', () => {
    expect(modes.find((mode) => mode.flag === 'withRunKeys')?.name).toBe('run-keys')
    for (const name of ['model', 'product', 'scripts', 'views']) {
      expect(source).toContain(`mkdtemp(resolve(root, '.e2e-run-keys-${name}-'))`)
      expect(ignored).toContain(`.e2e-run-keys-${name}-*/`)
    }
    expect(source).toContain('withInputMap || withRunKeys')
    expect(playwrightConfig).toContain("server('run-keys'),")
    expect(playwrightConfig).toContain("baseURL: e2eUrl('run-keys'),")
  })

  it('has a mode for the stage keys with its own folders, and the views of the two products', () => {
    expect(modes.find((mode) => mode.flag === 'withStageKeys')?.name).toBe('stage-keys')
    for (const name of ['model', 'product', 'scripts', 'views']) {
      expect(source).toContain(`mkdtemp(resolve(root, '.e2e-stage-keys-${name}-'))`)
      expect(ignored).toContain(`.e2e-stage-keys-${name}-*/`)
    }
    expect(source).toContain('withInputMap || withRunKeys || withStageKeys')
    expect(source).toContain("'fixtures', 'stage-keys', 'RunnerA.tsx'")
    expect(playwrightConfig).toContain("server('stage-keys'),")
    expect(playwrightConfig).toContain("baseURL: e2eUrl('stage-keys'),")
  })

  it('has a mode for the selection on the stage with its own folders and its fixture', () => {
    expect(modes.find((mode) => mode.flag === 'withStageSelect')?.name).toBe('stage-select')
    for (const name of ['model', 'product', 'scripts', 'views']) {
      expect(source).toContain(`mkdtemp(resolve(root, '.e2e-stage-select-${name}-'))`)
      expect(ignored).toContain(`.e2e-stage-select-${name}-*/`)
    }
    expect(source).toContain("'fixtures', 'stage-select'")
    expect(playwrightConfig).toContain("server('stage-select'),")
    expect(playwrightConfig).toContain("baseURL: e2eUrl('stage-select'),")
  })

  it('has a mode for the component type panel with its folders, and the routes of the wish box', () => {
    expect(modes.find((mode) => mode.flag === 'withTypePanel')?.name).toBe('type-panel')
    for (const name of ['model', 'product', 'scripts', 'views']) {
      expect(source).toContain(`mkdtemp(resolve(root, '.e2e-type-panel-${name}-'))`)
      expect(ignored).toContain(`.e2e-type-panel-${name}-*/`)
    }
    expect(source).toContain("'type-panel'")
    expect(source).toContain("withTypePanel ? 'type-panel' : 'wish-box'")
    expect(source).toContain("'fixtures', folder, 'scripts.json'")
    expect(source).toContain("'fixtures', 'type-panel', 'entity.json'")
    expect(source.match(/'\/__wish-requests'/g)).toHaveLength(1)
    expect(source.match(/'\/__wish-box-syncs'/g)).toHaveLength(1)
  })

  it('has a mode for the selection of a problem with its folders, its fixtures, and its project', () => {
    expect(modes.find((mode) => mode.flag === 'withProblemSelection')?.name).toBe('problem-selection')
    for (const name of ['model', 'product', 'scripts', 'views']) {
      expect(source).toContain(`mkdtemp(resolve(root, '.e2e-problem-selection-${name}-'))`)
      expect(ignored).toContain(`.e2e-problem-selection-${name}-*/`)
    }
    expect(source).toContain("'fixtures', 'problem-selection', 'additions.json'")
    expect(source).toContain("'fixtures', 'problem-selection', 'problems.json'")
    expect(source).toContain("'/__problem-selection-clear'")
    expect(playwrightConfig).toContain("server('problem-selection'),")
    expect(playwrightConfig).toContain("baseURL: e2eUrl('problem-selection'),")
  })

  it('has a mode for the filters of the problems with its folders, its fixtures, and its project', () => {
    expect(modes.find((mode) => mode.flag === 'withProblemFilters')?.name).toBe('problem-filters')
    for (const name of ['model', 'product', 'scripts', 'views']) {
      expect(source).toContain(`mkdtemp(resolve(root, '.e2e-problem-filters-${name}-'))`)
      expect(ignored).toContain(`.e2e-problem-filters-${name}-*/`)
    }
    expect(source).toContain("'fixtures', 'problem-filters', 'additions.json'")
    expect(source).toContain("'fixtures', 'problem-filters', 'problems.json'")
    expect(playwrightConfig).toContain("server('problem-filters'),")
    expect(playwrightConfig).toContain("baseURL: e2eUrl('problem-filters'),")
  })

  it('has a mode for the tool tabs with its folders, its fixture, and its project', () => {
    expect(modes.find((mode) => mode.flag === 'withToolTabs')?.name).toBe('tool-tabs')
    for (const name of ['model', 'product', 'scripts', 'views']) {
      expect(source).toContain(`mkdtemp(resolve(root, '.e2e-tool-tabs-${name}-'))`)
      expect(ignored).toContain(`.e2e-tool-tabs-${name}-*/`)
    }
    expect(source).toContain("'fixtures', 'tool-tabs', 'model'")
    expect(source).toContain("'fixtures', 'tool-tabs', 'views'), workbenchViewsCopy")
    expect(playwrightConfig).toContain("server('tool-tabs'),")
    expect(playwrightConfig).toContain("baseURL: e2eUrl('tool-tabs'),")
  })

  it('has a mode for a list of assets with its folders, and no code of the product', () => {
    expect(modes.find((mode) => mode.flag === 'withAssetList')?.name).toBe('asset-list')
    for (const name of ['model', 'product']) {
      expect(source).toContain(`mkdtemp(resolve(root, '.e2e-asset-list-${name}-'))`)
      expect(ignored).toContain(`.e2e-asset-list-${name}-*/`)
    }
    expect(source).toMatch(/const withProduct =[^]*withAssetList/)
    expect(source).not.toMatch(/const withProductCode =[^\n]*withAssetList/)
    expect(source).toContain("'fixtures', 'asset-list', 'model'")
  })

  it('has a mode for a list of images with its folders, and no code of the product', () => {
    expect(modes.find((mode) => mode.flag === 'withImageList')?.name).toBe('image-list')
    for (const name of ['model', 'product']) {
      expect(source).toContain(`mkdtemp(resolve(root, '.e2e-image-list-${name}-'))`)
      expect(ignored).toContain(`.e2e-image-list-${name}-*/`)
    }
    expect(lines(sliceOf('const withProduct =\n', '\n\n'))).toContain('withImageList ||')
    expect(source).not.toMatch(/const withProductCode =[^\n]*withImageList/)
    expect(source).toContain("'fixtures', 'image-list', 'model'")
    expect(playwrightConfig).toContain("server('image-list'),")
    expect(playwrightConfig).toContain("baseURL: e2eUrl('image-list'),")
  })

  it('has a mode for the packages with its folders, and its routes', () => {
    expect(modes.find((mode) => mode.flag === 'withPackages')?.name).toBe('packages')
    for (const name of ['model', 'product', 'scripts', 'views', 'project']) {
      expect(source).toContain(`mkdtemp(resolve(root, '.e2e-packages-${name}-'))`)
      expect(ignored).toContain(`.e2e-packages-${name}-*/`)
    }
    for (const route of ['/__packages-hold', '/__packages-release', '/__packages-info']) {
      expect(source.match(new RegExp(`'${route}'`, 'g'))).toHaveLength(1)
    }
  })

  it('has a mode for the agent packages with its folders, and its scripts', () => {
    expect(modes.find((mode) => mode.flag === 'withAgentPackages')?.name).toBe('agent-packages')
    for (const name of ['model', 'product', 'views', 'project']) {
      expect(source).toContain(`mkdtemp(resolve(root, '.e2e-agent-packages-${name}-'))`)
      expect(ignored).toContain(`.e2e-agent-packages-${name}-*/`)
    }
    expect(source).toContain("'fixtures', 'agent-packages', 'scripts.json'")
    expect(source).toContain('createWishBoxAdapter(')
  })

  it('has a mode for the secrets with its fixture, and its route', () => {
    expect(modes.find((mode) => mode.flag === 'withSecrets')?.name).toBe('secrets')
    expect(source).toContain("'fixtures', 'secrets', 'workbench'")
    expect(source.match(/'\/__secrets-info'/g)).toHaveLength(1)
    expect(ignored).toContain('.e2e-secrets-model/')
    expect(ignored).toContain('.e2e-secrets-scripts/')
    expect(ignored).toContain('.e2e-secrets-product/')
  })

  it('has a mode for the project views with its folders, and its two projects', () => {
    expect(modes.find((mode) => mode.flag === 'withProjectViews')?.name).toBe('project-views')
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
    expect(playwrightConfig).toContain("server('project-views'),")
    expect(playwrightConfig).toContain("testMatch: 'project-views.guide.spec.ts',")
    expect(playwrightConfig).toContain("testMatch: 'project-views-files.guide.spec.ts',")
    expect(playwrightConfig.match(/baseURL: e2eUrl\('project-views'\),/g)).toHaveLength(2)
  })

  it('has a mode for the view problems with its four folders, removed at the stop', () => {
    expect(modes.find((mode) => mode.flag === 'withViewProblems')?.name).toBe('view-problems')
    for (const name of ['model', 'product', 'scripts', 'views']) {
      expect(source).toContain(`owned(resolve(root, '.e2e-view-problems-${name}'))`)
      expect(ignored).toContain(`.e2e-view-problems-${name}/`)
    }
    expect(ignored).toContain('.e2e-view-problems-wb-views/')
    expect(source).toContain(
      'const withRun = values.run === true || withStageSend || withRefsWrite || withViewProblems',
    )
    expect(playwrightConfig).toContain("server('view-problems'),")
    expect(playwrightConfig).toContain("testMatch: 'view-problems.guide.spec.ts',")
    expect(playwrightConfig).toContain("baseURL: e2eUrl('view-problems'),")
    expect(playwrightConfig).toContain("'view-problems': ['workbench'],")
  })

  it('has a mode for the run problems with its own folders, and the fixture run-problems', () => {
    expect(modes.find((mode) => mode.flag === 'withRunProblems')?.name).toBe('run-problems')
    for (const name of ['model', 'product', 'scripts', 'views']) {
      expect(source).toContain(`mkdtemp(resolve(root, '.e2e-run-problems-${name}-'))`)
      expect(ignored).toContain(`.e2e-run-problems-${name}-*/`)
    }
    expect(ignored).toContain('.e2e-run-problems-wb-views/')
    expect(source).toContain("'/__run-problems-folders'")
    expect(playwrightConfig).toContain("server('run-problems'),")
    expect(playwrightConfig).toContain("testMatch: 'run-problems.guide.spec.ts',")
    expect(playwrightConfig).toContain("baseURL: e2eUrl('run-problems'),")
    expect(playwrightConfig).toContain("'run-problems': ['workbench'],")
  })

  it('has a mode for the tasks with its folder, and no server of the config', () => {
    expect(modes.find((mode) => mode.flag === 'withTasks')?.name).toBe('tasks')
    expect(source).toContain("'tasks-root': { type: 'string' }")
    expect(source).toContain("owned(await mkdtemp(resolve(root, '.e2e-tasks-')))")
    expect(source).toContain("'fixtures', 'tasks-status'")
    expect(ignored).toContain('.e2e-tasks-*/')
    expect(playwrightConfig).not.toContain("e2eUrl('tasks')")
    expect(tasksSupport).toContain('await freePorts(1)')
    expect(playwrightConfig).not.toContain("server('tasks')")
  })

  it('has a mode for the wish of a task with its folders, and no server of the config', () => {
    expect(modes.find((mode) => mode.flag === 'withTaskWish')?.name).toBe('task-wish')
    expect(source).toContain("service: { type: 'string' }")
    for (const name of ['model', 'product', 'scripts', 'views']) {
      expect(source).toContain(`mkdtemp(resolve(root, '.e2e-task-wish-${name}-'))`)
      expect(ignored).toContain(`.e2e-task-wish-${name}-*/`)
    }
    expect(playwrightConfig).not.toContain("e2eUrl('task-wish')")
    expect(tasksSupport).toContain('await freePorts(1)')
    expect(playwrightConfig).not.toContain("server('task-wish')")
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

describe('e2e-server --tasks-fixture', () => {
  const START_MS = 30_000
  const CLOSE_MS = 15_000
  const REFUSE_MS = 15_000
  const fixtures = resolve(root, 'tests', 'fixtures')
  const children: ChildProcess[] = []
  let folder = ''

  beforeEach(() => {
    folder = mkdtempSync(resolve(tmpdir(), 'e2e-tasks-fixture-'))
  })

  afterEach(() => {
    for (const child of children.splice(0)) {
      try {
        process.kill(-(child.pid as number), 'SIGKILL')
      } catch {
        // The group is gone.
      }
    }
    rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
  })

  const within = <T>(promise: Promise<T>, what: string, ms: number) =>
    new Promise<T>((done, fail) => {
      const timer = setTimeout(() => {
        fail(new Error(`no ${what} in ${String(ms)} ms`))
      }, ms)
      promise.then(done, fail).finally(() => {
        clearTimeout(timer)
      })
    })

  const run = (args: string[]) => {
    const child = spawn('node', [resolve(root, 'scripts', 'e2e-server.ts'), '--port', '0', ...args], {
      cwd: root,
      stdio: ['ignore', 'pipe', 'pipe'],
      detached: true,
    })
    children.push(child)
    let output = ''
    const exit = new Promise<number | null>((done) => child.once('close', done))
    const ready = new Promise<void>((done, fail) => {
      const onData = (chunk: Buffer) => {
        output += chunk.toString()
        if (/^wishem: workbench at \S+$/m.test(output)) {
          done()
        }
      }
      child.stdout.on('data', onData)
      child.stderr.on('data', onData)
      void exit.then(() => {
        fail(new Error(`the server stopped: ${output}`))
      })
    })
    ready.catch(() => undefined)
    return { child, exit, ready, lines: () => output.split('\n') }
  }

  const startAndStop = async (args: string[]) => {
    const server = run(args)
    await within(server.ready, 'start', START_MS)
    process.kill(-(server.child.pid as number), 'SIGTERM')
    await within(server.exit, 'close', CLOSE_MS)
    return server.lines()
  }

  const json = (...path: string[]) => JSON.parse(readFileSync(resolve(...path), 'utf8')) as unknown

  it('copies the fixture of the milestone and the product of tasks-status', { timeout: 50_000 }, async () => {
    const lines = await startAndStop(['--tasks', '--tasks-fixture', 'tasks-milestone', '--tasks-root', folder])
    // The start adds the stage types of Wishem to the model.
    expect(readdirSync(resolve(folder, 'workbench', 'model', 'definitions')).sort()).toEqual(
      [...builtInDefinitions.map(({ id }) => `${id}.json`), 'generator.json', 'trim.json'].sort(),
    )
    expect(existsSync(resolve(folder, 'workbench', 'scripts', 'Trim.ts'))).toBe(true)
    expect(existsSync(resolve(folder, 'workbench', 'views', 'Trim.tsx'))).toBe(true)
    expect(json(folder, 'product', 'model', 'state.json')).toEqual(
      json(fixtures, 'tasks-status', 'product', 'model', 'state.json'),
    )
    expect(lines).toContain(`wishem: secret store at ${resolve(folder, 'store', 'secrets.json')}`)
  })

  it(
    'copies the fixture into a root that holds only a facts file, and keeps that file',
    { timeout: 50_000 },
    async () => {
      const facts = resolve(folder, 'workbench', 'model', '.wishem', 'tasks.json')
      mkdirSync(resolve(facts, '..'), { recursive: true })
      writeFileSync(facts, '{')
      await startAndStop(['--tasks', '--tasks-root', folder])
      expect(json(folder, 'workbench', 'model', 'state.json')).toEqual(
        json(fixtures, 'tasks-status', 'workbench', 'model', 'state.json'),
      )
      expect(existsSync(resolve(folder, 'workbench', 'scripts', 'Generator.ts'))).toBe(true)
      expect(readFileSync(facts, 'utf8')).toBe('{')
    },
  )

  it('keeps a changed model and the store file of a root at each start', { timeout: 95_000 }, async () => {
    const args = ['--tasks', '--tasks-fixture', 'tasks-milestone', '--tasks-root', folder]
    const store = resolve(folder, 'store', 'secrets.json')
    mkdirSync(resolve(folder, 'store'), { mode: 0o700 })
    const secrets = `${JSON.stringify({ version: 1, secrets: { 'fake-image': 'kept' } })}\n`
    writeFileSync(store, secrets, { mode: 0o600 })
    await startAndStop(args)
    const state = resolve(folder, 'workbench', 'model', 'state.json')
    const changed = readFileSync(state, 'utf8').replace('"a slime"', '"a changed slime"')
    expect(changed).toContain('a changed slime')
    writeFileSync(state, changed)
    await startAndStop(args)
    expect(readFileSync(state, 'utf8')).toContain('"a changed slime"')
    expect(readFileSync(store, 'utf8')).toBe(secrets)
  })

  it.each([
    [
      ['--tasks', '--tasks-fixture', 'other'],
      'e2e-server: --tasks-fixture must be tasks-status, tasks-milestone, motion, or run-asset',
    ],
    [['--tasks-fixture', 'tasks-milestone'], 'e2e-server: --tasks-fixture needs --tasks'],
  ])(
    'exits with 2 and makes no folder for %j',
    async (args, line) => {
      const tasksRoot = resolve(folder, 'never')
      const server = run([...args, '--tasks-root', tasksRoot])
      expect(await within(server.exit, 'exit', REFUSE_MS)).toBe(2)
      expect(server.lines()).toContain(line)
      expect(existsSync(tasksRoot)).toBe(false)
      expect(source.indexOf(line)).toBeGreaterThan(-1)
      expect(source.indexOf(line)).toBeLessThan(source.indexOf('await mkdtemp('))
    },
    25_000,
  )
})

describe('e2e-server --task-wish', () => {
  const START_MS = 30_000
  const LINK_MS = 10_000
  const WISH_MS = 30_000
  const CLOSE_MS = 15_000
  const REFUSE_MS = 15_000
  const HOOK_MS = 30_000
  const SERVICE = 'http://127.0.0.1:1'
  const servers: { child: ChildProcess; output: () => string }[] = []
  const links: RemoteLink[] = []

  afterEach(async () => {
    await runEach([
      ...links.splice(0).map((link) => () => {
        link.close()
      }),
      ...servers.splice(0).map((server) => () => endServer(server.child, server.output, CLOSE_MS)),
    ])
  }, HOOK_MS)

  const within = <T>(promise: Promise<T>, what: string, ms: number) =>
    new Promise<T>((done, fail) => {
      const timer = setTimeout(() => {
        fail(new Error(`no ${what} in ${String(ms)} ms`))
      }, ms)
      promise.then(done, fail).finally(() => {
        clearTimeout(timer)
      })
    })

  const run = (args: string[]) => {
    const child = spawn('node', [resolve(root, 'scripts', 'e2e-server.ts'), ...args], {
      cwd: root,
      stdio: ['ignore', 'pipe', 'pipe'],
      detached: true,
    })
    let output = ''
    servers.push({ child, output: () => output })
    const exit = new Promise<number | null>((done) => child.once('close', done))
    const ready = new Promise<string>((done, fail) => {
      const onData = (chunk: Buffer) => {
        output += chunk.toString()
        const url = /^wishem: workbench at (\S+)$/m.exec(output)?.[1]
        if (url !== undefined) {
          done(url)
        }
      }
      child.stdout.on('data', onData)
      child.stderr.on('data', onData)
      void exit.then(() => {
        fail(new Error(`the server stopped: ${output}`))
      })
    })
    ready.catch(() => undefined)
    return { child, exit, ready, output: () => output }
  }

  /**
   * Sends the wish through the link, and gives the link when the wish is done.
   */
  const wishThrough = async (url: string) => {
    const channel = await webSocketChannel(new WebSocket(new URL('link', url.replace(/^http/, 'ws'))))
    const link = await openLink(channel, [
      { id: 'modes', kind: 'input' },
      { id: 'modes-watch', kind: 'output' },
    ])
    links.push(link)
    const wish = newWishId()
    const { modes: input, 'modes-watch': output } = link.ports
    const status = () => (output.read().agent as AgentPart).wishes.find((entry) => entry.wish === wish)?.status
    const done = new Promise<void>((resolveDone) => {
      output.subscribe(() => {
        if (status() === 'done') {
          resolveDone()
        }
      })
    })
    const sent = await input.submit(
      agentInputs.wish({ wish, text: 'make a picture maker', place: { kind: 'wish-box' } }),
    )
    expect(sent).toMatchObject({ ok: true })
    await done
    return output
  }

  it('puts --service into the calls, and removes its folders at the stop', { timeout: 120_000 }, async () => {
    const server = run(['--task-wish', '--service', SERVICE, '--port', '0'])
    const url = await within(server.ready, 'start', START_MS)
    const response = await fetch(new URL('__wish-requests', url), { signal: AbortSignal.timeout(LINK_MS) })
    const { folders } = (await response.json()) as { folders: Record<string, string> }
    expect(Object.keys(folders).sort()).toEqual(['model', 'product', 'scripts', 'views'])
    for (const [name, folder] of Object.entries(folders)) {
      expect(folder).toContain(`.e2e-task-wish-${name}-`)
      expect(existsSync(folder)).toBe(true)
    }
    const told = server
      .output()
      .split('\n')
      .filter((line) => line.startsWith(FOLDER_LINE))
      .map((line) => line.slice(FOLDER_LINE.length))
    expect(told).toEqual(expect.arrayContaining(Object.values(folders)))
    expect(told.filter((folder) => /\.e2e-task-wish-(secrets|vite-cache)-/.test(folder))).toHaveLength(2)

    const output = await within(wishThrough(url), 'end of the wish', WISH_MS)
    const values = (output.read().store as Model).entities
      .flatMap((entity) => entity.components)
      .flatMap((component) => Object.values(component.fields))
    expect(values).toEqual(['a slime', `${SERVICE}/v2/create-image-pixen`])
    expect(existsSync(resolve(folders.scripts, 'Picture.ts'))).toBe(true)
    expect(existsSync(resolve(folders.views, 'Picture.tsx'))).toBe(true)

    process.kill(-(server.child.pid as number), 'SIGTERM')
    expect(await within(server.exit, 'close', CLOSE_MS)).toBe(0)
    expect(Object.values(folders).filter((folder) => existsSync(folder))).toEqual([])
  })

  it('fails and names the port of --port when the port is in use', { timeout: 50_000 }, async () => {
    // The test holds the port, so the failed start names it.
    const holder = createServer()
    await new Promise<void>((done) => holder.listen(0, '127.0.0.1', done))
    const { port } = holder.address() as { port: number }
    try {
      const server = run(['--task-wish', '--service', SERVICE, '--port', String(port)])
      expect(await within(server.exit, 'exit', START_MS)).toBe(1)
      expect(server.output().split('\n')).toContain(`wishem: port ${String(port)} is in use`)
    } finally {
      holder.close()
    }
  })

  it('exits with 2 and makes no folder with no --service', async () => {
    const server = run(['--task-wish', '--port', '0'])
    expect(await within(server.exit, 'exit', REFUSE_MS)).toBe(2)
    const line = 'e2e-server: --task-wish needs --service'
    expect(server.output().split('\n')).toContain(line)
    expect(source.indexOf(line)).toBeGreaterThan(-1)
    expect(source.indexOf(line)).toBeLessThan(source.indexOf('await mkdtemp('))
  }, 25_000)
})

describe('e2e-server --project-build', () => {
  const START_MS = 90_000
  const BUILD_MS = 120_000
  const LINK_MS = 10_000
  const EXPORT_MS = 60_000
  const CLOSE_MS = 15_000
  const HOOK_MS = 30_000
  let temp = ''
  let server: { child: ChildProcess; output: () => string } | undefined
  let link: RemoteLink | undefined

  beforeEach(() => {
    temp = mkdtempSync(resolve(tmpdir(), 'e2e-project-build-'))
  })

  afterEach(async () => {
    await runEach([
      () => {
        link?.close()
        link = undefined
      },
      () => (server === undefined ? undefined : endServer(server.child, server.output, CLOSE_MS)),
      () => {
        server = undefined
        rmSync(temp, { recursive: true, force: true })
      },
    ])
  }, HOOK_MS)

  const until = (check: () => boolean, what: string, ms: number) =>
    vi.waitFor(
      () => {
        if (server !== undefined && server.child.exitCode !== null) {
          throw new Error(`the server stopped before ${what}:\n${server.output()}`)
        }
        if (!check()) {
          throw new Error(`no ${what} in ${String(ms)} ms`)
        }
      },
      { timeout: ms, interval: 50 },
    )

  it('has the mode, its options, and the ignored folders', () => {
    expect(modes.find((mode) => mode.flag === 'withProjectBuild')?.name).toBe('project-build')
    expect(source).toContain("'build-root': { type: 'string' }")
    expect(source).toContain("'hold-build': { type: 'string' }")
    expect(ignored).toContain('.e2e-project-build-*/')
    expect(ignored).toContain('.e2e-project-build-wb-views/')
    expect(playwrightConfig).toContain("name: 'project-build'")
    expect(playwrightConfig).toContain("baseURL: e2eUrl('project-build'),")
    expect(playwrightConfig).not.toContain("server('project-build')")
  })

  it(
    'copies the project, holds the build until the file exists, and then builds',
    { timeout: Math.round((START_MS + BUILD_MS + LINK_MS + CLOSE_MS) * 1.2) },
    async () => {
      const release = resolve(temp, 'release')
      const child = spawn(
        'node',
        [
          resolve(root, 'scripts', 'e2e-server.ts'),
          '--project-build',
          '--build-root',
          temp,
          '--hold-build',
          release,
          '--port',
          '0',
        ],
        { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], detached: true },
      )
      let output = ''
      server = { child, output: () => output }
      for (const stream of [child.stdout, child.stderr]) {
        stream.on('data', (chunk: Buffer) => {
          output += chunk.toString()
        })
      }
      await until(() => /^wishem: workbench at \S+$/m.test(output), 'start', START_MS)
      const url = /^wishem: workbench at (\S+)$/m.exec(output)?.[1] ?? ''
      expect(existsSync(resolve(temp, 'my-game', 'product', 'model', 'state.json'))).toBe(true)

      const channel = await webSocketChannel(new WebSocket(new URL('link', url.replace(/^http/, 'ws'))))
      link = await openLink(channel, [
        { id: 'modes', kind: 'input' },
        { id: 'modes-watch', kind: 'output' },
      ])
      const { modes: input, 'modes-watch': watch } = link.ports
      const state = () => (watch.read().build as BuildPart | undefined)?.state
      expect((watch.read().build as BuildPart).project).toBe('my-game')
      expect(await input.submit(buildInputs.start())).toMatchObject({ ok: true })
      await until(() => state()?.status === 'running', 'running', LINK_MS)
      // The refused input comes after the first one, so the hold is in place when it ends.
      expect(await input.submit(buildInputs.start())).toMatchObject({ ok: false })
      expect(state()?.status).toBe('running')
      expect(existsSync(resolve(temp, 'my-game', 'build'))).toBe(false)

      writeFileSync(release, '')
      await until(() => state()?.status !== 'running', 'end of the build', BUILD_MS)
      expect(JSON.stringify(state())).toBe(JSON.stringify({ status: 'done', folder: 'build/my-game' }))
      expect(existsSync(resolve(temp, 'my-game', 'build', 'my-game', 'product.json'))).toBe(true)
    },
  )

  it(
    'exports with the fake release and a cache of its own',
    { timeout: Math.round((START_MS + LINK_MS + BUILD_MS + EXPORT_MS + CLOSE_MS) * 1.2) },
    async () => {
      // A proxy that refuses each connection: a server that asks for the real release fails.
      const env = { ...process.env, NODE_USE_ENV_PROXY: '1', HTTPS_PROXY: 'http://127.0.0.1:9' }
      const child = spawn(
        'node',
        [resolve(root, 'scripts', 'e2e-server.ts'), '--project-build', '--build-root', temp, '--port', '0'],
        { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'], detached: true },
      )
      let output = ''
      server = { child, output: () => output }
      for (const stream of [child.stdout, child.stderr]) {
        stream.on('data', (chunk: Buffer) => {
          output += chunk.toString()
        })
      }
      await until(() => /^wishem: workbench at \S+$/m.test(output), 'start', START_MS)
      const url = /^wishem: workbench at (\S+)$/m.exec(output)?.[1] ?? ''

      const channel = await webSocketChannel(new WebSocket(new URL('link', url.replace(/^http/, 'ws'))))
      link = await openLink(channel, [
        { id: 'modes', kind: 'input' },
        { id: 'modes-watch', kind: 'output' },
      ])
      const { modes: input, 'modes-watch': watch } = link.ports
      const state = () => (watch.read().export as ExportPart | undefined)?.state
      expect(await input.submit(exportInputs.start())).toMatchObject({ ok: true })
      await until(() => state()?.status !== 'running', 'end of the export', BUILD_MS + EXPORT_MS)
      expect(state()).toEqual({ status: 'done', file: 'build/my-game-windows.zip' })
      expect(existsSync(resolve(temp, 'my-game', 'build', 'my-game-windows.zip'))).toBe(true)

      const folder = output
        .split('\n')
        .filter((line) => line.startsWith(FOLDER_LINE))
        .map((line) => line.slice(FOLDER_LINE.length))
        .find((path) => path.includes('.e2e-project-build-electron-'))
      expect(existsSync(resolve(folder ?? temp, 'cache', 'electron-v45.7.0-win32-x64.zip'))).toBe(true)
    },
  )
})

describe('the cleanup of a started server', () => {
  const PRINT_MS = 10_000
  const STOP_WAIT_MS = 500
  let temp = ''
  let child: ChildProcess | undefined

  beforeEach(() => {
    temp = mkdtempSync(resolve(tmpdir(), 'e2e-cleanup-'))
  })

  afterEach(() => {
    child?.kill('SIGKILL')
    rmSync(temp, { recursive: true, force: true })
  })

  /**
   * Starts a process that tells one new folder, and gives its output.
   */
  const startTelling = async (folder: string, onTerm: string) => {
    mkdirSync(folder)
    const code = `process.on('SIGTERM', () => { ${onTerm} }); console.log(${JSON.stringify(FOLDER_LINE + folder)}); process.stdin.resume()`
    const started = spawn('node', ['-e', code], { stdio: ['pipe', 'pipe', 'inherit'], detached: true })
    child = started
    let output = ''
    await new Promise<void>((done, fail) => {
      const timer = setTimeout(() => {
        fail(new Error(`no folder line in ${String(PRINT_MS)} ms`))
      }, PRINT_MS)
      started.stdout.on('data', (chunk: Buffer) => {
        output += chunk.toString()
        clearTimeout(timer)
        done()
      })
    })
    return { started, output: () => output }
  }

  it('kills a server that does not stop on SIGTERM, and removes its folder', { timeout: 30_000 }, async () => {
    const folder = resolve(temp, '.e2e-stays')
    const { started, output } = await startTelling(folder, '')
    await endServer(started, output, STOP_WAIT_MS)
    expect(started.signalCode).toBe('SIGKILL')
    expect(existsSync(folder)).toBe(false)
  })

  it('lets a server stop on SIGTERM first', { timeout: 30_000 }, async () => {
    const folder = resolve(temp, '.e2e-stops')
    const { started, output } = await startTelling(folder, 'process.exit(7)')
    await endServer(started, output, PRINT_MS)
    expect(started.exitCode).toBe(7)
    expect(existsSync(folder)).toBe(false)
  })

  it('runs each step after a step that throws, and then throws', async () => {
    const ran: number[] = []
    const failed = runEach([
      () => {
        throw new Error('first')
      },
      () => ran.push(2),
    ])
    await expect(failed).rejects.toThrow(AggregateError)
    expect(ran).toEqual([2])
  })
})

// @vitest-environment node
import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

const script = join(import.meta.dirname, '..', 'scripts', 'generate.ts')
const baseModel = join(import.meta.dirname, '..', '..', 'workbench', 'model')
const APP_BAR = 'ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34'
const TITLE = 'fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62'
const sampleModel = join(import.meta.dirname, '..', '..', 'sample-product', 'model')
const sampleViews = join(import.meta.dirname, '..', '..', 'sample-product', 'views', 'react')
const COUNT = 'ct_6af38bd9-a91d-49d9-9370-fa4e6c04769d'
const COLOR = 'ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512'
const definitionPath = (model: string) => join(model, 'definitions', `${APP_BAR}.json`)

/**
 * Limits for a child process: spawnSync blocks the event loop, so the test timeout cannot stop it.
 */
const SPAWN_OPTIONS = { encoding: 'utf8', timeout: 30_000, killSignal: 'SIGKILL' } as const

describe('the generate script', () => {
  let folder = ''
  let model = ''
  let views = ''

  const generate = (...args: string[]) => {
    const run = spawnSync('node', [script, '--model', model, '--views', views, ...args], SPAWN_OPTIONS)
    expect(run.error).toBeUndefined()
    return { code: run.status, lines: run.stdout.split('\n').filter((line) => line !== ''), stderr: run.stderr }
  }
  /**
   * A sidecar that has a prop map.
   */
  const sidecar = (name: string, componentType = APP_BAR) => {
    writeFileSync(
      join(views, `${name}.view.json`),
      JSON.stringify({ kind: 'react', componentType, props: { title: TITLE } }),
    )
  }
  /**
   * A sidecar that has no prop map.
   */
  const bare = (name: string, kind = 'react', componentType = APP_BAR) => {
    writeFileSync(join(views, `${name}.view.json`), `${JSON.stringify({ kind, componentType })}\n`)
  }
  const setLabel = (label: string) => {
    const path = definitionPath(model)
    writeFileSync(path, readFileSync(path, 'utf8').replace('"title"', JSON.stringify(label)))
  }

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'wishem-generate-'))
    model = join(folder, 'model')
    views = join(folder, 'views')
    cpSync(baseModel, model, { recursive: true })
    // The fixture has the field title only.
    const path = definitionPath(model)
    const definition = JSON.parse(readFileSync(path, 'utf8')) as { fields: { label: string }[] }
    definition.fields = definition.fields.filter((field) => field.label === 'title')
    writeFileSync(path, JSON.stringify(definition))
    mkdirSync(views)
  })

  afterEach(() => {
    rmSync(folder, { recursive: true, force: true })
  })

  it('writes the file of a sidecar and prints one line for it', () => {
    sidecar('AppBar')
    const run = generate()
    expect(run.code).toBe(0)
    expect(run.lines).toEqual([`wishem: model ${model}`, 'wishem: wrote AppBar.view.gen.ts: added title'])
    expect(existsSync(join(views, 'AppBar.view.gen.ts'))).toBe(true)
  })

  it('writes the prop map of a new sidecar, and prints one line for the sidecar', () => {
    bare('Header')
    const run = generate()
    expect(run.code).toBe(0)
    expect(run.lines).toEqual([
      `wishem: model ${model}`,
      'wishem: wrote Header.view.gen.ts: added title',
      'wishem: changed Header.view.json: added title',
    ])
    expect(readFileSync(join(views, 'Header.view.json'), 'utf8')).toBe(
      `{\n  "kind": "react",\n  "componentType": "${APP_BAR}",\n  "props": {\n    "title": "${TITLE}"\n  }\n}\n`,
    )
  })

  it('keeps the prop map after a new label, and changes only the comment of the generated file', () => {
    bare('Header')
    generate()
    const before = readFileSync(join(views, 'Header.view.json'), 'utf8')
    setLabel('Heading')
    const run = generate()
    expect(run.code).toBe(0)
    expect(run.lines).toEqual([`wishem: model ${model}`, 'wishem: changed Header.view.gen.ts'])
    expect(readFileSync(join(views, 'Header.view.json'), 'utf8')).toBe(before)
    const text = readFileSync(join(views, 'Header.view.gen.ts'), 'utf8')
    expect(text).toContain('readonly title: string | undefined')
    expect(text).toContain('The field "Heading"')
    expect(text).not.toContain('readonly heading')
    const check = generate('--check')
    expect(check.code).toBe(0)
    expect(check.lines).toEqual([`wishem: model ${model}`, 'wishem: the generated files of 1 view are current'])
  })

  it('writes the prop map of a sidecar of the kind pixi, and no generated file', () => {
    bare('ClearColor', 'pixi', COLOR)
    const second = spawnSync('node', [script, '--model', sampleModel, '--views', views], SPAWN_OPTIONS)
    expect(second.status).toBe(0)
    expect(second.stdout.split('\n').filter((line) => line !== '')).toEqual([
      `wishem: model ${sampleModel}`,
      'wishem: changed ClearColor.view.json: added color',
    ])
    expect(readdirSync(views)).toEqual(['ClearColor.view.json'])
    expect(JSON.parse(readFileSync(join(views, 'ClearColor.view.json'), 'utf8'))).toEqual({
      kind: 'pixi',
      componentType: COLOR,
      props: { color: 'fld_694d6cb2-97e8-444e-961e-aa76744837fb' },
    })
  })

  it('writes the prop map of a sidecar of a copy of the views of the sample product', () => {
    cpSync(sampleViews, views, { recursive: true })
    bare('Count', 'react', COUNT)
    const run = spawnSync('node', [script, '--model', sampleModel, '--views', views], SPAWN_OPTIONS)
    expect(run.status).toBe(0)
    expect(run.stdout).toContain('wishem: changed Count.view.json: added count')
    expect(JSON.parse(readFileSync(join(views, 'Count.view.json'), 'utf8'))).toMatchObject({
      props: { count: expect.any(String) },
    })
    expect(existsSync(join(views, 'Count.view.gen.ts'))).toBe(true)
  })

  it('prints an error and exits with code 1 for a views folder that does not exist', () => {
    const missing = join(folder, 'typo')
    const run = spawnSync('node', [script, '--model', model, '--views', missing, '--check'], SPAWN_OPTIONS)
    expect(run.status).toBe(1)
    expect(run.stdout).toContain(`wishem: error: ${missing}: the views folder cannot be read`)
    expect(run.stdout).not.toContain('are current')
  })

  it('prints that the files are current, and changes no file', () => {
    sidecar('AppBar')
    generate()
    const before = readFileSync(join(views, 'AppBar.view.gen.ts'), 'utf8')
    const run = generate()
    expect(run.code).toBe(0)
    expect(run.lines).toEqual([`wishem: model ${model}`, 'wishem: the generated files of 1 view are current'])
    expect(readFileSync(join(views, 'AppBar.view.gen.ts'), 'utf8')).toBe(before)
  })

  it('prints a warning for a field that the prop map does not name, and changes no file', () => {
    sidecar('AppBar')
    generate()
    const before = readFileSync(join(views, 'AppBar.view.json'), 'utf8')
    const path = definitionPath(model)
    const definition = JSON.parse(readFileSync(path, 'utf8')) as { fields: object[] }
    definition.fields.push({ id: 'fld_0c44a1d2-6e3b-4f70-9a18-2b5d7c9e1f03', label: 'subtitle', type: 'string' })
    writeFileSync(path, JSON.stringify(definition))
    const run = generate()
    expect(run.code).toBe(0)
    expect(run.lines[1]).toContain(
      'wishem: warning: AppBar.view.json: the field fld_0c44a1d2-6e3b-4f70-9a18-2b5d7c9e1f03 ("subtitle")',
    )
    expect(run.lines).toHaveLength(3)
    expect(readFileSync(join(views, 'AppBar.view.json'), 'utf8')).toBe(before)
    expect(readFileSync(join(views, 'AppBar.view.gen.ts'), 'utf8')).not.toContain('subtitle')
  })

  it('prints a warning for a name whose field does not exist, and stops with exit code 0', () => {
    writeFileSync(
      join(views, 'AppBar.view.json'),
      JSON.stringify({
        kind: 'react',
        componentType: APP_BAR,
        props: { title: TITLE, subtitle: 'fld_00000000-0000-4000-8000-000000000000' },
      }),
    )
    const run = generate()
    expect(run.code).toBe(0)
    expect(run.lines[1]).toBe(
      `wishem: warning: AppBar.view.json: the prop "subtitle" names the field fld_00000000-0000-4000-8000-000000000000, which the component type ${APP_BAR} does not have, so the type Props has no member for it`,
    )
  })

  it('prints a line for a removed file', () => {
    sidecar('AppBar')
    generate()
    rmSync(join(views, 'AppBar.view.json'))
    const run = generate()
    expect(run.code).toBe(0)
    expect(run.lines).toEqual([`wishem: model ${model}`, 'wishem: removed AppBar.view.gen.ts'])
  })

  it('prints a warning and stops with exit code 0 for a sidecar before its definition', () => {
    sidecar('Header', 'ct_9d1e0000-0000-4000-8000-000000000000')
    const run = generate()
    expect(run.code).toBe(0)
    expect(run.lines[1]).toMatch(/^wishem: warning: Header\.view\.json: /)
    expect(run.lines).toContain('wishem: wrote Header.view.gen.ts')
  })

  it('names the definition file in the line of a warning for a duplicate label', () => {
    const copy = { id: 'ct_7a1c2d3e-4b5f-4a6b-8c7d-9e0f1a2b3c4d', label: 'AppBar', fields: [] }
    writeFileSync(join(model, 'definitions', 'zz-copy.json'), JSON.stringify(copy))
    const run = generate('--check')
    expect(run.code).toBe(0)
    expect(run.lines[1]).toBe(
      `wishem: warning in definitions/zz-copy.json: Component types ${APP_BAR} and ${copy.id} have the same label "AppBar"`,
    )
  })

  it('prints each error of the generator and stops with a non-zero exit code', () => {
    bare('AppBar')
    const path = definitionPath(model)
    const definition = JSON.parse(readFileSync(path, 'utf8')) as { fields: object[] }
    definition.fields.push({ id: 'fld_0c44a1d2-6e3b-4f70-9a18-2b5d7c9e1f03', label: 'Title', type: 'string' })
    writeFileSync(path, JSON.stringify(definition))
    const run = generate()
    expect(run.code).not.toBe(0)
    expect(run.lines[1]).toBe(
      `wishem: error: AppBar.view.json: the fields fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62 and fld_0c44a1d2-6e3b-4f70-9a18-2b5d7c9e1f03 of the component type ${APP_BAR} give the same name "title"`,
    )
    expect(existsSync(join(views, 'AppBar.view.gen.ts'))).toBe(false)
  })

  it('prints the problem of a model file that is not valid JSON, and changes no file', () => {
    sidecar('AppBar')
    writeFileSync(definitionPath(model), '{ nope')
    const run = generate()
    expect(run.code).not.toBe(0)
    expect(run.lines.join('\n')).toContain(
      `wishem: problem in definitions/${APP_BAR}.json:1:3: the text is not valid JSON`,
    )
    expect(readdirSync(views)).toEqual(['AppBar.view.json'])
  })

  describe('with --check', () => {
    it('stops with exit code 0 when each file is current', () => {
      sidecar('AppBar')
      generate()
      const run = generate('--check')
      expect(run.code).toBe(0)
      expect(run.lines).toEqual([`wishem: model ${model}`, 'wishem: the generated files of 1 view are current'])
    })

    it('names a file that is not current, changes no file, and stops with a non-zero exit code', () => {
      sidecar('AppBar')
      generate()
      const before = readFileSync(join(views, 'AppBar.view.gen.ts'), 'utf8')
      setLabel('heading')
      const run = generate('--check')
      expect(run.code).toBe(1)
      expect(run.lines).toEqual([
        `wishem: model ${model}`,
        'wishem: AppBar.view.gen.ts is not current',
        'wishem: run the generate script, then correct each view that the type check names',
      ])
      expect(readFileSync(join(views, 'AppBar.view.gen.ts'), 'utf8')).toBe(before)
    })

    it('names a sidecar with no prop map, changes no file, and stops with a non-zero exit code', () => {
      bare('Footer')
      const before = readFileSync(join(views, 'Footer.view.json'), 'utf8')
      const run = generate('--check')
      expect(run.code).toBe(1)
      expect(run.lines).toEqual([
        `wishem: model ${model}`,
        'wishem: Footer.view.gen.ts is not current: added title',
        'wishem: Footer.view.json is not current: added title',
        'wishem: run the generate script, then correct each view that the type check names',
      ])
      expect(readFileSync(join(views, 'Footer.view.json'), 'utf8')).toBe(before)
      expect(readdirSync(views)).toEqual(['Footer.view.json'])
    })
  })
})

describe('the generate script with --scripts', () => {
  const COUNT_FIELD = 'fld_ef085a2e-22ef-4409-bac4-9cd5648d0705'
  const COLOR_FIELD = 'fld_694d6cb2-97e8-444e-961e-aa76744837fb'
  let folder = ''
  let scripts = ''

  const generate = (...args: string[]) => {
    const run = spawnSync('node', [script, '--model', sampleModel, '--scripts', scripts, ...args], SPAWN_OPTIONS)
    expect(run.error).toBeUndefined()
    return { code: run.status, lines: run.stdout.split('\n').filter((line) => line !== ''), stderr: run.stderr }
  }
  const sidecar = (name: string, componentType: string, props?: Record<string, string>) => {
    writeFileSync(
      join(scripts, `${name}.script.json`),
      `${JSON.stringify(props === undefined ? { componentType } : { componentType, props })}\n`,
    )
  }

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'wishem-generate-scripts-'))
    scripts = join(folder, 'scripts')
    mkdirSync(scripts)
  })

  afterEach(() => {
    rmSync(folder, { recursive: true, force: true })
  })

  it('writes the file of each script, and prints one line for it', () => {
    sidecar('Color', COLOR, { color: COLOR_FIELD })
    sidecar('Count', COUNT)
    const run = generate()
    expect(run.code).toBe(0)
    expect(run.lines).toEqual([
      `wishem: model ${sampleModel}`,
      'wishem: wrote Color.script.gen.ts: added color',
      'wishem: wrote Count.script.gen.ts: added count',
      'wishem: changed Count.script.json: added count',
    ])
    expect(JSON.parse(readFileSync(join(scripts, 'Count.script.json'), 'utf8'))).toEqual({
      componentType: COUNT,
      props: { count: COUNT_FIELD },
    })
    expect(readFileSync(join(scripts, 'Color.script.gen.ts'), 'utf8')).toContain(
      '// To write this file again: pnpm --filter @thrashplay/wishem-workbench-app generate\n',
    )
  })

  it('writes no view type when there is no --views', () => {
    const viewsFolder = join(import.meta.dirname, 'views')
    const before = readdirSync(viewsFolder)
    sidecar('Count', COUNT, { count: COUNT_FIELD })
    const run = generate()
    expect(run.code).toBe(0)
    expect(run.lines.join('\n')).not.toContain('view')
    expect(readdirSync(viewsFolder)).toEqual(before)
  })

  it('prints that the generated files of 2 scripts are current', () => {
    sidecar('Color', COLOR, { color: COLOR_FIELD })
    sidecar('Count', COUNT, { count: COUNT_FIELD })
    generate()
    const run = generate()
    expect(run.code).toBe(0)
    expect(run.lines).toEqual([`wishem: model ${sampleModel}`, 'wishem: the generated files of 2 scripts are current'])
  })

  it('prints that the generated files of 1 script is current', () => {
    sidecar('Count', COUNT, { count: COUNT_FIELD })
    generate()
    expect(generate('--check').lines).toEqual([
      `wishem: model ${sampleModel}`,
      'wishem: the generated files of 1 script is current',
    ])
  })

  it('names a script type that is not current with --check, and changes no file', () => {
    sidecar('Count', COUNT, { count: COUNT_FIELD })
    const run = generate('--check')
    expect(run.code).toBe(1)
    expect(run.lines).toEqual([
      `wishem: model ${sampleModel}`,
      'wishem: Count.script.gen.ts is not current: added count',
      'wishem: run the generate script, then correct each script that the type check names',
    ])
    expect(readdirSync(scripts)).toEqual(['Count.script.json'])
  })

  it('prints an error and exits with code 1 for a sidecar that is not correct', () => {
    writeFileSync(join(scripts, 'Count.script.json'), '{ nope')
    const run = generate()
    expect(run.code).toBe(1)
    expect(run.lines).toEqual([
      `wishem: model ${sampleModel}`,
      'wishem: error: Count.script.json: the text is not valid JSON',
    ])
  })

  it('prints an error and exits with code 1 for a folder that does not exist', () => {
    const missing = join(folder, 'typo')
    const run = spawnSync('node', [script, '--model', sampleModel, '--scripts', missing], SPAWN_OPTIONS)
    expect(run.status).toBe(1)
    expect(run.stdout).toContain(`wishem: error: ${missing}: the folder of the scripts cannot be read`)
    expect(run.stdout).not.toContain('are current')
  })

  it('finds the generated file of the scripts of the base workbench current', () => {
    const run = spawnSync(
      'node',
      [script, '--check', '--model', baseModel, '--scripts', join(baseModel, '..', 'scripts')],
      SPAWN_OPTIONS,
    )

    expect(run.error).toBeUndefined()
    expect(run.stdout.split('\n').filter((line) => line !== '')).toEqual([
      `wishem: model ${baseModel}`,
      'wishem: the generated files of 1 script is current',
    ])
    expect(run.status).toBe(0)
  })

  it('writes the views and the scripts with --views and --scripts', () => {
    const views = join(folder, 'views')
    mkdirSync(views)
    writeFileSync(
      join(views, 'Count.view.json'),
      JSON.stringify({ kind: 'react', componentType: COUNT, props: { count: COUNT_FIELD } }),
    )
    sidecar('Count', COUNT, { count: COUNT_FIELD })
    const run = generate('--views', views)
    expect(run.code).toBe(0)
    expect(run.lines).toEqual([
      `wishem: model ${sampleModel}`,
      'wishem: wrote Count.view.gen.ts: added count',
      'wishem: wrote Count.script.gen.ts: added count',
    ])
    expect(generate('--views', views).lines).toEqual([
      `wishem: model ${sampleModel}`,
      'wishem: the generated files of 1 view are current',
      'wishem: the generated files of 1 script is current',
    ])
  })
})

import { readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readAssetSlots } from '@thrashplay/wishem-trial-game'
import { describe, expect, it } from 'vitest'
import { parseConfig, RunError } from './config.js'
import { gateSetProblem } from './final-check.js'
import { designerSettings, type DesignerSettings } from './run.js'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

const readExample = (name: string): Promise<string> => readFile(join(root, name), 'utf8')

const SLOTS = (): Promise<readonly string[]> => Promise.resolve([])

describe('run-config.example.json', () => {
  it('has only the missing pin path as a fault of the check of init', async () => {
    const text = await readExample('run-config.example.json')

    expect(() => parseConfig(text, 'run-config.example.json', SLOTS)).toThrow(
      new RunError('run-config.example.json: pin is missing'),
    )
  })

  it('is a valid configuration with a pin path', async () => {
    const data = JSON.parse(await readExample('run-config.example.json')) as Record<string, unknown>

    const names = (await readAssetSlots()).slots.map((slot) => slot.name)
    const { config, checkSlots } = parseConfig(
      JSON.stringify({ ...data, pin: '/made/up/pin', baselinePrompts: '/made/up/prompts.json' }),
      'example',
      () => Promise.resolve(names),
    )

    await expect(checkSlots()).resolves.toBeUndefined()
    expect(config.limits).toMatchObject({ runUsd: 25, slotUsd: 3, groupUsd: 3, minutes: 300, modelCalls: null })
    const grouped = Object.values(config.limits.groups ?? {}).flat()
    expect(grouped.length).toBeGreaterThan(0)
    for (const slot of grouped) {
      expect(names).toContain(slot)
    }
    expect(config.thresholds).toEqual({ picture: null, animation: null, screenshot: null, set: null })
    expect(config.judge.samples).toBe(5)
    expect(config.slots).toBe('all')
    expect(gateSetProblem(config.gates)).toBeUndefined()
  })

  it('refuses a baselinePrompts path that is not absolute', async () => {
    const data = JSON.parse(await readExample('run-config.example.json')) as Record<string, unknown>

    expect(() =>
      parseConfig(JSON.stringify({ ...data, pin: '/made/up/pin', baselinePrompts: 'prompts.json' }), 'example', SLOTS),
    ).toThrow(new RunError('example: baselinePrompts is not an absolute path'))
  })

  it('has leakCheck off and baseline true', async () => {
    const data = JSON.parse(await readExample('run-config.example.json')) as Record<string, unknown>

    expect(data.leakCheck).toBe('off')
    expect(data.baseline).toBe(true)
    expect(typeof data.baselinePrompts).toBe('string')
  })

  it('has the gate set of trial 2 with the defaults, and no pair', async () => {
    const data = JSON.parse(await readExample('run-config.example.json')) as { gates: Record<string, unknown> }

    expect(data.gates).toEqual({
      palette: { colours: 24 },
      body: { share: 80 },
      setPalette: { colours: 24 },
      frames: {
        differMin: 15,
        differMax: 55,
        explosionDifferMin: 15,
        explosionDifferMax: 60,
        explosionDifferMaxLast: 100,
        silhouette: 10,
      },
      growth: { grow: 10 },
      sizeSteady: { ratio: 1.3, height: 10 },
      series: { keep2Min: 65, keep2Max: 85, keep3Min: 30, keep3Max: 50 },
      seams: { ratio: 3 },
      contrast: { lightness: 13.5 },
      'artifacts.lines': { minRun: 8, thick: 2, step: 20, sides: 8, share: 20 },
    })
  })

  it('has the groups of the fixture: each animation, the shield block, and the floor', async () => {
    const data = JSON.parse(await readExample('run-config.example.json')) as {
      limits: { groups: Record<string, string[]> }
    }
    const { slots, animations, floor } = await readAssetSlots()

    expect(data.limits.groups).toEqual({
      ...Object.fromEntries(animations.map(({ name, frames }) => [name, frames])),
      'shield-block': slots.map(({ name }) => name).filter((name) => name.startsWith('shield-block')),
      floor: Object.values(floor.tiles),
    })
    expect(Object.keys(data.limits.groups)).toEqual([
      'enemy-a',
      'enemy-b',
      'enemy-c',
      'explosion',
      'shield-block',
      'floor',
    ])
    expect(data.limits.groups['shield-block']).toHaveLength(3)
    expect(data.limits.groups.floor).toHaveLength(12)
  })

  it('holds no path of a machine and no text of the trial', async () => {
    const text = await readExample('run-config.example.json')
    const strings = [...text.matchAll(/"([^"]*)"/g)].map(([, value]) => value)

    expect(strings.filter((value) => value.includes('/'))).toEqual([])
    expect(Object.keys(JSON.parse(text) as object).sort()).toEqual(
      [
        'agentModel',
        'baseline',
        'baselinePrompts',
        'designerModel',
        'gatewayPort',
        'gates',
        'judge',
        'leakCheck',
        'limits',
        'run',
        'slots',
        'thresholds',
        'trial',
      ].sort(),
    )
  })
})

describe('designer-settings.example.json', () => {
  const PLACES = ['/PATH/TO/RUN/private', '/PATH/TO/TRIAL-KIT', '/PATH/TO/PIN', '/PATH/TO/SECRET-STORE/secrets.json']

  const read = async (): Promise<DesignerSettings> =>
    JSON.parse(await readExample('designer-settings.example.json')) as DesignerSettings

  it('has the keys and the rule forms that init writes', async () => {
    const made = designerSettings({
      run: '/PATH/TO/RUN',
      project: '/PATH/TO/COPY',
      work: '/PATH/TO/RUN/work',
      kit: ['/PATH/TO/TRIAL-KIT'],
      pin: '/PATH/TO/PIN',
      stores: ['/PATH/TO/SECRET-STORE/secrets.json'],
    })

    expect(await read()).toEqual(made)
  })

  it('denies Read and Bash on each private place', async () => {
    const { deny } = (await read()).permissions

    for (const place of PLACES) {
      expect(deny.some((rule) => rule.startsWith('Read(//') && rule.includes(place))).toBe(true)
      expect(deny.some((rule) => rule.startsWith('Bash(') && rule.includes(place))).toBe(true)
    }
  })

  it('has no Grep or Glob rule', async () => {
    const { deny } = (await read()).permissions

    expect(deny.filter((rule) => rule.startsWith('Grep(') || rule.startsWith('Glob('))).toEqual([])
  })

  it('holds no text of the trial', async () => {
    const text = await readExample('designer-settings.example.json')

    expect(text).not.toMatch(/\/(home|workspace|Users)\//)
  })
})

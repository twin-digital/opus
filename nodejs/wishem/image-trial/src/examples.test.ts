import { readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readAssetSlots } from '@thrashplay/wishem-trial-game'
import { describe, expect, it } from 'vitest'
import { parseConfig, RunError } from './config.js'
import { gateSetProblem } from './final-check.js'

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
    const { config, checkSlots } = parseConfig(JSON.stringify({ ...data, pin: '/made/up/pin' }), 'example', () =>
      Promise.resolve(names),
    )

    await expect(checkSlots()).resolves.toBeUndefined()
    expect(config.limits).toMatchObject({ runUsd: 25, slotUsd: 3, groupUsd: 3, minutes: 300, modelCalls: null })
    const grouped = Object.values(config.limits.groups ?? {}).flat()
    expect(grouped.length).toBeGreaterThan(0)
    for (const slot of grouped) {
      expect(names).toContain(slot)
    }
    expect(config.thresholds).toEqual({ picture: null, set: null })
    expect(config.judge.samples).toBe(5)
    expect(config.slots).toBe('all')
    expect(gateSetProblem(config.gates)).toBeUndefined()
  })

  it('holds no path of a machine and no text of the trial', async () => {
    const text = await readExample('run-config.example.json')
    const strings = [...text.matchAll(/"([^"]*)"/g)].map(([, value]) => value)

    expect(strings.filter((value) => value.includes('/'))).toEqual([])
    expect(Object.keys(JSON.parse(text) as object).sort()).toEqual(
      [
        'agentModel',
        'baseline',
        'designerModel',
        'gatewayPort',
        'gates',
        'judge',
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
  const PLACES = ['/PATH/TO/RUN/private', '/PATH/TO/TRIAL-KIT', '/PATH/TO/SECRET-STORE', '/PATH/TO/PIN']

  const read = async (): Promise<{ permissions: { allow: string[]; deny: string[] } }> =>
    JSON.parse(await readExample('designer-settings.example.json')) as {
      permissions: { allow: string[]; deny: string[] }
    }

  it('denies Read and Bash on each private place', async () => {
    const { deny } = (await read()).permissions

    for (const place of PLACES) {
      expect(deny).toContain(`Read(/${place}/**)`)
      expect(deny.some((rule) => rule.startsWith('Bash(') && rule.includes(place))).toBe(true)
    }
  })

  it('writes each Read deny rule with an absolute path', async () => {
    const { deny } = (await read()).permissions

    for (const rule of deny.filter((r) => r.startsWith('Read('))) {
      expect(rule.startsWith('Read(//')).toBe(true)
    }
  })

  it('has no Grep or Glob rule', async () => {
    const { deny } = (await read()).permissions

    expect(deny.filter((rule) => rule.startsWith('Grep(') || rule.startsWith('Glob('))).toEqual([])
  })

  it('allows only the driver, submit, and status', async () => {
    const { allow } = (await read()).permissions

    expect(allow).toEqual([
      'Bash(wishem-driver *)',
      'Bash(wishem-image-trial submit /PATH/TO/RUN)',
      'Bash(wishem-image-trial status /PATH/TO/RUN)',
    ])
  })

  it('holds no text of the trial', async () => {
    const text = await readExample('designer-settings.example.json')

    expect(text).not.toMatch(/\/(home|workspace|Users)\//)
  })
})

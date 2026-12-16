import { readdir, readFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { isHexColour } from './colour.js'
import { InputError } from './errors.js'
import { readPng } from './png.js'
import type { Image } from './png.js'

export { InputError }

export interface Slot {
  name: string
  width: number
  height: number
  description: string
}

export const LIGHTS = [
  'top-left',
  'top',
  'top-right',
  'left',
  'right',
  'bottom-left',
  'bottom',
  'bottom-right',
] as const
export type Light = (typeof LIGHTS)[number]

export interface Brief {
  palette: string[]
  pixelScale: number
  outline: { rule: 'required' | 'none'; colour?: string }
  light: Light
  mood: string
  background: string
  slots: Record<string, string>
  permit?: { halfAlpha?: string[]; blend?: string[] }
}

const NAME = /^[a-z0-9]+(-[a-z0-9]+)*$/

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isWhole = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max

const readJson = async (file: string): Promise<{ label: string; json: unknown }> => {
  const label = basename(file)
  let text: string
  try {
    text = await readFile(file, 'utf8')
  } catch {
    throw new InputError(`${label}: cannot be read`)
  }
  try {
    return { label, json: JSON.parse(text) as unknown }
  } catch {
    throw new InputError(`${label}: not valid JSON`)
  }
}

/**
 * Reads `asset-slots.json`. Throws `InputError` with `<file>: <fault>`.
 */
export const readManifest = async (file: string): Promise<Slot[]> => {
  const { label, json } = await readJson(file)
  const fail = (fault: string): never => {
    throw new InputError(`${label}: ${fault}`)
  }
  const list = isRecord(json) ? json.slots : undefined
  if (!Array.isArray(list) || list.length === 0) {
    return fail('has no slots')
  }
  const seen = new Set<string>()
  return list.map((entry: unknown, index): Slot => {
    const n = index + 1
    const slot = isRecord(entry) ? entry : {}
    const { name, width, height, description } = slot
    if (name === undefined) {
      return fail(`slot ${n} has no name`)
    }
    if (typeof name !== 'string' || !NAME.test(name)) {
      return fail(`slot ${n} has a bad name ${JSON.stringify(name)}`)
    }
    if (seen.has(name)) {
      return fail(`slot ${n} repeats the name ${name}`)
    }
    seen.add(name)
    for (const [key, value] of [
      ['width', width],
      ['height', height],
    ] as const) {
      if (value === undefined) {
        return fail(`slot ${n} has no ${key}`)
      }
      if (!isWhole(value, 1, 4096)) {
        return fail(`slot ${n} has a bad ${key}`)
      }
    }
    if (description !== undefined && typeof description !== 'string') {
      return fail(`slot ${n} has a bad description`)
    }
    return { name, width: width as number, height: height as number, description: description ?? '' }
  })
}

/**
 * Reads `brief.json` for the slots of the manifest. Throws `InputError` with `<file>: <fault>`.
 */
export const readBrief = async (file: string, slots: readonly Slot[]): Promise<Brief> => {
  const { label, json } = await readJson(file)
  const fail = (fault: string): never => {
    throw new InputError(`${label}: ${fault}`)
  }
  if (!isRecord(json)) {
    return fail('is not an object')
  }
  const names = new Set(slots.map((slot) => slot.name))

  const { palette } = json
  if (!Array.isArray(palette) || palette.length === 0) {
    return fail('palette has no colour')
  }
  if (palette.length > 256) {
    return fail('palette has more than 256 colours')
  }
  const colours = new Set<string>()
  for (const colour of palette as unknown[]) {
    if (!isHexColour(colour)) {
      return fail(`palette has a bad colour ${String(colour)}`)
    }
    if (colours.has(colour.toLowerCase())) {
      return fail(`palette repeats the colour ${colour.toLowerCase()}`)
    }
    colours.add(colour.toLowerCase())
  }

  if (!isWhole(json.pixelScale, 1, 8)) {
    return fail('pixelScale is not a whole number from 1 to 8')
  }

  const outline = json.outline
  if (!isRecord(outline) || (outline.rule !== 'required' && outline.rule !== 'none')) {
    return fail('outline.rule is not required or none')
  }
  if (outline.colour !== undefined && !isHexColour(outline.colour)) {
    return fail('outline.colour is not #rrggbb')
  }

  const light = json.light
  if (!LIGHTS.includes(light as Light)) {
    return fail(`light is unknown: ${String(light)}`)
  }

  if (typeof json.mood !== 'string') {
    return fail('mood is not text')
  }

  const background = json.background
  if (typeof background !== 'string' || !names.has(background)) {
    return fail(`background ${String(background)} is not a slot`)
  }

  const words = isRecord(json.slots) ? json.slots : {}
  for (const slot of slots) {
    const text = words[slot.name]
    if (typeof text !== 'string' || text.trim() === '') {
      return fail(`slot ${slot.name} has no words`)
    }
  }
  for (const name of Object.keys(words)) {
    if (!names.has(name)) {
      return fail(`slot ${name} is not in the manifest`)
    }
  }

  let permit: Brief['permit']
  if (json.permit !== undefined) {
    if (!isRecord(json.permit)) {
      return fail('permit is not an object')
    }
    permit = {}
    for (const key of ['halfAlpha', 'blend'] as const) {
      const list = json.permit[key]
      if (list === undefined) {
        continue
      }
      if (!Array.isArray(list)) {
        return fail(`permit.${key} is not a list`)
      }
      for (const name of list as unknown[]) {
        if (typeof name !== 'string' || !names.has(name)) {
          return fail(`permit.${key} names ${String(name)}, which is not a slot`)
        }
      }
      permit[key] = list as string[]
    }
  }

  return {
    palette: (palette as string[]).map((colour) => colour.toLowerCase()),
    pixelScale: json.pixelScale,
    outline: { rule: outline.rule, ...(outline.colour === undefined ? {} : { colour: outline.colour.toLowerCase() }) },
    light: light as Light,
    mood: json.mood,
    background,
    slots: Object.fromEntries(slots.map((slot) => [slot.name, (words[slot.name] as string).trim()])),
    ...(permit === undefined ? {} : { permit }),
  }
}

/**
 * Reads the PNG file of each slot. Files that no slot names go to `ignored`.
 */
export const readSet = async (
  folder: string,
  slots: readonly Slot[],
): Promise<{ images: Map<string, Image>; missing: string[]; ignored: string[] }> => {
  let entries
  try {
    entries = await readdir(folder, { withFileTypes: true })
  } catch {
    throw new InputError(`${basename(folder)}: cannot be read`)
  }
  const files = new Set(entries.filter((entry) => entry.isFile()).map((entry) => entry.name))
  const wanted = new Set(slots.map((slot) => `${slot.name}.png`))
  const ignored = [...files].filter((name) => !wanted.has(name)).sort()
  const images = new Map<string, Image>()
  const missing: string[] = []
  for (const slot of slots) {
    const name = `${slot.name}.png`
    if (!files.has(name)) {
      missing.push(slot.name)
      continue
    }
    try {
      images.set(slot.name, readPng(await readFile(join(folder, name))))
    } catch (error) {
      throw new InputError(`${name}: ${error instanceof InputError ? error.message : 'cannot be read'}`)
    }
  }
  return { images, missing, ignored }
}

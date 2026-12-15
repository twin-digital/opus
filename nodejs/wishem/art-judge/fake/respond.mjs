// The answer of the fake of `claude -p`. It judges an image by measures, so a damaged image scores lower.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { oklabDistance, hexToRgb } from '../dist/colour.js'
import { gridMeasure } from '../dist/measures/floors.js'
import { lightMeasure } from '../dist/measures/light.js'
import { scaleOf } from '../dist/measures/scale.js'
import { readPng } from '../dist/png.js'

// Reduces an image by its native block size.
const reduce = (image) => {
  const k = scaleOf(image, 8)
  if (k === 1) {
    return image
  }
  const width = image.width / k
  const height = image.height / k
  const data = new Uint8Array(width * height * 4)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      data.set(
        image.data.subarray((y * k * image.width + x * k) * 4, (y * k * image.width + x * k) * 4 + 4),
        (y * width + x) * 4,
      )
    }
  }
  return { width, height, data }
}

// Each colour of an image converts one time.
const paletteDistanceOf = (paletteRgb) => {
  const distances = new Map()
  return (r, g, b) => {
    const key = (r << 16) | (g << 8) | b
    let found = distances.get(key)
    if (found === undefined) {
      found = Math.min(...paletteRgb.map((p) => oklabDistance([r, g, b], p)))
      distances.set(key, found)
    }
    return found
  }
}

const qualityOf = (file, { palette, light, paletteDistance }) => {
  const image = reduce(readPng(readFileSync(file)))
  const { width, height, data } = image
  let opaque = 0
  let distance = 0
  let orphans = 0
  const same = (x, y, i) => {
    if (x < 0 || y < 0 || x >= width || y >= height) {
      return false
    }
    const j = (y * width + x) * 4
    return data[j + 3] === 255 && data[j] === data[i] && data[j + 1] === data[i + 1] && data[j + 2] === data[i + 2]
  }
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4
      if (data[i + 3] !== 255) {
        continue
      }
      opaque++
      distance += palette.length === 0 ? 0 : paletteDistance(data[i], data[i + 1], data[i + 2])
      if (!same(x - 1, y, i) && !same(x + 1, y, i) && !same(x, y - 1, i) && !same(x, y + 1, i)) {
        orphans++
      }
    }
  }
  if (opaque === 0) {
    return 0
  }
  const grid = gridMeasure(image, { name: 'x', width, height, description: '' }, { palette, permit: {} })
  const match = lightMeasure(image, light)
  const lightOk = match === null || match === 'flat' || match.match
  return (
    (1 - Math.min(1, (5 * distance) / opaque)) *
    (1 - (grid.blend ?? 0) / opaque) *
    (1 - orphans / opaque) *
    (lightOk ? 1 : 0.5)
  )
}

/** Gives the exit code and the output of one call with these arguments, in the folder `cwd`. */
export const respond = (args, { cwd, env }) => {
  const prompt = args[args.indexOf('-p') + 1] ?? ''
  const mode = env.FAKE_CLAUDE_MODE ?? ''
  const statePath = env.FAKE_CLAUDE_STATE
  const seed = Number(env.FAKE_CLAUDE_SEED ?? 1)

  const readState = () => {
    if (statePath === undefined) {
      return { count: 0, calls: [] }
    }
    try {
      return JSON.parse(readFileSync(statePath, 'utf8'))
    } catch {
      return { count: 0, calls: [] }
    }
  }
  const state = readState()
  state.count += 1
  state.calls.push({ args, cwd, files: readdirSync(cwd).sort() })
  if (statePath !== undefined) {
    writeFileSync(statePath, JSON.stringify(state))
  }

  const answer = (text) => ({
    code: 0,
    stdout: `${JSON.stringify({ type: 'result', is_error: false, result: text })}\n`,
    stderr: '',
  })

  if (mode === 'fail') {
    return { code: 3, stdout: '', stderr: 'not logged in\n' }
  }
  if (mode === 'echo') {
    return answer('echo')
  }
  if (mode === 'garbage') {
    return answer('not json')
  }
  if (mode === 'pair-garbage' && prompt.includes('"better"')) {
    return answer('not json')
  }

  const line = (name) => new RegExp(`^${name}: (.*)$`, 'm').exec(prompt)?.[1]?.trim() ?? ''
  const palette = line('Palette')
    .split(',')
    .map((c) => c.trim())
    .filter(Boolean)
  const light = line('Light') || 'top-left'
  const paletteDistance = paletteDistanceOf(palette.map(hexToRgb))
  const quality = (file) => qualityOf(join(cwd, file), { palette, light, paletteDistance })

  // A seeded random from the seed and the call count (mulberry32).
  const random = (salt) => {
    let t = (seed * 1000003 + state.count * 7919 + salt * 104729) >>> 0
    t = (t + 0x6d2b79f5) >>> 0
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }

  const files = readdirSync(cwd)
    .filter((name) => name.endsWith('.png'))
    .sort()
  if (prompt.includes('"better"')) {
    const [a, b] = files.map(quality)
    // On equal quality the pick is random, from the seed and the call count.
    const first = (a ?? 0) === (b ?? 0) ? random(99) < 0.5 : (a ?? 0) > (b ?? 0)
    return answer(JSON.stringify({ better: first ? 'a' : 'b' }))
  }
  const q = quality(files[0] ?? 'a.png')
  const scores = {}
  ;['fit', 'style', 'set', 'form', 'mood'].forEach((name, index) => {
    const noise = random(index + 1) * 0.6 - 0.3
    scores[name] = Math.min(4, Math.max(0, Math.round(4 * q + noise)))
  })
  return answer(JSON.stringify(scores))
}

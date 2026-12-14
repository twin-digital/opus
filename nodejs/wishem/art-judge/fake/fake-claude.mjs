#!/usr/bin/env node
// A fake of `claude -p` for tests. It judges an image by measures, so a damaged image scores lower.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { oklabDistance, hexToRgb } from '../dist/colour.js'
import { gridMeasure } from '../dist/measures/floors.js'
import { lightMeasure } from '../dist/measures/light.js'
import { scaleOf } from '../dist/measures/scale.js'
import { readPng } from '../dist/png.js'

const args = process.argv.slice(2)
const prompt = args[args.indexOf('-p') + 1] ?? ''
const mode = process.env.FAKE_CLAUDE_MODE ?? ''
const statePath = process.env.FAKE_CLAUDE_STATE
const seed = Number(process.env.FAKE_CLAUDE_SEED ?? 1)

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
state.calls.push({ args, cwd: process.cwd(), files: readdirSync('.').sort() })
if (statePath !== undefined) {
  writeFileSync(statePath, JSON.stringify(state))
}

const answer = (text) => {
  process.stdout.write(`${JSON.stringify({ type: 'result', is_error: false, result: text })}\n`)
}

if (mode === 'fail') {
  process.stderr.write('not logged in\n')
  process.exit(3)
}
if (mode === 'echo') {
  answer('echo')
  process.exit(0)
}
if (mode === 'garbage') {
  answer('not json')
  process.exit(0)
}

if (mode === 'pair-garbage' && prompt.includes('"better"')) {
  answer('not json')
  process.exit(0)
}

const line = (name) => new RegExp(`^${name}: (.*)$`, 'm').exec(prompt)?.[1]?.trim() ?? ''
const palette = line('Palette')
  .split(',')
  .map((c) => c.trim())
  .filter(Boolean)
const light = line('Light') || 'top-left'
const paletteRgb = palette.map(hexToRgb)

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
const distances = new Map()
const paletteDistance = (r, g, b) => {
  const key = (r << 16) | (g << 8) | b
  let found = distances.get(key)
  if (found === undefined) {
    found = Math.min(...paletteRgb.map((p) => oklabDistance([r, g, b], p)))
    distances.set(key, found)
  }
  return found
}

const quality = (file) => {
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
      distance += paletteRgb.length === 0 ? 0 : paletteDistance(data[i], data[i + 1], data[i + 2])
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

// A seeded random from the seed and the call count (mulberry32).
const random = (salt) => {
  let t = (seed * 1000003 + state.count * 7919 + salt * 104729) >>> 0
  t = (t + 0x6d2b79f5) >>> 0
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

const files = readdirSync('.')
  .filter((name) => name.endsWith('.png'))
  .sort()
if (prompt.includes('"better"')) {
  const [a, b] = files.map(quality)
  // On equal quality the pick is random, from the seed and the call count.
  const first = (a ?? 0) === (b ?? 0) ? random(99) < 0.5 : (a ?? 0) > (b ?? 0)
  answer(JSON.stringify({ better: first ? 'a' : 'b' }))
} else {
  const q = quality(files[0] ?? 'a.png')
  const scores = {}
  ;['fit', 'style', 'set', 'form', 'mood'].forEach((name, index) => {
    const noise = random(index + 1) * 0.6 - 0.3
    scores[name] = Math.min(4, Math.max(0, Math.round(4 * q + noise)))
  })
  answer(JSON.stringify(scores))
}

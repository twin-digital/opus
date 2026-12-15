/**
 * The checks of the image pipeline. The stage scripts and `loadChecks()` of `./node` use this one file.
 * The file imports nothing and uses no Node.js API and no random value.
 */

export interface Rgba {
  readonly width: number
  readonly height: number
  readonly data: Uint8Array
}

export interface Verdict {
  readonly pass: boolean
  readonly reason: string
  readonly measures: Readonly<Record<string, number>>
}

export interface NamedPicture {
  readonly name: string
  readonly picture: Rgba
}

export interface Checks {
  size(p: Rgba, s: { width: number; height: number }): Verdict
  alpha(p: Rgba, s?: { opaque?: boolean }): Verdict
  palette(p: Rgba, s?: { colours?: number }): Verdict
  margin(p: Rgba, s?: { margin?: number; min?: number; max?: number }): Verdict
  body(p: Rgba, s?: { share?: number }): Verdict
  setPalette(set: readonly NamedPicture[], s?: { colours?: number }): Verdict
  pair(set: readonly NamedPicture[], s?: { differ?: number }): Verdict
  series(
    set: readonly NamedPicture[],
    s?: { keep2Min?: number; keep2Max?: number; keep3Min?: number; keep3Max?: number },
  ): Verdict
  /**
   * The opaque RGB colours of a picture as `#rrggbb`, sorted.
   */
  coloursOf(p: Rgba): readonly string[]
}

const pass = (measures: Record<string, number>): Verdict => ({ pass: true, reason: '', measures })
const fail = (reason: string, measures: Record<string, number>): Verdict => ({ pass: false, reason, measures })

/**
 * Two decimals.
 */
const percent = (value: number): number => Math.round(value * 100) / 100

const count = (n: number, noun: string): string => `${String(n)} ${noun}${n === 1 ? '' : 's'}`

/**
 * A pixel that is not fully transparent is opaque for each check but `alpha`.
 */
const isOpaque = (p: Rgba, index: number): boolean => p.data[index * 4 + 3] !== 0

const total = (p: Rgba): number => p.width * p.height

const colourKey = (p: Rgba, index: number): number =>
  ((p.data[index * 4] ?? 0) << 16) | ((p.data[index * 4 + 1] ?? 0) << 8) | (p.data[index * 4 + 2] ?? 0)

const colourSet = (pictures: readonly Rgba[]): Set<number> => {
  const found = new Set<number>()
  for (const p of pictures) {
    for (let i = 0; i < total(p); i += 1) {
      if (isOpaque(p, i)) {
        found.add(colourKey(p, i))
      }
    }
  }
  return found
}

const hex = (key: number): string => `#${key.toString(16).padStart(6, '0')}`

const coloursOf = (p: Rgba): readonly string[] => [...colourSet([p])].sort((a, b) => a - b).map(hex)

const opaqueCount = (p: Rgba): number => {
  let n = 0
  for (let i = 0; i < total(p); i += 1) {
    if (isOpaque(p, i)) {
      n += 1
    }
  }
  return n
}

const sizeText = (p: Rgba): string => `${String(p.width)} x ${String(p.height)} pixels`

const size: Checks['size'] = (p, s) => {
  const measures = { width: p.width, height: p.height }
  return p.width === s.width && p.height === s.height ?
      pass(measures)
    : fail(`The picture is ${sizeText(p)}, not ${String(s.width)} x ${String(s.height)}.`, measures)
}

const alpha: Checks['alpha'] = (p, s) => {
  let partial = 0
  let notOpaque = 0
  for (let i = 0; i < total(p); i += 1) {
    const a = p.data[i * 4 + 3]
    if (a !== 0 && a !== 255) {
      partial += 1
    }
    if (a !== 255) {
      notOpaque += 1
    }
  }
  if (s?.opaque === true) {
    const measures = { partial, notOpaque }
    return notOpaque === 0 ?
        pass(measures)
      : fail(`${count(notOpaque, 'pixel')} ${notOpaque === 1 ? 'is' : 'are'} not fully opaque.`, measures)
  }
  if (partial > 0) {
    const measures: Record<string, number> = s?.opaque === false ? { partial, corners: 0 } : { partial }
    return fail(
      `${count(partial, 'pixel')} ${partial === 1 ? 'is' : 'are'} not fully transparent or fully opaque.`,
      measures,
    )
  }
  if (s?.opaque !== false) {
    return pass({ partial })
  }
  const last = total(p) - 1
  const corners = [0, p.width - 1, last - p.width + 1, last].filter((i) => p.data[i * 4 + 3] !== 0).length
  const measures = { partial, corners }
  return corners === 0 ?
      pass(measures)
    : fail(`${String(corners)} of the 4 corner pixels ${corners === 1 ? 'is' : 'are'} not transparent.`, measures)
}

const palette: Checks['palette'] = (p, s) => {
  const limit = s?.colours ?? 24
  const colours = colourSet([p]).size
  return colours <= limit ?
      pass({ colours })
    : fail(`The picture has ${String(colours)} colours, more than ${String(limit)}.`, { colours })
}

const margin: Checks['margin'] = (p, s) => {
  const frame = s?.margin ?? 1
  const min = s?.min ?? 25
  const max = s?.max ?? 90
  let marginPixels = 0
  let opaque = 0
  for (let y = 0; y < p.height; y += 1) {
    for (let x = 0; x < p.width; x += 1) {
      if (!isOpaque(p, y * p.width + x)) {
        continue
      }
      opaque += 1
      if (x < frame || x >= p.width - frame || y < frame || y >= p.height - frame) {
        marginPixels += 1
      }
    }
  }
  const fill = total(p) === 0 ? 0 : (opaque / total(p)) * 100
  const measures = { marginPixels, fill: percent(fill) }
  if (marginPixels > 0) {
    return fail(
      `${count(marginPixels, 'pixel')} in the margin of ${count(frame, 'pixel')} ${marginPixels === 1 ? 'is' : 'are'} not transparent.`,
      measures,
    )
  }
  if (fill < min || fill > max) {
    return fail(
      `The opaque pixels are ${String(percent(fill))} percent of the picture, not ${String(min)} to ${String(max)} percent.`,
      measures,
    )
  }
  return pass(measures)
}

/**
 * The size of the largest group of opaque pixels that touch at an edge or a corner.
 */
const largestBody = (p: Rgba): number => {
  const seen = new Uint8Array(total(p))
  let largest = 0
  const stack: number[] = []
  for (let start = 0; start < total(p); start += 1) {
    if (seen[start] === 1 || !isOpaque(p, start)) {
      continue
    }
    let size = 0
    seen[start] = 1
    stack.push(start)
    for (let at = stack.pop(); at !== undefined; at = stack.pop()) {
      size += 1
      const x = at % p.width
      const y = Math.floor(at / p.width)
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          const nx = x + dx
          const ny = y + dy
          if (nx < 0 || ny < 0 || nx >= p.width || ny >= p.height) {
            continue
          }
          const next = ny * p.width + nx
          if (seen[next] === 1 || !isOpaque(p, next)) {
            continue
          }
          seen[next] = 1
          stack.push(next)
        }
      }
    }
    largest = Math.max(largest, size)
  }
  return largest
}

const body: Checks['body'] = (p, s) => {
  const limit = s?.share ?? 80
  const opaque = opaqueCount(p)
  if (opaque === 0) {
    return fail('The picture has no opaque pixel.', { share: 0, opaque })
  }
  const share = (largestBody(p) / opaque) * 100
  const measures = { share: percent(share), opaque }
  return share >= limit ?
      pass(measures)
    : fail(
        `The largest body is ${String(percent(share))} percent of the opaque pixels, less than ${String(limit)}.`,
        measures,
      )
}

const setPalette: Checks['setPalette'] = (set, s) => {
  const limit = s?.colours ?? 24
  const colours = colourSet(set.map(({ picture }) => picture)).size
  const measures: Record<string, number> = { colours }
  for (const { name, picture } of set) {
    measures[`colours.${name}`] = colourSet([picture]).size
  }
  return colours <= limit ?
      pass(measures)
    : fail(`The set has ${String(colours)} colours, more than ${String(limit)}.`, measures)
}

/**
 * The fault of a set with the wrong number of pictures or with pictures of different sizes.
 */
const setFault = (set: readonly NamedPicture[], length: number): string | undefined => {
  if (set.length !== length) {
    return `The set has ${count(set.length, 'picture')}, not ${String(length)}.`
  }
  const [first] = set
  const other = set.find(
    ({ picture }) => picture.width !== first.picture.width || picture.height !== first.picture.height,
  )
  return other === undefined ? undefined : (
      `${other.name} is ${sizeText(other.picture)}, not ${String(first.picture.width)} x ${String(first.picture.height)} like ${first.name}.`
    )
}

const pair: Checks['pair'] = (set, s) => {
  const limit = s?.differ ?? 8
  const fault = setFault(set, 2)
  if (fault !== undefined) {
    return fail(fault, {})
  }
  const [one, two] = set
  let differing = 0
  for (let i = 0; i < one.picture.data.length; i += 1) {
    // Count in whole pixels below.
    if (i % 4 === 0 && pixelDiffers(one.picture, two.picture, i / 4)) {
      differing += 1
    }
  }
  const differ = total(one.picture) === 0 ? 0 : (differing / total(one.picture)) * 100
  const measures = { differ: percent(differ) }
  const a = [...colourSet([one.picture])].sort((x, y) => x - y)
  const b = [...colourSet([two.picture])].sort((x, y) => x - y)
  if (a.length !== b.length || a.some((value, index) => value !== b[index])) {
    return fail('The two pictures have different colours.', measures)
  }
  return differ >= limit ?
      pass(measures)
    : fail(
        `The two pictures differ in ${String(percent(differ))} percent of the pixels, less than ${String(limit)}.`,
        measures,
      )
}

const pixelDiffers = (a: Rgba, b: Rgba, index: number): boolean => {
  for (let c = 0; c < 4; c += 1) {
    if (a.data[index * 4 + c] !== b.data[index * 4 + c]) {
      return true
    }
  }
  return false
}

/**
 * The count of opaque pixels of `next` that are not the same opaque pixel of `before`.
 */
const newPixels = (before: Rgba, next: Rgba): number => {
  let n = 0
  for (let i = 0; i < total(next); i += 1) {
    if (isOpaque(next, i) && !(isOpaque(before, i) && !pixelDiffers(before, next, i))) {
      n += 1
    }
  }
  return n
}

const series: Checks['series'] = (set, s) => {
  const fault = setFault(set, 3)
  if (fault !== undefined) {
    return fail(fault, {})
  }
  const [one, two, three] = set
  const base = opaqueCount(one.picture)
  const new2 = newPixels(one.picture, two.picture)
  const new3 = newPixels(two.picture, three.picture)
  const keep2 = base === 0 ? 0 : (opaqueCount(two.picture) / base) * 100
  const keep3 = base === 0 ? 0 : (opaqueCount(three.picture) / base) * 100
  const measures = { keep2: percent(keep2), keep3: percent(keep3), new2, new3 }
  if (new2 > 0) {
    return fail(`${two.name} has ${count(new2, 'opaque pixel')} that ${one.name} has not.`, measures)
  }
  if (new3 > 0) {
    return fail(`${three.name} has ${count(new3, 'opaque pixel')} that ${two.name} has not.`, measures)
  }
  const ranges = [
    { name: two.name, value: keep2, min: s?.keep2Min ?? 65, max: s?.keep2Max ?? 85 },
    { name: three.name, value: keep3, min: s?.keep3Min ?? 30, max: s?.keep3Max ?? 50 },
  ]
  for (const { name, value, min, max } of ranges) {
    if (value < min || value > max) {
      return fail(
        `${name} keeps ${String(percent(value))} percent of the opaque pixels, not ${String(min)} to ${String(max)} percent.`,
        measures,
      )
    }
  }
  return pass(measures)
}

export const checks: Checks = { size, alpha, palette, margin, body, setPalette, pair, series, coloursOf }

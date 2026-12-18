// Writes the SVG diagrams of the architecture documents.
// Usage: node render.mjs [--check] [--packages <folder>] [--out <folder>]
// Each diagram is described once, below. The script writes one file for each theme.
// Colors come from the role tokens of the workbench. Text uses the standard typeface of the system.
// The script writes C4 diagrams, an entity diagram, and the package dependency view (docs/diagrams.md).
// The package dependency view comes from the package.json files of the packages and from the layers below.
// The script fails, and writes no file, when the packages disagree with the layers or with the table of the packages.
// With --check, the script writes no file. It fails when a file on the disk is not current.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { parseArgs } from 'node:util'

const here = import.meta.dirname
const tokensFile = join(here, '..', '..', 'ui', 'src', 'styles', 'tokens.css')

const { values: options } = parseArgs({
  options: {
    check: { type: 'boolean', default: false },
    packages: { type: 'string', default: join(here, '..', '..') },
    out: { type: 'string', default: here },
  },
})
const packagesFolder = resolve(options.packages)
const outFolder = resolve(options.out)

// ---------------------------------------------------------------------------
// Colors
// ---------------------------------------------------------------------------

/** Reads the custom properties of the `:root, [data-theme]` block. */
const readTokens = () => {
  const css = readFileSync(tokensFile, 'utf8')
  const block = /:root,\s*\[data-theme\]\s*\{([^}]*)\}/.exec(css)
  if (!block) {
    throw new Error(`No token block in ${tokensFile}`)
  }
  const tokens = new Map()
  for (const match of block[1].matchAll(/--([a-z0-9-]+)\s*:\s*([^;]+);/g)) {
    tokens.set(match[1], match[2].trim())
  }
  return tokens
}

/** Gives the color of a role token in one theme. */
const resolveColor = (tokens, name, theme) => {
  const read = (tokenName) => {
    const value = tokens.get(tokenName)
    if (value === undefined) {
      throw new Error(`Token --${tokenName} is not in ${tokensFile}`)
    }
    return value
  }
  let value = read(name)
  while (/var\(--/.test(value)) {
    value = value.replace(/var\(--([a-z0-9-]+)\)/g, (_, inner) => read(inner))
  }
  value = value.replace(/light-dark\(\s*([^,()]+?)\s*,\s*([^,()]+?)\s*\)/g, (_, light, dark) =>
    theme === 'light' ? light : dark,
  )
  if (!/^#[0-9a-fA-F]{6}$/.test(value)) {
    throw new Error(`Token --${name} is not a plain color in the ${theme} theme: ${value}`)
  }
  return value.toLowerCase()
}

/** Mixes color `b` into color `a`. `amount` is the share of `b`, from 0 to 1. */
const mix = (a, b, amount) => {
  const channel = (hex, index) => parseInt(hex.slice(1 + index * 2, 3 + index * 2), 16)
  return `#${[0, 1, 2]
    .map((index) =>
      Math.round(channel(a, index) * (1 - amount) + channel(b, index) * amount)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`
}

const roles = {
  ground: 'ground',
  surface: 'surface',
  line: 'line',
  night: 'night',
  fg: 'fg',
  fgMuted: 'fg-muted',
  controlBorder: 'control-border',
  maker: 'maker',
  makerText: 'maker-text',
  accentText: 'accent-text',
}

/** The colors of one theme: the role tokens and the tints that the diagrams derive from them. */
const buildColors = (tokens, theme) => {
  const c = Object.fromEntries(Object.entries(roles).map(([key, token]) => [key, resolveColor(tokens, token, theme)]))
  return {
    ...c,
    groupFill: mix(c.ground, c.accentText, 0.07),
    tint: mix(c.surface, c.accentText, 0.12),
    border: mix(c.line, c.fgMuted, 0.2),
    componentBorder: mix(c.line, c.accentText, 0.6),
    flow: c.makerText,
    quiet: c.controlBorder,
    uses: c.fgMuted,
  }
}

// ---------------------------------------------------------------------------
// Text: the one place that decides how text is drawn
// ---------------------------------------------------------------------------

// The three text sizes of a diagram.
const SIZE = { title: 18, name: 15, detail: 12 }

const SANS = "system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif"

// Width of a glyph as a share of the font size. The values assume a wide system font.
const WIDTH = { regular: 0.6, bold: 0.62 }

const escapeXml = (value) =>
  value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')

const num = (value) => String(Math.round(value * 100) / 100)

/** The estimated width of a line, for the overflow check. */
const textWidth = (line, { size, weight = 400 }) => line.length * size * (weight >= 600 ? WIDTH.bold : WIDTH.regular)

/** Draws one line of text. `maxWidth` is the width that the text must fit in. */
const text = (c, { x, y, line, size = SIZE.detail, weight = 400, color = c.fg, anchor = 'start', maxWidth }) => {
  if (maxWidth !== undefined && textWidth(line, { size, weight }) > maxWidth) {
    throw new Error(`The text does not fit in ${String(maxWidth)} px: ${line}`)
  }
  return `<text x="${num(x)}" y="${num(y)}" font-family="${SANS}" font-weight="${String(weight)}" font-size="${num(size)}" fill="${color}" text-anchor="${anchor}">${escapeXml(line)}</text>`
}

// ---------------------------------------------------------------------------
// Shapes
// ---------------------------------------------------------------------------

const PAD = 8
const PERSON_ICON = '<circle cx="20" cy="12" r="6.5"/><path d="M7 35c0-8 6-12 13-12s13 4 13 12"/>'

const rect = ({ x, y, w, h }, radius, attributes) =>
  `<rect x="${num(x)}" y="${num(y)}" width="${num(w)}" height="${num(h)}" rx="${num(radius)}" ${attributes}/>`

/** The path of a store: a cylinder. */
const cylinder = ({ x, y, w, h }, ry) => {
  const rx = w / 2
  return `M${num(x)} ${num(y + ry)} a${num(rx)} ${num(ry)} 0 0 1 ${num(w)} 0 v${num(h - 2 * ry)} a${num(rx)} ${num(ry)} 0 0 1 ${num(-w)} 0 z`
}

/** The label of a boundary: the name and the type, for example `Wishem [Software System]`. */
const group = (c, item) =>
  [
    rect(item, 14, `fill="${c.groupFill}" stroke="${c.border}" stroke-width="1.5" stroke-dasharray="7 5"`),
    text(c, {
      x: item.x + 16,
      y: item.y + 26,
      line: item.label,
      size: SIZE.detail,
      weight: 600,
      color: c.fgMuted,
      maxWidth: item.w - 32,
    }),
  ].join('\n')

/** Fill and stroke of each element shape. `focus` marks the element that the diagram is about. */
const shapeStyle = (c, shape, focus) => {
  if (focus) {
    return { fill: c.maker, stroke: 'none', ink: c.night, muted: c.night }
  }
  const fill =
    shape === 'person' ? c.tint
    : shape === 'external' ? mix(c.surface, c.fgMuted, 0.2)
    : c.surface
  const stroke = shape === 'component' ? c.componentBorder : c.border
  return { fill, stroke, ink: c.fg, muted: c.fgMuted }
}

// Space of a line in an element card, and the height of a store top.
const LEAD = { name: 21, type: 18, description: 16 }
const ICON_SIZE = 28
const STORE_RY = 8
const DESCRIPTION_LINES = 3

/** Breaks a line of description into at most `maxLines` lines that fit `maxWidth`. */
const wrap = (line, maxWidth, maxLines) => {
  const lines = []
  let current = ''
  for (const word of line.split(' ')) {
    const next = current === '' ? word : `${current} ${word}`
    if (current !== '' && textWidth(next, { size: SIZE.detail }) > maxWidth) {
      lines.push(current)
      current = word
    } else {
      current = next
    }
  }
  lines.push(current)
  if (lines.length > maxLines) {
    throw new Error(`The description needs ${String(lines.length)} lines, more than ${String(maxLines)}: ${line}`)
  }
  return lines
}

/**
 * An element: a name, a type and technology in brackets, and an optional description.
 * `shape` is `person`, `system`, `external`, `container`, `store`, or `component`.
 */
const element = (c, item) => {
  const { x, y, w, h, shape, name, type, description, pkg, focus = false, descriptionLines = DESCRIPTION_LINES } = item
  const style = shapeStyle(c, shape, focus)
  const attributes = `fill="${style.fill}" stroke="${style.stroke}" filter="url(#shadow)"`
  const out = [shape === 'store' ? `<path d="${cylinder(item, STORE_RY)}" ${attributes}/>` : rect(item, 14, attributes)]
  if (shape === 'store') {
    out.push(
      `<path d="M${num(x)} ${num(y + STORE_RY)} a${num(w / 2)} ${num(STORE_RY)} 0 0 0 ${num(w)} 0" fill="none" stroke="${style.stroke === 'none' ? c.night : style.stroke}"/>`,
    )
  }
  const inner = w - 2 * PAD
  const lines = [
    { line: name, size: SIZE.name, weight: 600, color: style.ink, lead: LEAD.name },
    { line: type, size: SIZE.detail, weight: 400, color: style.muted, lead: LEAD.type },
    ...(pkg === undefined ? [] : [{ line: pkg, size: SIZE.detail, weight: 400, color: style.muted, lead: LEAD.type }]),
    ...(description === undefined ? [] : wrap(description, inner, descriptionLines)).map((line) => ({
      line,
      size: SIZE.detail,
      weight: 400,
      color: style.muted,
      lead: LEAD.description,
    })),
  ]
  const iconBlock = shape === 'person' ? ICON_SIZE + 8 : 0
  const block = iconBlock + lines.reduce((sum, line) => sum + line.lead, 0)
  const areaTop = shape === 'store' ? y + 2 * STORE_RY : y
  const area = shape === 'store' ? h - 3 * STORE_RY : h
  if (block > area - 8) {
    throw new Error(`The text of ${name} is ${String(block)} px high and does not fit in ${String(area - 8)} px`)
  }
  let cursor = areaTop + (area - block) / 2
  if (shape === 'person') {
    const scale = ICON_SIZE / 40
    out.push(
      `<g transform="translate(${num(x + (w - ICON_SIZE) / 2)} ${num(cursor)}) scale(${num(scale)})" fill="none" stroke="${focus ? c.night : c.accentText}" stroke-width="${num(2 / scale)}" stroke-linecap="round" stroke-linejoin="round">${PERSON_ICON}</g>`,
    )
    cursor += iconBlock
  }
  for (const { lead, ...line } of lines) {
    out.push(text(c, { ...line, x: x + w / 2, y: cursor + lead - 5, anchor: 'middle', maxWidth: inner }))
    cursor += lead
  }
  return out.join('\n')
}

// Least visible line, in px, of an arrow. A labeled arrow keeps `MIN_SIDE` on each side of its chip.
const MIN_PLAIN = 56
const MIN_SIDE = 28
const CHIP_PAD = 22

/** The lines of a label: the lines that the label gives, or the verb phrase and the technology in brackets. */
const labelLines = (label) => {
  if (label.includes('\n')) {
    return label.split('\n')
  }
  const split = label.indexOf(' [')
  return split === -1 ? [label] : [label.slice(0, split), label.slice(split + 1)]
}

/** The chips that the current diagram draws. */
const chips = []

/** Fails the run when a chip is less than 4 units from an edge of the image. */
const checkChips = (width, height) => {
  for (const { x, y, w, h, line } of chips.splice(0)) {
    if (x < 4 || y < 4 || x + w > width - 4 || y + h > height - 4) {
      throw new Error(`The label "${line.replaceAll('\n', ' ')}" is less than 4 units from the edge of the image`)
    }
  }
}

/** The size of the chip of a label. */
const chipSize = (label) => ({
  w: Math.max(...labelLines(label).map((line) => textWidth(line, { size: SIZE.detail, weight: 500 }))) + CHIP_PAD,
  h: labelLines(label).length === 1 ? 24 : 10 + 15 * labelLines(label).length,
})

/** Fails the run when an arrow is too short to read, or when its chip leaves too little line. */
const checkLength = ({ points, label }) => {
  let length = 0
  let before
  let half = 0
  for (let i = 1; i < points.length; i++) {
    const [ax, ay] = points[i - 1]
    const [bx, by] = points[i]
    if (label !== undefined && before === undefined) {
      const [px, py] = label.at
      const onSegment =
        (bx - ax) * (py - ay) === (by - ay) * (px - ax) &&
        px >= Math.min(ax, bx) &&
        px <= Math.max(ax, bx) &&
        py >= Math.min(ay, by) &&
        py <= Math.max(ay, by)
      if (onSegment) {
        before = length + Math.hypot(px - ax, py - ay)
        const chip = chipSize(label.line)
        half = ay === by ? chip.w / 2 : chip.h / 2
      }
    }
    length += Math.hypot(bx - ax, by - ay)
  }
  if (label === undefined) {
    if (length < MIN_PLAIN) {
      throw new Error(`The arrow shows ${num(length)} px of line, less than ${String(MIN_PLAIN)} px`)
    }
    return
  }
  if (before === undefined) {
    throw new Error(`The label is not on its arrow: ${label.line}`)
  }
  const side = Math.min(before - half, length - before - half)
  if (side < MIN_SIDE) {
    throw new Error(
      `The label leaves ${num(side)} px of line beside it, less than ${String(MIN_SIDE)} px: ${label.line}`,
    )
  }
}

const ARROW_RADIUS = 10
const HEAD_LENGTH = 11
const HEAD_HALF = 5.5

/** The path through `points` with round corners. It stops at `end`. */
const roundedPath = (points, end) => {
  const all = [...points.slice(0, -1), end]
  let d = `M${num(all[0][0])} ${num(all[0][1])}`
  for (let i = 1; i < all.length - 1; i++) {
    const [px, py] = all[i - 1]
    const [cx, cy] = all[i]
    const [nx, ny] = all[i + 1]
    const before = Math.hypot(cx - px, cy - py)
    const after = Math.hypot(nx - cx, ny - cy)
    const r = Math.min(ARROW_RADIUS, before / 2, after / 2)
    d += ` L${num(cx - ((cx - px) / before) * r)} ${num(cy - ((cy - py) / before) * r)}`
    d += ` Q${num(cx)} ${num(cy)} ${num(cx + ((nx - cx) / after) * r)} ${num(cy + ((ny - cy) / after) * r)}`
  }
  const last = all[all.length - 1]
  return `${d} L${num(last[0])} ${num(last[1])}`
}

/** The head of an arrow: a triangle with its tip at `tip`, pointing along the unit vector `(ux, uy)`. */
const arrowHead = ([tipX, tipY], ux, uy) => {
  const baseX = tipX - ux * HEAD_LENGTH
  const baseY = tipY - uy * HEAD_LENGTH
  return [
    [tipX, tipY],
    [baseX - uy * HEAD_HALF, baseY + ux * HEAD_HALF],
    [baseX + uy * HEAD_HALF, baseY - ux * HEAD_HALF],
  ]
    .map(([x, y]) => `${num(x)},${num(y)}`)
    .join(' ')
}

/**
 * A relationship: an arrow along `points` with a head at the last point.
 * The label (`label.line`) sits on a chip at `label.at`. A technology in brackets goes on a second line.
 * `tone` is `flow` (accent, the primary path) or `quiet` (neutral).
 */
const arrow = (c, item) => {
  const stroke = c[item.tone ?? 'quiet']
  const { points } = item
  const tip = points[points.length - 1]
  const [fromX, fromY] = points[points.length - 2]
  const length = Math.hypot(tip[0] - fromX, tip[1] - fromY)
  const ux = (tip[0] - fromX) / length
  const uy = (tip[1] - fromY) / length
  const out = [
    `<path d="${roundedPath(points, [tip[0] - ux * (HEAD_LENGTH - 1), tip[1] - uy * (HEAD_LENGTH - 1)])}" fill="none" stroke="${stroke}" stroke-width="${num(item.width ?? 2.5)}" stroke-linecap="round" stroke-linejoin="round"/>`,
    `<polygon points="${arrowHead(tip, ux, uy)}" fill="${stroke}" stroke="${stroke}" stroke-width="1" stroke-linejoin="round"/>`,
  ]
  checkLength(item)
  if (item.label !== undefined) {
    const { line, at } = item.label
    const lines = labelLines(line)
    const chip = chipSize(line)
    chips.push({ x: at[0] - chip.w / 2, y: at[1] - chip.h / 2, w: chip.w, h: chip.h, line })
    const color = item.tone === 'flow' ? c.flow : c.fgMuted
    out.push(
      rect(
        { x: at[0] - chip.w / 2, y: at[1] - chip.h / 2, w: chip.w, h: chip.h },
        12,
        `fill="${c.surface}" stroke="${stroke}"`,
      ),
    )
    lines.forEach((part, index) => {
      out.push(
        text(c, {
          x: at[0],
          y: at[1] + 4.5 - ((lines.length - 1) * 15) / 2 + index * 15,
          line: part,
          weight: index === 0 ? 500 : 400,
          color,
          anchor: 'middle',
        }),
      )
    })
  }
  if (item.uses !== undefined) {
    const { from, to } = item.uses
    return [
      `<g class="uses" data-from="${escapeXml(from)}" data-to="${escapeXml(to)}">`,
      `<title>${escapeXml(from)} uses ${escapeXml(to)}</title>`,
      ...out,
      '</g>',
    ].join('\n')
  }
  return out.join('\n')
}

// ---------------------------------------------------------------------------
// Entities and cardinality
// ---------------------------------------------------------------------------

const ENTITY = { head: 36, row: 20, padX: 12, tag: 52 }
const MARK_HALF = 7
const MARK_STROKE = 2

/** An entity card: the name and the keys. A key has `tag` (`PK`, `FK`, or both) and `name`. */
const entity = (c, item) => {
  const { x, y, w, h, name, keys } = item
  if (ENTITY.head + keys.length * ENTITY.row + 8 > h) {
    throw new Error(`The keys of ${name} do not fit in a card of ${String(h)} px`)
  }
  const out = [
    rect(item, 12, `fill="${c.surface}" stroke="${c.border}" filter="url(#shadow)"`),
    text(c, {
      x: x + ENTITY.padX,
      y: y + 24,
      line: name,
      size: SIZE.name,
      weight: 600,
      maxWidth: w - 2 * ENTITY.padX,
    }),
    `<path d="M${num(x)} ${num(y + ENTITY.head)} h${num(w)}" stroke="${c.border}"/>`,
  ]
  keys.forEach((key, index) => {
    const baseline = y + ENTITY.head + 16 + index * ENTITY.row
    out.push(
      text(c, {
        x: x + ENTITY.padX,
        y: baseline,
        line: key.tag,
        weight: 600,
        color: c.accentText,
        maxWidth: ENTITY.tag - 6,
      }),
      text(c, {
        x: x + ENTITY.padX + ENTITY.tag,
        y: baseline,
        line: key.name,
        maxWidth: w - 2 * ENTITY.padX - ENTITY.tag,
      }),
    )
  })
  return out.join('\n')
}

/**
 * The cardinality mark at `p`. `(dx, dy)` is the unit vector from the card along the line.
 * `one` is exactly one (two bars). `many` is zero or more (a circle and a crow's foot).
 * `zero-or-one` is a circle and one bar. `one-or-many` is a bar and a crow's foot.
 */
const cardinality = (c, [px, py], [dx, dy], kind) => {
  const at = (along, across) => [px + dx * along - dy * across, py + dy * along + dx * across]
  const stroke = `stroke="${c.quiet}" stroke-width="${String(MARK_STROKE)}" stroke-linecap="round"`
  const seg = ([ax, ay], [bx, by]) => `M${num(ax)} ${num(ay)} L${num(bx)} ${num(by)}`
  if (kind === 'one') {
    return `<path d="${[10, 16].map((along) => seg(at(along, -MARK_HALF), at(along, MARK_HALF))).join(' ')}" fill="none" ${stroke}/>`
  }
  if (kind === 'zero-or-one') {
    const [zx, zy] = at(20, 0)
    return [
      `<path d="${seg(at(10, -MARK_HALF), at(10, MARK_HALF))}" fill="none" ${stroke}/>`,
      `<circle cx="${num(zx)}" cy="${num(zy)}" r="4.5" fill="${c.ground}" ${stroke}/>`,
    ].join('\n')
  }
  if (kind === 'one-or-many') {
    return `<path d="${[-MARK_HALF, 0, MARK_HALF].map((across) => seg(at(14, 0), at(0, across))).join(' ')} ${seg(at(18, -MARK_HALF), at(18, MARK_HALF))}" fill="none" ${stroke}/>`
  }
  const [cx, cy] = at(22, 0)
  return [
    `<path d="${[-MARK_HALF, 0, MARK_HALF].map((across) => seg(at(14, 0), at(0, across))).join(' ')}" fill="none" ${stroke}/>`,
    `<circle cx="${num(cx)}" cy="${num(cy)}" r="4.5" fill="${c.ground}" ${stroke}/>`,
  ].join('\n')
}

/**
 * A relationship between two entity cards: a straight line with a cardinality mark at each end.
 * The label (`label.line`) sits on a chip at `label.at`.
 */
const relationship = (c, item) => {
  const { from, to, label } = item
  checkLength({ points: [from, to], label })
  const length = Math.hypot(to[0] - from[0], to[1] - from[1])
  const ux = (to[0] - from[0]) / length
  const uy = (to[1] - from[1]) / length
  const out = [
    `<path d="M${num(from[0])} ${num(from[1])} L${num(to[0])} ${num(to[1])}" fill="none" stroke="${c.quiet}" stroke-width="${String(MARK_STROKE)}"/>`,
    cardinality(c, from, [ux, uy], item.fromMark),
    cardinality(c, to, [-ux, -uy], item.toMark),
  ]
  if (label !== undefined) {
    const chip = chipSize(label.line)
    const [ax, ay] = label.at
    chips.push({ x: ax - chip.w / 2, y: ay - chip.h / 2, w: chip.w, h: chip.h, line: label.line })
    out.push(
      rect(
        { x: ax - chip.w / 2, y: ay - chip.h / 2, w: chip.w, h: chip.h },
        12,
        `fill="${c.surface}" stroke="${c.quiet}"`,
      ),
      text(c, { x: ax, y: ay + 4.5, line: label.line, weight: 500, color: c.fgMuted, anchor: 'middle' }),
    )
  }
  return out.join('\n')
}

// ---------------------------------------------------------------------------
// Legend
// ---------------------------------------------------------------------------

const SAMPLE_W = 26
const SAMPLE_H = 16
const LEGEND_H = 44

/** A small sample of a shape, a boundary, or a relationship. `cy` is the middle of the sample. */
const sample = (c, kind, x, cy) => {
  const box = { x, y: cy - SAMPLE_H / 2, w: SAMPLE_W, h: SAMPLE_H }
  if (kind === 'flow' || kind === 'quiet' || kind === 'uses') {
    const color = c[kind]
    return [
      `<path d="M${num(x)} ${num(cy)} L${num(x + SAMPLE_W - HEAD_LENGTH + 1)} ${num(cy)}" stroke="${color}" stroke-width="${kind === 'uses' ? '2' : '2.5'}" stroke-linecap="round"/>`,
      `<polygon points="${arrowHead([x + SAMPLE_W, cy], 1, 0)}" fill="${color}" stroke="${color}" stroke-width="1" stroke-linejoin="round"/>`,
    ].join('\n')
  }
  if (kind === 'band') {
    return rect(box, 5, `fill="${c.groupFill}" stroke="${c.border}" stroke-width="1.5"`)
  }
  if (kind === 'card') {
    return rect(box, 5, `fill="${c.surface}" stroke="${c.border}"`)
  }
  if (kind === 'boundary') {
    return rect(box, 5, `fill="${c.groupFill}" stroke="${c.border}" stroke-width="1.5" stroke-dasharray="4 3"`)
  }
  if (kind === 'store') {
    return [
      `<path d="${cylinder(box, 4)}" fill="${c.surface}" stroke="${c.border}"/>`,
      `<path d="M${num(x)} ${num(box.y + 4)} a${num(SAMPLE_W / 2)} 4 0 0 0 ${num(SAMPLE_W)} 0" fill="none" stroke="${c.border}"/>`,
    ].join('\n')
  }
  if (kind === 'one' || kind === 'many' || kind === 'zero-or-one' || kind === 'one-or-many') {
    return [
      `<path d="M${num(x)} ${num(cy)} L${num(x + SAMPLE_W)} ${num(cy)}" stroke="${c.quiet}" stroke-width="${String(MARK_STROKE)}"/>`,
      cardinality(c, [x + SAMPLE_W, cy], [-1, 0], kind),
    ].join('\n')
  }
  if (kind === 'pk' || kind === 'fk') {
    return text(c, { x, y: cy + 4.5, line: kind.toUpperCase(), weight: 600, color: c.accentText })
  }
  const style = shapeStyle(c, kind === 'focus' ? 'system' : kind, kind === 'focus')
  return rect(box, 5, `fill="${style.fill}" stroke="${style.stroke}"`)
}

/** The legend: a strip with one sample and one label for each shape, color, and line style that the diagram uses. */
const legend = (c, item) => {
  const { x, y, w, entries } = item
  const middle = y + LEGEND_H / 2
  const out = [rect({ x, y, w, h: LEGEND_H }, 12, `fill="${c.surface}" stroke="${c.border}"`)]
  let cursor = x + 16
  out.push(text(c, { x: cursor, y: middle + 4.5, line: 'Legend', weight: 600, color: c.accentText, maxWidth: 60 }))
  cursor += 16 + textWidth('Legend', { size: SIZE.detail, weight: 600 })
  for (const [kind, label] of entries) {
    const width = textWidth(label, { size: SIZE.detail })
    if (cursor + SAMPLE_W + 8 + width > x + w - 16) {
      throw new Error(`The legend does not fit in ${String(w)} px: ${label}`)
    }
    out.push(sample(c, kind, cursor, middle))
    out.push(text(c, { x: cursor + SAMPLE_W + 8, y: middle + 4.5, line: label, color: c.fgMuted }))
    cursor += SAMPLE_W + 8 + width + 18
  }
  return out.join('\n')
}

// ---------------------------------------------------------------------------
// Package dependency view: bands and cards
// ---------------------------------------------------------------------------

const GRID = { columns: 6, left: 124, cardW: 190, gutter: 48 }
// The band holds each column and one gutter at its right.
const BAND = { x: 24, w: GRID.left + GRID.columns * (GRID.cardW + GRID.gutter), top: 64, pad: 14, spacing: 14 }
const ROUTE = {
  portGap: 10,
  stagger: 5,
  trackGap: 12,
  trackClear: 6,
  channelPad: 28,
  laneGap: 8,
  laneGapMin: 4,
  portClear: 6,
  edge: 8,
}
const LABEL = { x: 16, w: 100, line: 16, top: 24 }
const LABEL_LINES_MAX = 6
const CARD_PAD = 8
const CARD_TOP = 14
const CARD_LINES_MAX = 8
const CARD_MIN_H = 56

/** A band: the tinted area of one layer. `labelLines` name the layer, in the column left of the cards. */
const band = (c, item) =>
  [
    rect(item, 14, `fill="${c.groupFill}" stroke="${c.border}" stroke-width="1.5"`),
    ...item.labelLines.map((line, index) =>
      text(c, {
        x: item.x + LABEL.x,
        y: item.y + LABEL.top + index * LABEL.line,
        line,
        size: SIZE.detail,
        weight: 600,
        color: c.fgMuted,
        maxWidth: LABEL.w,
      }),
    ),
  ].join('\n')

/** A package card: the name, then the lines of the lists of packages. */
const packageCard = (c, item) => {
  const { x, y, h, w, name, lines } = item
  const inner = w - 2 * CARD_PAD
  if (h < CARD_TOP + LEAD.name + lines.length * LEAD.description + 8) {
    throw new Error(`The card of ${name} does not fit in ${String(h)} px`)
  }
  const out = [
    rect(item, 12, `fill="${c.surface}" stroke="${c.border}" filter="url(#shadow)"`),
    text(c, {
      x: x + CARD_PAD,
      y: y + CARD_TOP + LEAD.name - 5,
      line: name,
      size: SIZE.name,
      weight: 600,
      maxWidth: inner,
    }),
  ]
  lines.forEach((line, index) => {
    out.push(
      text(c, {
        x: x + CARD_PAD,
        y: y + CARD_TOP + LEAD.name + (index + 1) * LEAD.description - 5,
        line,
        color: c.fgMuted,
        maxWidth: inner,
      }),
    )
  })
  return out.join('\n')
}

const layers = { group, band, card: packageCard, element, entity, arrow, relationship, legend }
const order = ['group', 'band', 'card', 'element', 'entity', 'arrow', 'relationship', 'legend']

// ---------------------------------------------------------------------------
// Diagram descriptions
// ---------------------------------------------------------------------------

const WIDTH_PX = 880
const CARD_W = 250
const CARD_H = 104
const LEFT = 48
const MIDDLE = 315
const RIGHT = 582

/** Builds an element of a diagram. */
const el = (shape, x, y, name, type, description, extra = {}) => ({
  kind: 'element',
  shape,
  x,
  y,
  w: CARD_W,
  h: CARD_H,
  name,
  type,
  description,
  ...extra,
})

// Points on the edge of an element. Without a coordinate, the point is the middle of the edge.
const top = (e, x = e.x + e.w / 2) => [x, e.y]
const bottom = (e, x = e.x + e.w / 2) => [x, e.y + e.h]
const left = (e, y = e.y + e.h / 2) => [e.x, y]
const right = (e, y = e.y + e.h / 2) => [e.x + e.w, y]

const rel = (tone, points, line, at) => ({ kind: 'arrow', tone, points, label: { line, at } })

const SYSTEM = 'Wishem [Software System]'
const TRIAL = 'Image trial harness [Software System]'

// System context: the persons, the software system, and the external systems that Wishem connects to.
// The external systems stand in two rows above the system. The two arrows to them leave the top of the designer,
// run up in their own lanes, and enter the left edge of each system.
const CONTEXT_TOP = 330
const CONTEXT_WIDTH = 880
const EXTERNAL_H = 76
const GITHUB_Y = 48
const GITHUB_H = 92
const NPM_Y = 152
const contextDesigner = el('person', LEFT, CONTEXT_TOP, 'Designer', '[Person]', 'Makes a product with the workbench.', {
  h: 200,
})
const contextEndUser = el('person', LEFT, CONTEXT_TOP + 232, 'End user', '[Person]', 'Runs a product build.', {
  h: 130,
})
const contextWishem = el('system', RIGHT, CONTEXT_TOP, 'Wishem', '[Software System]', 'Holds a model and draws it.', {
  h: 362,
  focus: true,
})
const contextGithub = el(
  'external',
  RIGHT,
  GITHUB_Y,
  'GitHub releases',
  '[External system]',
  'Holds the workbench archive and the sample product build.',
  { h: GITHUB_H },
)
const contextNpm = el(
  'external',
  RIGHT,
  NPM_Y,
  'npm registry',
  '[External system]',
  'Holds the third-party packages.',
  { h: EXTERNAL_H },
)
const CLAUDE_X = RIGHT + CARD_W + 260
const NET_Y = CONTEXT_TOP + 10
const CLAUDE_Y = CONTEXT_TOP + 160
const ANTHROPIC_Y = CLAUDE_Y + CARD_H + 110
const contextElectron = el(
  'external',
  CLAUDE_X,
  GITHUB_Y,
  'Electron releases',
  '[External system]',
  'Holds the releases of Electron.',
  { h: EXTERNAL_H },
)
// The lane of the download runs up between the system and the column of the Claude command.
const ELECTRON_LANE_X = RIGHT + CARD_W + 90
const contextNet = el(
  'external',
  CLAUDE_X,
  NET_Y,
  'Network service',
  '[External system]',
  'Answers the calls of a task.',
)
const contextClaude = el(
  'external',
  CLAUDE_X,
  CLAUDE_Y,
  'Claude command',
  '[External system]',
  'Runs the agent of a wish on the computer of the designer.',
)
const contextAnthropic = el('external', CLAUDE_X, ANTHROPIC_Y, 'Anthropic', '[External system]', 'Answers the prompts.')
const contextArrow = (y, line) =>
  rel('quiet', [right(contextDesigner, CONTEXT_TOP + y), left(contextWishem, CONTEXT_TOP + y)], line, [
    440,
    CONTEXT_TOP + y,
  ])
const GITHUB_LANE_Y = GITHUB_Y + GITHUB_H / 2
const NPM_LANE_Y = NPM_Y + EXTERNAL_H / 2

const context = {
  name: 'context',
  title: 'System context diagram: Wishem',
  description:
    'The designer and the end user use Wishem. The designer starts the workbench in a terminal, edits the model files in a text editor and an image editor, and looks at the page in a web browser. The end user runs a product build and looks at it in a terminal, a web browser, and Godot, or runs the game .exe of a Windows export on Windows. The designer downloads the workbench archive from GitHub releases with npm (GitHub releases also holds the sample product build), and npm gets the third-party packages from the npm registry. Wishem gets the packages of a project from the npm registry with pnpm. Wishem runs the Claude command as a child process for the agent of a wish, and the Claude command sends the prompts to Anthropic over HTTPS. Wishem calls a network service over HTTP or HTTPS for the tasks of the scripts. Wishem downloads the pinned Electron release of a Windows export from Electron releases over HTTPS. Wishem connects to no external system other than these.',
  width: CONTEXT_WIDTH + CLAUDE_X - RIGHT,
  height: ANTHROPIC_Y + CARD_H + 24,
  items: [
    contextDesigner,
    contextEndUser,
    contextWishem,
    contextGithub,
    contextNpm,
    contextClaude,
    contextAnthropic,
    contextNet,
    contextElectron,
    rel(
      'quiet',
      [
        right(contextWishem, CONTEXT_TOP + 22),
        [ELECTRON_LANE_X, CONTEXT_TOP + 22],
        [ELECTRON_LANE_X, GITHUB_Y + EXTERNAL_H / 2],
        left(contextElectron),
      ],
      'Downloads the\nElectron release\n[HTTPS]',
      [ELECTRON_LANE_X, (NPM_Y + CONTEXT_TOP) / 2],
    ),
    contextArrow(36, 'Starts the workbench [terminal]'),
    contextArrow(100, 'Edits the model files [text editor, image editor]'),
    contextArrow(164, 'Looks at the page [web browser]'),
    rel(
      'quiet',
      [right(contextEndUser, CONTEXT_TOP + 297), left(contextWishem, CONTEXT_TOP + 297)],
      'Runs a product\nbuild or the game\n.exe [terminal,\nweb browser,\nGodot, Windows]',
      [440, CONTEXT_TOP + 297],
    ),
    rel(
      'quiet',
      [top(contextDesigner, 110), [110, GITHUB_LANE_Y], left(contextGithub, GITHUB_LANE_Y)],
      'Downloads the workbench archive [npm, HTTPS]',
      [346, GITHUB_LANE_Y],
    ),
    rel(
      'quiet',
      [top(contextDesigner, 200), [200, NPM_LANE_Y], left(contextNpm, NPM_LANE_Y)],
      'Gets the third-party packages [npm, HTTPS]',
      [391, NPM_LANE_Y],
    ),
    rel('quiet', [top(contextWishem, 707), bottom(contextNpm, 707)], 'Gets the packages of a project [pnpm, HTTPS]', [
      707,
      (NPM_Y + EXTERNAL_H + CONTEXT_TOP) / 2,
    ]),
    rel(
      'quiet',
      [right(contextWishem, CLAUDE_Y + CARD_H / 2), left(contextClaude)],
      'Runs the agent\nof a wish [claude -p,\nchild process]',
      [(RIGHT + CARD_W + CLAUDE_X) / 2, CLAUDE_Y + CARD_H / 2],
    ),
    rel(
      'quiet',
      [right(contextWishem, NET_Y + CARD_H / 2), left(contextNet)],
      'Calls the service\nof a task\n[HTTP, HTTPS]',
      [(RIGHT + CARD_W + CLAUDE_X) / 2, NET_Y + CARD_H / 2],
    ),
    rel('quiet', [bottom(contextClaude), top(contextAnthropic)], 'Sends the prompts [HTTPS]', [
      CLAUDE_X + CARD_W / 2,
      (CLAUDE_Y + CARD_H + ANTHROPIC_Y) / 2,
    ]),
    {
      kind: 'legend',
      x: 24,
      y: CONTEXT_TOP + 362 + 32,
      w: CONTEXT_WIDTH - 48,
      entries: [
        ['person', 'Person'],
        ['focus', 'Software system'],
        ['external', 'External system'],
        ['quiet', 'Relationship'],
      ],
    },
  ],
}

// Containers: one column of the runtime units. Each arrow from the designer runs through the area on the right and
// enters the right edge of its unit. A deeper unit gets a line farther to the right and a higher start point, so that
// no two of these lines cross.
const COLUMN = 40
const BLOBS_X = 396
const BLOBS_Y = 384
// Extra space above the workbench process for the arrow to the hidden byte stores.
const BLOBS_GAP = 60
const UNIT_GAP = 70
const STORE_H = 128
const cDesigner = el('person', COLUMN, 64, 'Designer', '[Person]', 'Makes a product with the workbench.', {
  h: 124,
})

const cPage = el(
  'container',
  COLUMN,
  284,
  'Page',
  '[Container: React, web browser]',
  'Draws each component that has a view.',
  { pkg: 'Package: workbench-app' },
)
// The workbench process is taller than a card, so that the right edge holds the arrows of the agent.
const PROCESS_H = 300
const cProcess = el(
  'container',
  COLUMN,
  BLOBS_GAP + 538,
  'Workbench process',
  '[Container: Node.js]',
  'Runs the constructs, and serves the page and the tools.',
  { pkg: 'Package: workbench-app', h: PROCESS_H },
)
const cPcp = el(
  'container',
  COLUMN,
  cProcess.y + cProcess.h + 250,
  'Product construct process',
  '[Container: Node.js]',
  'Runs one product construct.',
  { pkg: 'Package: construct-manager' },
)
const cReaper = el(
  'container',
  COLUMN,
  cPcp.y + CARD_H + 110,
  'Reaper',
  '[Container: Node.js]',
  'Kills a child process when its parent ends.',
  { pkg: 'Package: construct-manager' },
)
const cCheck = el(
  'container',
  COLUMN,
  cReaper.y + CARD_H + 110,
  'Check process',
  '[Container: Node.js]',
  'Loads the product scripts, then ends.',
  { pkg: 'Package: construct-manager' },
)
const cCommand = el(
  'container',
  COLUMN,
  cCheck.y + CARD_H + 150,
  'Wishem command process',
  '[Container: Node.js]',
  'Runs one construct, with no page.',
  { pkg: 'Package: command' },
)
const cModel = el(
  'store',
  COLUMN,
  cCommand.y + CARD_H + 110,
  'Model folder',
  '[Container: JSON, binary files]',
  'Holds the definitions, the state, assets/, and bytes/.',
  { h: STORE_H, pkg: 'Package: workbench' },
)
// The hidden byte stores stand right of the page, above the workbench process.
const cBlobs = el(
  'store',
  BLOBS_X,
  BLOBS_Y,
  'Hidden byte stores',
  '[Container: files]',
  'By content hash, a local cache.',
  { h: STORE_H, w: 184, pkg: 'Package: host-nodejs' },
)
// The secret store stands right of the group, in the free area at the height of the workbench process.
const SECRETS_X = 1390
const SECRETS_W = 230
const SECRETS_LINE_Y = BLOBS_GAP + 538 + 118
// The x of the lane of the Wishem command process into the bottom of the secret store.
const SECRETS_COMMAND_X = SECRETS_X + 76
// The lane of the product process runs left of the network service and turns into the bottom of the secret store.
const SECRETS_BUILD_LANE_X = SECRETS_X - 16
const SECRETS_BUILD_X = SECRETS_X + 24
const cSecrets = el(
  'store',
  SECRETS_X,
  SECRETS_LINE_Y - 64,
  'Secret store',
  '[Container: JSON file]',
  'Holds the secrets of the user, outside each project.',
  { h: STORE_H, w: SECRETS_W, pkg: 'Package: host-nodejs' },
)
// The session log stands in a column right of the secret store. The workbench process enters its left edge, and the
// Wishem command process enters its bottom edge.
const SESSION_X = 1690
const SESSION_W = 230
const SESSION_Y = 500
const SESSION_WRITE_Y = SESSION_Y + 60
const SESSION_READ_X = SESSION_X + 70
const SESSION_COMMAND_Y = 21
const cSession = el(
  'store',
  SESSION_X,
  SESSION_Y,
  'Session log',
  '[Container: JSONL files]',
  'One file for each run of the workbench.',
  { h: STORE_H, w: SESSION_W, pkg: 'Package: host-nodejs' },
)
const cProduct = el(
  'store',
  COLUMN,
  cModel.y + STORE_H + UNIT_GAP,
  'Product model folder',
  '[Container: JSON, binary files]',
  'Holds the model of the mounted product, assets/, and bytes/.',
  { h: STORE_H, pkg: 'Example: sample-product' },
)
const cScripts = el(
  'store',
  COLUMN,
  cProduct.y + STORE_H + UNIT_GAP,
  'Product scripts folder',
  '[Container: .ts and JSON files]',
  'Holds the scripts of the mounted product.',
  { h: STORE_H, pkg: 'Example: sample-product' },
)
const cTests = el(
  'store',
  COLUMN,
  cScripts.y + STORE_H + UNIT_GAP,
  'Product tests folder',
  '[Container: JSON files]',
  'Holds the kept play-tests of the mounted product.',
  { h: STORE_H, pkg: 'Package: host-nodejs' },
)
const cScriptProcess = el(
  'container',
  COLUMN,
  cTests.y + STORE_H + 110,
  'Workbench script process',
  '[Container: Node.js]',
  'Runs the handlers of the workbench scripts.',
  { pkg: 'Package: construct-manager' },
)
const cWorkbenchScripts = el(
  'store',
  COLUMN,
  cScriptProcess.y + CARD_H + 150,
  'Workbench scripts folder',
  '[Container: .ts and JSON files]',
  'Holds the scripts of the workbench.',
  { h: STORE_H, pkg: 'Package: workbench' },
)
// The task process of the workbench stands under the workbench scripts folder and reads it.
const cTask = el(
  'container',
  COLUMN,
  cWorkbenchScripts.y + STORE_H + 150,
  'Task process',
  '[Container: Node.js]',
  'Runs the tasks of the scripts, with the network.',
  { pkg: 'Package: construct-manager' },
)
const cViews = el(
  'store',
  COLUMN,
  cTask.y + CARD_H + UNIT_GAP,
  'Views folders',
  '[Container: .tsx and JSON files]',
  'Holds the views of the workbench and of the product.',
  { h: STORE_H, pkg: 'Package: workbench-app' },
)
const cCcp = el(
  'container',
  COLUMN,
  cViews.y + STORE_H + UNIT_GAP,
  'Code check process',
  '[Container: Node.js]',
  'Checks the code of a script or a view.',
  { pkg: 'Package: agent' },
)
const cReactPage = el(
  'container',
  COLUMN,
  cCcp.y + CARD_H + UNIT_GAP,
  'React page',
  '[Container: React, web browser]',
  'Draws the sample construct.',
  { pkg: 'Package: three-renderers' },
)
const cReactServer = el(
  'container',
  COLUMN,
  cReactPage.y + CARD_H + 150,
  'React page server',
  '[Container: Node.js]',
  'Serves the page and passes its link and bytes.',
  { pkg: 'Package: three-renderers' },
)
const cSample = el(
  'container',
  COLUMN,
  cReactServer.y + CARD_H + 110,
  'Sample construct process',
  '[Container: Node.js]',
  'Runs the sample construct and serves its link and bytes.',
  { pkg: 'Package: three-renderers' },
)
const cPixiProcess = el(
  'container',
  COLUMN,
  cSample.y + CARD_H + 110,
  'PixiJS process',
  '[Container: Node.js]',
  'Serves the page and passes its link and bytes.',
  { pkg: 'Package: pixi-page' },
)
const cPixiPage = el(
  'container',
  COLUMN,
  cPixiProcess.y + CARD_H + 150,
  'PixiJS page',
  '[Container: PixiJS, web browser]',
  'Draws the sample construct and sends the keys.',
  { pkg: 'Package: pixi-page' },
)
const cGodotApp = el(
  'container',
  COLUMN,
  cPixiPage.y + CARD_H + UNIT_GAP,
  'Godot application',
  '[Container: GDScript, Docker]',
  'Draws the construct and writes screenshots.',
  { pkg: 'Package: renderer-godot' },
)
const cGodotRunner = el(
  'container',
  COLUMN,
  cGodotApp.y + CARD_H + 150,
  'Godot runner',
  '[Container: Node.js]',
  'Starts Godot in Docker, carries the link.',
  { pkg: 'Package: renderer-godot' },
)

const cGodotExport = el(
  'container',
  COLUMN,
  cGodotRunner.y + CARD_H + 110,
  'Godot export',
  '[Container: Godot, Docker]',
  'Exports the Godot pack of a build.',
  { pkg: 'Package: renderer-godot' },
)
const cBuildChild = el(
  'container',
  COLUMN,
  cGodotExport.y + CARD_H + 110,
  'Build child process',
  '[Container: Node.js]',
  'Runs one build for a build or an export, then ends.',
  { pkg: 'Package: product-build' },
)
const cBuild = el(
  'store',
  COLUMN,
  cBuildChild.y + CARD_H + 110,
  'Product build',
  '[Container: files]',
  'Holds run.mjs, construct.mjs, the page, the bytes, the model.',
  { h: STORE_H, pkg: 'Package: product-build' },
)
const cProductPage = el(
  'container',
  COLUMN,
  cBuild.y + STORE_H + UNIT_GAP,
  'Product page',
  '[Container: React, web browser]',
  'Draws the product and sends the inputs.',
  { pkg: 'Package: product-build' },
)
const cConstructProcess = el(
  'container',
  COLUMN,
  cProductPage.y + CARD_H + 150,
  'Construct process',
  '[Container: Node.js]',
  'Runs the product and its scripts, serves page and bytes.',
  { pkg: 'Package: product-build' },
)
const cReaperRun = el(
  'container',
  COLUMN,
  cConstructProcess.y + CARD_H + 110,
  'Reaper of a build',
  '[Container: Node.js]',
  'Kills the construct process when run.mjs ends.',
  { pkg: 'Package: construct-manager' },
)
const cProductProcess = el(
  'container',
  COLUMN,
  cReaperRun.y + CARD_H + 110,
  'Product process',
  '[Container: Node.js]',
  'Starts the construct process and Godot.',
  { pkg: 'Package: product-build' },
)
const cBuildGodot = el(
  'container',
  COLUMN,
  cProductProcess.y + CARD_H + 150,
  'Godot app of a build',
  '[Container: GDScript, Godot]',
  'Draws the product in a Godot window.',
  { pkg: 'Package: renderer-godot' },
)
const cTaskBuild = el(
  'container',
  COLUMN,
  cBuildGodot.y + CARD_H + UNIT_GAP,
  'Task process of a build',
  '[Container: Node.js]',
  'Runs the tasks of a build, with the network.',
  { pkg: 'Package: product-build' },
)
const cGameWindow = el(
  'container',
  COLUMN,
  cTaskBuild.y + CARD_H + UNIT_GAP,
  'Game window process',
  '[Container: Electron]',
  'Shows the game of a Windows export in one window.',
  { pkg: 'Package: windows-export' },
)
const cWriter = el(
  'container',
  COLUMN,
  cGameWindow.y + CARD_H + UNIT_GAP,
  'Archive writer',
  '[Container: Node.js]',
  'Writes the workbench archive.',
  { pkg: 'Package: workbench-archive' },
)
const cArchive = el(
  'store',
  COLUMN,
  cWriter.y + CARD_H + 110,
  'Workbench archive',
  '[Container: files]',
  'Holds the Wishem packages and the guide.',
  { h: STORE_H, pkg: 'Package: workbench-archive' },
)
const cPnpm = el(
  'container',
  COLUMN,
  cArchive.y + STORE_H + 110,
  'pnpm process',
  '[Container: Node.js]',
  'Installs the packages of a project.',
  { pkg: 'Package: pnpm' },
)
const cPkgs = el(
  'store',
  COLUMN,
  cPnpm.y + CARD_H + 110,
  'Project packages',
  '[Container: files]',
  'Holds node_modules of the two sides.',
  { h: STORE_H, pkg: 'Package: pnpm' },
)
// The free area below the project packages holds the lanes of the arrows that enter the bottom of the store.
const PKGS_BELOW = 90
// The project files stand in the column, below the lanes that enter the project packages.
const cProjectFiles = el(
  'store',
  COLUMN,
  cPkgs.y + STORE_H + 50 + PKGS_BELOW,
  'Project files',
  '[Container: text files]',
  'The files of the project folder outside the model, for example asset-slots.json.',
  { h: STORE_H },
)
// The agent reaper stands in the free area below the project packages, right of the column.
const AGENT_X = 626
const cAgentReaper = el(
  'container',
  AGENT_X,
  cPkgs.y + STORE_H + 50 + PKGS_BELOW,
  'Agent reaper',
  '[Container: Node.js]',
  'Kills the agent process when its parent ends.',
  { pkg: 'Package: agent' },
)
const GROUP_BOTTOM = cProjectFiles.y + STORE_H + 30
// The npm registry stands outside the boundary, right of the end user.
const REGISTRY_X = 760
const cRegistry = el(
  'external',
  REGISTRY_X,
  GROUP_BOTTOM + 24,
  'npm registry',
  '[External system]',
  'Holds the packages of a project.',
  { h: 124 },
)
const cEndUser = el(
  'person',
  COLUMN,
  GROUP_BOTTOM + 24,
  'End user',
  '[Person]',
  'Runs a product build or the game .exe.',
  {
    h: 124,
  },
)
// The network service stands outside the boundary, right of the task process, at the height of its arrow.
const cNet = el(
  'external',
  SECRETS_X,
  cTask.y + 28,
  'Network service',
  '[External system]',
  'Answers the calls of a task.',
  { w: SECRETS_W },
)
// The agent process (the Claude command) stands outside the boundary, below the agent reaper and the end user.
const cAgent = el(
  'external',
  AGENT_X,
  cEndUser.y + cEndUser.h + 70,
  'Agent process',
  '[Container: Claude command]',
  'Works on one wish with the tools.',
  { h: 150 },
)

// The designer driver and its browser stand in a column right of the session log, outside the group. The driver
// starts the workbench process, and the browser loads its page: the two arrows run along lanes to the top edge of the
// workbench process.
const DRIVER_X = 2000
const DRIVER_LANE_X = 1960
const BROWSER_LANE_X = 1985
const DRIVER_FILES_LANE_X = DRIVER_X + CARD_W + 40
// The heights of the two lanes above the session log, and the x of their steps down right of the byte stores.
const DRIVER_START_Y = 440
const DRIVER_LOAD_Y = 482
const DRIVER_START_STEP_X = 602
const DRIVER_LOAD_STEP_X = 630
const cDriverAgent = el(
  'external',
  DRIVER_X,
  24,
  'Designer agent',
  '[External system]',
  'Plays the designer in a trial.',
  { h: 124 },
)
const cDriver = el(
  'container',
  DRIVER_X,
  cDriverAgent.y + cDriverAgent.h + 180,
  'Designer driver',
  '[Container: Node.js]',
  'Opens the workbench and runs the commands.',
  { pkg: 'Package: designer-driver' },
)
const cDriverBrowser = el(
  'container',
  DRIVER_X,
  cDriver.y + CARD_H + 130,
  'Driver browser',
  '[Container: Chromium, Docker]',
  'Holds the page of the workbench.',
  { pkg: 'Package: browser-server' },
)
const cDriverFiles = el(
  'store',
  DRIVER_X,
  cDriverBrowser.y + CARD_H + 110,
  'Driver session files',
  '[Container: JSON, JSONL files]',
  'Hold the session, the wishes, and the commands of a project.',
  { h: STORE_H, pkg: 'Package: designer-driver' },
)

// The Electron release cache and the Electron releases stand right of the group, below the lanes of the secret store.
// The arrows of the workbench process enter from above, and the arrows of the Wishem command process from below.
// The arrow to the releases runs above the arrow to the cache, so that the two do not cross.
const ELECTRON_CACHE_X = 1500
const ELECTRON_RELEASES_X = 1850
const cElectronCache = el(
  'store',
  ELECTRON_CACHE_X,
  1500,
  'Electron release cache',
  '[Container: files]',
  'Keeps the pinned Electron release for the next export.',
  { h: STORE_H, w: SECRETS_W, pkg: 'Package: windows-export' },
)
const cElectronReleases = el(
  'external',
  ELECTRON_RELEASES_X,
  1200,
  'Electron releases',
  '[External system]',
  'Holds the releases of Electron.',
  { w: SECRETS_W },
)
const ELECTRON_READS = 'Reads and writes\nthe Electron release\n[file system]'
const ELECTRON_DOWNLOADS = 'Downloads the\nElectron release\n[HTTPS]'

// The image trial harness stands in a column right of the Electron stores, below the Electron lanes. The column is a
// chain: the image trial command, the model command, the run folder, the gateway, and the image service. The Claude
// command stands right of the model command.
const TRIAL_AGENT_LANE_X = 2540
const TRIAL_BASELINE_LANE_X = 2375
const TRIAL_DRIVER_LANE_X = 2400
const TRIAL_RUN_LANE_X = 2450
const TRIAL_DRIVER_FILES_LANE_X = 2620
const TRIAL_DRIVER_WORK_LANE_X = 2995
const TRIAL_AGENT_WORK_LANE_X = 3020
const TRIAL_COPY_BLOBS_LANE_X = 1200
const TRIAL_MODEL_LANE_X = 1805
const TRIAL_RUN_READ_LANE_X = 1785
const TRIAL_KEY_LANE_X = 1830
const TRIAL_PRODUCT_LANE_X = 1700
const TRIAL_COPY_SESSION_LANE_X = 2090
const TRIAL_COPY_SESSION_TURN_Y = 1100
const TRIAL_COPY_SESSION_UP_X = 1905
const TRIAL_COPY_MODEL_LANE_X = 2040
const TRIAL_COPY_PRODUCT_LANE_X = 2020
const TRIAL_COPY_SCRIPTS_LANE_X = 1980
const TRIAL_COPY_WORKBENCH_LANE_X = 2056
const TRIAL_DESIGNER_LANE_X = 2825
const TRIAL_X = 2100
const TRIAL_ROW = 274
const TRIAL_Y = cTask.y - 952
const cTrialCommand = el(
  'container',
  TRIAL_X,
  TRIAL_Y,
  'Image trial command',
  '[Container: Node.js]',
  'Makes and starts a run, and gives its status.',
  { pkg: 'Package: image-trial' },
)
const cTrialModel = el(
  'container',
  TRIAL_X,
  TRIAL_Y + TRIAL_ROW,
  'Image trial model command',
  '[Container: Node.js]',
  'Runs the model calls of a run, within its limits.',
  { pkg: 'Package: image-trial' },
)
const cTrialRun = el(
  'store',
  TRIAL_X,
  TRIAL_Y + 2 * TRIAL_ROW,
  'Image trial run folder',
  '[Container: JSON files]',
  'Holds the state, the limits, and the records of a run.',
  { h: STORE_H, pkg: 'Package: image-trial' },
)
// The task arrow leaves the top of the task process and runs above the network service, so the gateway sits at its height.
const TRIAL_TASK_Y = cTask.y - 40
const cTrialGateway = el(
  'container',
  TRIAL_X,
  TRIAL_TASK_Y - 66,
  'Image trial gateway',
  '[Container: Node.js]',
  'Forwards the image requests of a run with the real key.',
  { pkg: 'Package: image-trial' },
)
const cImageService = el(
  'external',
  TRIAL_X,
  cTrialGateway.y + CARD_H + TRIAL_ROW - CARD_H,
  'Image service',
  '[External system]',
  'Makes the images of a run.',
)
const cClaudeCommand = el(
  'external',
  TRIAL_X + 600,
  cTrialModel.y,
  'Claude command',
  '[External system]',
  'Answers a model call with the login of the owner.',
)

// The arrow k of the end user: the mirror of the arrows of the designer. It leaves the right edge of the end user,
// runs up a lane to the right, and enters the right edge of `target`. A higher target gets a lane farther to the right.
const endUserArrow = (k, tone, target, at, line) => {
  const x = 560 + 28 * k
  const y = cEndUser.y + 30 + 14 * k
  return rel(tone, [right(cEndUser, y), [x, y], [x, at], right(target, at)], line, [(x + CARD_W + COLUMN) / 2, at])
}

// The arrow k of the designer: it leaves the right edge of the designer at a height that depends on k, runs to a
// position that depends on k, and enters the right edge of `target` at `at`. The label sits in the middle of the last
// line, or at `labelX` when a lane is too near to the middle.
const designerArrow = (k, tone, target, at, line, labelX = (560 + 28 * k + CARD_W + COLUMN) / 2) => {
  const x = 560 + 28 * k
  const y = 176 - 10 * k
  return rel(tone, [right(cDesigner, y), [x, y], [x, at], right(target, at)], line, [labelX, at])
}

// A vertical arrow between two stacked units, at the horizontal position `x`.
const stacked = (tone, from, to, x, line) => {
  const [upper, lower] = from.y < to.y ? [from, to] : [to, from]
  const y = (upper.y + upper.h + lower.y) / 2
  return rel(tone, from === upper ? [bottom(from, x), top(to, x)] : [top(from, x), bottom(to, x)], line, [x, y])
}

const MODEL_X = 304
// Lane positions (x) and heights from the top of a card where a lane leaves (ex) or enters (en); placeLabels needs a clear stretch for each chip.
const LY = {
  pr: { x: 580, ex: 90, en: 90 },
  pc: { x: 355, ex: 18, en: 70 },
  mr: { x: 442, ex: 14, en: 51 },
  mp: { x: 620, ex: 14, en: 21 },
  ps: { x: 558, ex: 78, en: 90 },
  cs: { x: 542, ex: 81, en: 70 },
  ms: { x: 520, ex: 38, en: 14 },
  pt: { x: 692, ex: 29, en: 100 },
  pq: { x: 700, ex: 180, en: 40 },
  mt: { x: 530, ex: 56, en: 100 },
  mq: { x: 580, ex: 28, en: 98 },
  mb: { ex: 98 },
  me: { ex: 55 },
  dk1: 8,
  dk4: 76,
  gl: { x: 575 },
  ws: { x: 714, bx: 190, ex: 24, en: 40 },
  cc: { x: 930, bx: 170, ex: 44, en: 52 },
  wr: { x: 910, bx: 140, ex: 62, en: 90 },
  wk: { x: 742, ex: 20, en: 70 },
  eg: 81,
  mk: { ex: 46 },
  dv: { x: 1024, y: 46, tx: 265, en: 26 },
  wv: { x: 1046, bx: 215, ex: 80, en: 66 },
  mv: { x: 1068, bx: 230, ex: 18, en: 106 },
}
const LANE_PROCESS_REAPER_X = LY.pr.x
const LANE_PROCESS_CHECK_X = LY.pc.x
const LANE_COMMAND_REAPER_X = LY.mr.x
const LANE_COMMAND_PCP_X = LY.mp.x
const LANE_COMMAND_SCRIPTS_X = LY.ms.x
const LANE_PROCESS_SCRIPTS_X = LY.pt.x
const LANE_PROCESS_TESTS_X = LY.pq.x
const LANE_COMMAND_TESTS_X = LY.mt.x
const LANE_CHECK_SCRIPTS_X = LY.cs.x
const LANE_PCP_SCRIPTS_X = LY.ps.x
const LANE_WORKBENCH_SCRIPT_PROCESS_X = LY.ws.x
const LANE_REAPER_SCRIPT_PROCESS_X = LY.wk.x
const LANE_PRODUCT_CONSTRUCT_X = 470
const GAME_PRODUCT_LANE_X = 340
const GAME_CONSTRUCT_LANE_X = 394
const SKIP_X = 376
const COMMAND_X = LY.mq.x
const LANE_SAMPLE_X = 330
const LANE_TCP_X = 370
const BUILD_LANE_X = 345
const GODOT_LINK_LANE_X = LY.gl.x
const COMMAND_BUILD_X = 770
const COMMAND_EXPORT_X = 714
const ARCHIVE_LANE_X = 830
const PNPM_LANE_X = 985
// The lane of the metadata view of a package runs right of the lane of the install.
const VIEW_LANE_X = 1090
const WRITER_LANE_X = 798
const LEGEND_Y = cAgent.y + cAgent.h + 62

// The arrows to the project packages: each runs down its own lane and enters the right edge of the store. A lane
// farther right enters lower, so that no two of these arrows cross.
const IMPORTS = 'Imports\nthe\npackages\nof its\nside\n[Node.js\nimport]'
const PACKAGE_LANES = [
  { from: cScriptProcess, ex: 80, x: 658, en: 24, label: IMPORTS },
  { from: cCheck, ex: 60, x: 854, en: 48, label: IMPORTS },
  { from: cPcp, ex: 80, x: 996, en: 72, label: IMPORTS },
  { from: cCcp, ex: 80, x: 1044, en: 96, label: 'Reads\nthe\ntypes\n[file\nsystem]' },
]

// The lanes of the package files: the process leaves below its bottom edge, the designer leaves above its top edge.
const PKG_FILES = { bx: 275, ex: 40, x: 1180, en: 210 }
const PKG_EDIT = { tx: 252, y: 36, x: 1204, en: 130 }

// Between the lanes of the script process and of the check process, so that it enters the store between theirs.
const COMMAND_PACKAGES_LANE_X = 756

// The lanes of the task processes: each one runs right of the lanes of the arrows that it avoids.
const TASK_LANE_X = 1300
const TASK_COMMAND_LANE_X = 1260
const TASK_READ_LANE_X = 880
const TASK_ASK_LANE_X = 1760
const ASK_TOP = 170
const ASK_DY = 130
const MODEL_ASK_LANE_X = 1860
const TASK_BUILD_LANE_X = 707
const TASK_BUILD_READ_LANE_X = 900

// Right of the lanes of the packages and of the build, left of the lane of the byte stores.
const COMMAND_LOAD_CHECK_LANE_X = 914

// The lanes of the start of the build child process and of its load check, right of the lanes of the Wishem command process.
const WORKBENCH_BUILD_LANE_X = 1162
const WORKBENCH_LOAD_CHECK_LANE_X = 1246

const CHIP_CLEAR = 0
const NEW_CLEAR = 4
const NEW_GAP = 14
const CONTAINERS_WIDTH = 1244
const AGENT_REAPER_LANE_X = 1100
const PROJECT_FILES_LANE_X = 1162
const AGENT_START_LANE_X = 1124
const AGENT_TOOLS_LANE_X = 1148
const BLOBS_PROCESS_Y = 432
const BLOBS_LANE_X = 965

/** True when the segment from `a` to `b` runs through the box `r`, or comes within `clear` of it. */
const segmentInBox = (a, b, r, clear = CHIP_CLEAR) =>
  Math.max(a[0], b[0]) > r.x - clear &&
  Math.min(a[0], b[0]) < r.x + r.w + clear &&
  Math.max(a[1], b[1]) > r.y - clear &&
  Math.min(a[1], b[1]) < r.y + r.h + clear

/**
 * Moves the chip of each labeled arrow along its own line to the nearest place where no line of another arrow, no
 * element, and no other chip touches it. A chip that already has a clear place stays where it is.
 */
const placeLabels = (items) => {
  const arrows = items.filter((item) => item.kind === 'arrow')
  const elements = items.filter((item) => item.kind === 'element')
  const groups = items.filter((item) => item.kind === 'group')
  const boxes = new Map()
  const box = (item, at) => {
    const chip = chipSize(item.label.line)
    return { x: at[0] - chip.w / 2, y: at[1] - chip.h / 2, w: chip.w, h: chip.h }
  }
  const clear = (item, at) => {
    const r = box(item, at)
    const own = item.label.clear ?? item.label.own ?? CHIP_CLEAR
    for (const other of arrows) {
      if (other === item) continue
      const near = Math.max(own, other.label.clear ?? CHIP_CLEAR)
      const gap = Math.max(item.label.gap ?? item.label.ownGap ?? 0, other.label.gap ?? 0)
      for (let i = 1; i < other.points.length; i++) {
        if (segmentInBox(other.points[i - 1], other.points[i], r, near)) return false
      }
      const o = boxes.get(other)
      if (
        o !== undefined &&
        r.x < o.x + o.w + gap &&
        r.x + r.w > o.x - gap &&
        r.y < o.y + o.h + gap &&
        r.y + r.h > o.y - gap
      ) {
        return false
      }
    }
    for (const g of own > 0 ? groups : []) {
      const edges = [
        [
          [g.x, g.y],
          [g.x + g.w, g.y],
        ],
        [
          [g.x + g.w, g.y],
          [g.x + g.w, g.y + g.h],
        ],
        [
          [g.x, g.y + g.h],
          [g.x + g.w, g.y + g.h],
        ],
        [
          [g.x, g.y],
          [g.x, g.y + g.h],
        ],
      ]
      if (edges.some(([a, b]) => segmentInBox(a, b, r, own))) return false
    }
    return !elements.some((e) => r.x < e.x + e.w && r.x + r.w > e.x && r.y < e.y + e.h && r.y + r.h > e.y)
  }
  for (const item of [...arrows].sort((x, y) => (y.label.clear ?? 0) - (x.label.clear ?? 0))) {
    const preferred = item.label.at
    const candidates = []
    for (let i = 1; i < item.points.length; i++) {
      const [ax, ay] = item.points[i - 1]
      const [bx, by] = item.points[i]
      const chip = chipSize(item.label.line)
      const horizontal = ay === by
      const half = (horizontal ? chip.w : chip.h) / 2
      const start = i === 1 ? MIN_SIDE : ARROW_RADIUS + 2
      const end = i === item.points.length - 1 ? MIN_SIDE : ARROW_RADIUS + 2
      const from = horizontal ? ax : ay
      const to = horizontal ? bx : by
      const lo = Math.min(from, to) + half + (from < to ? start : end)
      const hi = Math.max(from, to) - half - (from < to ? end : start)
      for (let t = Math.ceil(lo); t <= hi; t += 2) {
        const at = horizontal ? [t, ay] : [ax, t]
        candidates.push({ at, d: Math.hypot(at[0] - preferred[0], at[1] - preferred[1]) })
      }
    }
    candidates.sort((x, y) => x.d - y.d)
    const found = candidates.find((candidate) => clear(item, candidate.at))
    if (found === undefined) {
      throw new Error(`The label has no clear place on its arrow: ${item.label.line} ${JSON.stringify(item.points)}`)
    }
    item.label.at = found.at
    boxes.set(item, box(item, found.at))
  }
}

/**
 * Gives the chip of an arrow a clear margin to each line, box, and other chip. A shared margin also binds the chips and
 * the group of other arrows. An own margin binds only the chip of this arrow.
 */
const clearChip = (arrow, shared = true) => {
  if (shared) {
    arrow.label.clear = NEW_CLEAR
    arrow.label.gap = NEW_GAP
  } else {
    arrow.label.own = NEW_CLEAR
    arrow.label.ownGap = NEW_GAP
  }
  return arrow
}

/** The arrow from the workbench process to the hidden byte stores: up from its top edge, then right. */
const blobsFromProcess = () =>
  clearChip(
    rel(
      'quiet',
      [top(cProcess, 171), [171, BLOBS_PROCESS_Y], left(cBlobs, BLOBS_PROCESS_Y)],
      'Reads and\nwrites\n[file\nsystem]',
      [(171 + BLOBS_X) / 2, BLOBS_PROCESS_Y],
    ),
  )

/** The arrow from the Wishem command process to the hidden byte stores: along a lane right of the lanes of the other arrows. */
const blobsFromCommand = () =>
  clearChip(
    rel(
      'quiet',
      [
        right(cCommand, cCommand.y + LY.mk.ex),
        [BLOBS_LANE_X, cCommand.y + LY.mk.ex],
        [BLOBS_LANE_X, cBlobs.y + 90],
        right(cBlobs, cBlobs.y + 90),
      ],
      'Reads and\nwrites\n[file\nsystem]',
      [BLOBS_LANE_X, (cCommand.y + cBlobs.y) / 2],
    ),
  )

const containers = {
  name: 'containers',
  title: 'Container diagram: Wishem',
  description:
    'Wishem has forty-nine containers. The designer starts the five processes and the Godot runner, edits the model folder and the product model folder with a text editor and an image editor, edits the product scripts folder, the workbench scripts folder, and the views folders, and looks at the three pages, and imports files on the page of the workbench. The page gets page code and bytes, and sends imported files, and posts the code of a save, over HTTP, and connects to the hub and to each product construct over a WebSocket link through the workbench process. The workbench process and the Wishem command process each read, watch, and write the two folders, and read and write the hidden byte stores, which hold the bytes of each hash as files in a local cache. The workbench process starts a product construct process for each product construct, reaches its hub over a child process link, gives it the bytes of a hash over the same channel, relays the tasks of the product construct to it, and passes the WebSocket link of the product construct to it. The Wishem command process starts and reaches the product construct processes, and gives them bytes, in the same way, and passes no link. Each of the two processes starts a reaper for each product construct process and for each check process, and the reaper kills its child process when its parent ends. Each of the two processes starts a check process that loads the product scripts. The workbench process starts the workbench script process, and starts, stops, and calls its handlers over IPC. The workbench process never loads a workbench script. The workbench script process serves no link, runs with the permission model of Node.js, has no network, reads and watches the workbench scripts folder, and reads the stages folder of the installed package image-pipeline. The workbench process starts the task process, and starts, stops, and sends the tasks and bytes to it over IPC, also for the tasks of the product constructs. The Wishem command process starts a task process, and starts, stops, and sends the tasks and bytes to it over IPC, for the tasks of its product constructs. The task process runs the tasks with the permission model of Node.js and --allow-net, serves no link, has no connection to the hub, reads the workbench scripts folder, the product scripts folder, and the stages folder of the installed package image-pipeline, and calls a network service over HTTP or HTTPS. The reaper kills the workbench script process when the workbench process ends. The workbench process reads and writes the secret store, one file of the user outside each project, and the designer edits it with a text editor. For a Windows export, the workbench process and the Wishem command process each read and write the pinned Electron release in the Electron release cache, a folder of the user, and download the release from Electron releases over HTTPS. For wishem export, the Wishem command process reads a product build and writes its Windows export, a zip. The Wishem command process reads the secrets of a task from the secret store. The product process reads the secrets of a task from the secret store. Only the parent of a task process reads the store, and the task process gets only the declared values over IPC. The workbench process serves the tool server of the agent on 127.0.0.1, and it reads, watches, and writes the product scripts folder, the product tests folder, the workbench scripts folder, and the views folders. The tool server reads the stages folder of the installed package image-pipeline for readScript, readView, and deriveStageType. The workbench process reads the text files of the project folder outside the model, read-only, for the tools listProjectFiles and readProjectFile of the tool server. The workbench process starts the code check process at the first check of code, also for the code check of the product files, and sends the code to it over IPC. The code check process checks the code in a worker thread, runs no code of the designer, writes no file, and has no network. The product construct process reads and watches the product scripts folder, and loads the scripts again when a file changes. The check process and the Wishem command process also read the product scripts folder. The Wishem command process also reads the views folders and the product tests folder. The React page and the PixiJS page connect the same way to their page servers, and get page code and bytes over HTTP. The React page server and the PixiJS process pass the link over a WebSocket, and the bytes over HTTP, to the sample construct process, which reads the product model folder and serves the bytes of its model. The Godot runner starts the Godot application in Docker and carries the link of the application over TCP to the sample construct process. The Wishem command process writes the product build, and exports the Godot pack in the Godot export container over Docker. With --project, the workbench process starts the build child process for one build from the page or for the build of one Windows export. For a build, the build child process writes the product build of the project. For an export, it writes a product build into a temporary folder, and the workbench process writes the Windows export of that build in the build folder of the project. The end user runs the product process, which starts the construct process and relays its tasks, a reaper of a build that kills the construct process when run.mjs ends, the task process of a build, and the Godot app of a build. The task process of a build runs the tasks of the construct process with --allow-net, serves no link, has no connection to the hub, reads the product build, and calls the network service over HTTP or HTTPS. The construct process reads the product build and serves the product page, the bytes of the build, and the link. The product page and the Godot app of a build connect to the hub in the construct process over a WebSocket link. The end user looks at the product page and the Godot app of a build. In a Windows export, the end user starts the game window process, the .exe of the game. The game window process starts and stops the product process as a child process with an IPC channel, and shows the product page of the construct process over HTTP and a WebSocket. The archive writer writes the workbench archive in the file system, starts the Wishem command process as a child process, and the designer installs the workbench archive with npm. At the start and after a change of the packages, the workbench process starts the pnpm process, which installs the packages of the project in the project packages in the file system and gets them from the npm registry over HTTPS. The workbench process also starts the pnpm process to read the metadata of a package with pnpm view. The workbench process reads, watches, and writes the package files of the project packages, and the designer edits package.json. The workbench script process, the product construct process, and the check process import the packages of their own side from the project packages. The code check process reads the types of these packages. The Wishem command process reads the product packages to bundle them. The Wishem command process and the build child process start the construct process of a build for the load check, over a child process with an IPC channel. The workbench process starts the agent reaper and the agent process, which is the Claude command, outside Wishem. It sends the wish to the agent process over its standard input, and the agent process calls the tools of the tool server over MCP with a bearer token. The agent reaper kills the agent process when the workbench process ends. The workbench process writes the session log, one JSONL file for each run in the folder .wishem/sessions of the project, and the Wishem command process reads a session of it for wishem actions. The designer agent runs the commands of the designer driver over HTTP on 127.0.0.1 with a bearer token. The designer driver starts the workbench process with wishem workbench as a child process group, drives the page in the driver browser, a Chromium browser in Docker, over a Playwright WebSocket, and writes the driver session files, with the command log, in the folder .wishem/driver of the project, and writes a screenshot to the work folder of the image trial run folder. The page in the driver browser loads the page and the link of the workbench process over HTTP and a WebSocket. The image trial harness has the image trial gateway, the image trial model command, the image trial command, and the image trial run folder. The task process calls the image trial gateway over HTTP. The gateway forwards the request with the real key to the image service over HTTPS, appends the record of the image calls to the run folder, reads the real image key from the secret store, and reads the product model folder of the copy. For baseline, the image trial command calls the image service over HTTPS with the real key: create-image-pixen, animate-with-text-v3, create-tileset, and the reads of a background job and of a tileset. The workbench process runs the model command as a child process, and reads the secrets and the criteria of the run in the run folder. The model command runs the Claude command with the login of the owner, reads the limits from the run folder, and appends the record of the model calls to it. The designer agent runs submit, status, and pictures of the image trial command, and reads the screenshots and the picture copies in the work folder of the run folder with its Read tool. The image trial command runs the model command, runs the Claude command for the designer agent and for the preflight call, reads the state of the designer driver and takes the screenshot of the preflight with it, and reads and writes the run folder. It reads the command log and the wish log of the copy in the driver session files. The image trial command reads the product model folder, the model folder, the product scripts folder, the workbench scripts folder, and the session log of the copy of a run. For pictures, it reads the output pictures of the pipelines in the hidden byte stores and writes the picture copies in the work folder.',
  width: TRIAL_X + 940,
  height: LEGEND_Y + LEGEND_H + 24,
  items: [
    { kind: 'group', x: 24, y: 212, w: CONTAINERS_WIDTH - 48, h: GROUP_BOTTOM - 212, label: SYSTEM },
    cDesigner,
    cPage,
    cProcess,
    cPcp,
    cReaper,
    cCheck,
    cModel,
    cProduct,
    cBlobs,
    cSecrets,
    cSession,
    cScripts,
    cTests,
    cScriptProcess,
    cWorkbenchScripts,
    cTask,
    cViews,
    cCcp,
    cCommand,
    cReactPage,
    cReactServer,
    cSample,
    cPixiProcess,
    cPixiPage,
    cGodotApp,
    cGodotRunner,
    cGodotExport,
    cBuildChild,
    cBuild,
    cProductPage,
    cConstructProcess,
    cReaperRun,
    cProductProcess,
    cBuildGodot,
    cTaskBuild,
    cGameWindow,
    cWriter,
    cArchive,
    cPnpm,
    cPkgs,
    cProjectFiles,
    cAgentReaper,
    cAgent,
    cEndUser,
    cRegistry,
    cNet,
    cDriverAgent,
    cDriver,
    cDriverBrowser,
    cDriverFiles,
    cElectronCache,
    cElectronReleases,
    {
      kind: 'group',
      x: TRIAL_X - 30,
      y: TRIAL_Y - 56,
      w: 400,
      h: cTrialGateway.y + CARD_H + 30 - (TRIAL_Y - 56),
      label: TRIAL,
    },
    cTrialCommand,
    cTrialModel,
    cTrialRun,
    cTrialGateway,
    cImageService,
    cClaudeCommand,

    // The Windows export
    clearChip(
      rel(
        'quiet',
        [right(cProcess, 862), [ELECTRON_CACHE_X + 115, 862], top(cElectronCache)],
        ELECTRON_READS,
        [900, 862],
      ),
      false,
    ),
    clearChip(
      rel(
        'quiet',
        [right(cProcess, 834), [ELECTRON_RELEASES_X + 115, 834], top(cElectronReleases)],
        ELECTRON_DOWNLOADS,
        [ELECTRON_RELEASES_X + 115, 1020],
      ),
      false,
    ),
    clearChip(
      rel(
        'quiet',
        [bottom(cCommand, 282), [282, 1970], [ELECTRON_CACHE_X + 115, 1970], bottom(cElectronCache)],
        ELECTRON_READS,
        [900, 1970],
      ),
      false,
    ),
    clearChip(
      rel(
        'quiet',
        [bottom(cCommand, 262), [262, 2016], [ELECTRON_RELEASES_X + 115, 2016], bottom(cElectronReleases)],
        ELECTRON_DOWNLOADS,
        [1150, 2016],
      ),
      false,
    ),

    // The designer driver
    stacked(
      'quiet',
      cDriverAgent,
      cDriver,
      DRIVER_X + 125,
      'Runs wishem-driver\ncommands [CLI,\nHTTP on 127.0.0.1,\nbearer token]',
    ),
    stacked('quiet', cDriver, cDriverBrowser, DRIVER_X + 125, 'Drives the page\n[Playwright\nWebSocket]'),
    rel(
      'quiet',
      [
        left(cDriver, cDriver.y + 30),
        [DRIVER_LANE_X, cDriver.y + 30],
        [DRIVER_LANE_X, DRIVER_START_Y],
        [DRIVER_START_STEP_X, DRIVER_START_Y],
        [DRIVER_START_STEP_X, 548],
        [300, 548],
        top(cProcess, 300),
      ],
      'Starts with\nwishem workbench\n[child process\ngroup]',
      [1780, DRIVER_START_Y],
    ),
    rel(
      'quiet',
      [
        left(cDriverBrowser, cDriverBrowser.y + 38),
        [BROWSER_LANE_X, cDriverBrowser.y + 38],
        [BROWSER_LANE_X, DRIVER_LOAD_Y],
        [DRIVER_LOAD_STEP_X, DRIVER_LOAD_Y],
        [DRIVER_LOAD_STEP_X, 574],
        [330, 574],
        top(cProcess, 330),
      ],
      'Loads the page\nand the link\n[HTTP, WebSocket,\nexposeNetwork]',
      [1780, DRIVER_LOAD_Y],
    ),
    rel(
      'quiet',
      [
        right(cDriver, cDriver.y + 52),
        [DRIVER_FILES_LANE_X, cDriver.y + 52],
        [DRIVER_FILES_LANE_X, cDriverFiles.y + 64],
        right(cDriverFiles, cDriverFiles.y + 64),
      ],
      'Writes\n[file system]',
      [DRIVER_FILES_LANE_X, cDriverBrowser.y + 60],
    ),

    // The image trial harness
    rel(
      'quiet',
      [
        right(cDriverAgent, cDriverAgent.y + 36),
        [TRIAL_AGENT_LANE_X, cDriverAgent.y + 36],
        [TRIAL_AGENT_LANE_X, cTrialCommand.y + 70],
        right(cTrialCommand, cTrialCommand.y + 70),
      ],
      'Runs submit,\nstatus, and\npictures',
      [TRIAL_AGENT_LANE_X, 1800],
    ),
    rel(
      'quiet',
      [
        right(cDriver, cDriver.y + 24),
        [TRIAL_DRIVER_LANE_X, cDriver.y + 24],
        [TRIAL_DRIVER_LANE_X, cTrialCommand.y + 30],
        right(cTrialCommand, cTrialCommand.y + 30),
      ],
      'Reads the state of the\ndriver and takes the\nscreenshot of the\npreflight (wishem-driver)',
      [TRIAL_DRIVER_LANE_X, 1500],
    ),
    rel(
      'quiet',
      [
        right(cTrialCommand, cTrialCommand.y + 100),
        [TRIAL_DRIVER_FILES_LANE_X, cTrialCommand.y + 100],
        [TRIAL_DRIVER_FILES_LANE_X, cDriverFiles.y + 100],
        right(cDriverFiles, cDriverFiles.y + 100),
      ],
      'Reads the\ncommand log\nand wish log\nof the copy\n[file system]',
      [TRIAL_DRIVER_FILES_LANE_X, cDriverFiles.y + 40],
    ),
    rel(
      'quiet',
      [
        right(cDriver, cDriver.y + 80),
        [TRIAL_DRIVER_WORK_LANE_X, cDriver.y + 80],
        [TRIAL_DRIVER_WORK_LANE_X, cTrialRun.y + 20],
        right(cTrialRun, cTrialRun.y + 20),
      ],
      'Writes a screenshot to\nthe work folder\n[file system]',
      [2780, cDriver.y + 80],
    ),
    rel(
      'quiet',
      [
        right(cDriverAgent, cDriverAgent.y + 20),
        [TRIAL_AGENT_WORK_LANE_X, cDriverAgent.y + 20],
        [TRIAL_AGENT_WORK_LANE_X, cTrialRun.y + 100],
        right(cTrialRun, cTrialRun.y + 100),
      ],
      'Reads the screenshots and\nthe picture copies of the\nwork folder [Read tool]',
      [2780, cDriverAgent.y + 20],
    ),
    rel(
      'quiet',
      [
        left(cTrialCommand, cTrialCommand.y + 60),
        [TRIAL_COPY_BLOBS_LANE_X, cTrialCommand.y + 60],
        [TRIAL_COPY_BLOBS_LANE_X, cBlobs.y + 110],
        right(cBlobs, cBlobs.y + 110),
      ],
      'Reads the output pictures\nof the pipelines\n[file system]',
      [1500, cBlobs.y + 110],
    ),
    stacked('quiet', cTrialCommand, cTrialModel, TRIAL_X + 125, 'Runs a model call\nof the run\n[child process]'),
    rel(
      'quiet',
      [
        right(cTrialCommand, cTrialCommand.y + 50),
        [TRIAL_DESIGNER_LANE_X, cTrialCommand.y + 50],
        top(cClaudeCommand, TRIAL_DESIGNER_LANE_X),
      ],
      'Runs the designer agent\nand the preflight call\n[claude -p, child process]',
      [TRIAL_DESIGNER_LANE_X, cTrialCommand.y + 170],
    ),
    rel(
      'quiet',
      [
        right(cTrialCommand, cTrialCommand.y + 90),
        [TRIAL_RUN_LANE_X, cTrialCommand.y + 90],
        [TRIAL_RUN_LANE_X, cTrialRun.y + 64],
        right(cTrialRun, cTrialRun.y + 64),
      ],
      'Reads and writes\nthe run folder\n[file system]',
      [TRIAL_RUN_LANE_X, cTrialRun.y - 80],
    ),
    rel(
      'quiet',
      [
        left(cTrialCommand, cTrialCommand.y + 12),
        [TRIAL_COPY_SESSION_LANE_X, cTrialCommand.y + 12],
        [TRIAL_COPY_SESSION_LANE_X, TRIAL_COPY_SESSION_TURN_Y],
        [TRIAL_COPY_SESSION_UP_X, TRIAL_COPY_SESSION_TURN_Y],
        bottom(cSession, TRIAL_COPY_SESSION_UP_X),
      ],
      'Reads the session\nlog of the copy\n[file system]',
      [TRIAL_COPY_SESSION_UP_X, 880],
    ),
    rel(
      'quiet',
      [
        left(cTrialCommand, cTrialCommand.y + 28),
        [TRIAL_COPY_MODEL_LANE_X, cTrialCommand.y + 28],
        [TRIAL_COPY_MODEL_LANE_X, cModel.y + 100],
        right(cModel, cModel.y + 100),
      ],
      'Reads the model\nof the copy\n[file system]',
      [1500, cModel.y + 100],
    ),
    rel(
      'quiet',
      [
        left(cTrialCommand, cTrialCommand.y + 44),
        [TRIAL_COPY_PRODUCT_LANE_X, cTrialCommand.y + 44],
        [TRIAL_COPY_PRODUCT_LANE_X, cProduct.y - 40],
        [150, cProduct.y - 40],
        top(cProduct, 150),
      ],
      'Copies the slot\nfiles of the copy\n[file system]',
      [1500, cProduct.y - 40],
    ),
    rel(
      'quiet',
      [
        left(cTrialCommand, cTrialCommand.y + 60),
        [TRIAL_COPY_SCRIPTS_LANE_X, cTrialCommand.y + 60],
        [TRIAL_COPY_SCRIPTS_LANE_X, cScripts.y - 64],
        [150, cScripts.y - 64],
        top(cScripts, 150),
      ],
      'Scans the product\nscripts of the copy\n[file system]',
      [1500, cScripts.y - 64],
    ),
    rel(
      'quiet',
      [
        left(cTrialCommand, cTrialCommand.y + 84),
        [TRIAL_COPY_WORKBENCH_LANE_X, cTrialCommand.y + 84],
        [TRIAL_COPY_WORKBENCH_LANE_X, cWorkbenchScripts.y + 12],
        right(cWorkbenchScripts, cWorkbenchScripts.y + 12),
      ],
      'Reads the workbench\nscripts of the copy; also the\nstages of image-pipeline\n[file system]',
      [1500, cWorkbenchScripts.y + 12],
    ),
    stacked(
      'quiet',
      cTrialModel,
      cTrialRun,
      TRIAL_X + 125,
      'Reads the limits and\nappends the record\nof the model calls\n[file system]',
    ),
    stacked('quiet', cTrialGateway, cTrialRun, TRIAL_X + 125, 'Appends the record\nof the image calls\n[file system]'),
    stacked('quiet', cTrialGateway, cImageService, TRIAL_X + 125, 'Forwards a request\nwith the real key\n[HTTPS]'),
    rel(
      'quiet',
      [
        right(cTrialCommand, cTrialCommand.y + 12),
        [TRIAL_BASELINE_LANE_X, cTrialCommand.y + 12],
        [TRIAL_BASELINE_LANE_X, cImageService.y + 60],
        right(cImageService, cImageService.y + 60),
      ],
      'Requests the baseline\noptions with the real key\n[HTTPS]',
      [TRIAL_BASELINE_LANE_X, cImageService.y + 60],
    ),
    rel(
      'quiet',
      [right(cTrialModel, cTrialModel.y + 52), left(cClaudeCommand, cClaudeCommand.y + 52)],
      'Runs the call with\nthe login of the owner\n[claude -p,\nchild process]',
      [cTrialModel.x + CARD_W + 280, cTrialModel.y + 52],
    ),
    rel(
      'quiet',
      [
        right(cProcess, cProcess.y + 222),
        [TRIAL_MODEL_LANE_X, cProcess.y + 222],
        [TRIAL_MODEL_LANE_X, cTrialModel.y + 30],
        left(cTrialModel, cTrialModel.y + 30),
      ],
      'Runs a model call\nof the run\n[child process]',
      [(TRIAL_MODEL_LANE_X + TRIAL_X) / 2, cTrialModel.y + 30],
    ),
    rel(
      'quiet',
      [
        right(cProcess, cProcess.y + 280),
        [TRIAL_RUN_READ_LANE_X, cProcess.y + 280],
        [TRIAL_RUN_READ_LANE_X, cTrialRun.y + 40],
        left(cTrialRun, cTrialRun.y + 40),
      ],
      'Reads the secrets and\nthe criteria of the run\n[file system]',
      [(TRIAL_RUN_READ_LANE_X + TRIAL_X) / 2, cTrialRun.y + 40],
    ),
    rel(
      'quiet',
      [top(cTask, 230), [230, TRIAL_TASK_Y], left(cTrialGateway, TRIAL_TASK_Y)],
      'Calls the image\nservice [HTTP]',
      [1900, TRIAL_TASK_Y],
    ),
    rel(
      'quiet',
      [
        left(cTrialGateway, cTrialGateway.y + 18),
        [TRIAL_KEY_LANE_X, cTrialGateway.y + 18],
        [TRIAL_KEY_LANE_X, SECRETS_LINE_Y - 51],
        right(cSecrets, SECRETS_LINE_Y - 51),
      ],
      'Reads the real\nimage key\n[file system]',
      [(TRIAL_KEY_LANE_X + TRIAL_X) / 2, cTrialGateway.y + 18],
    ),
    rel(
      'quiet',
      [
        left(cTrialGateway, cTrialGateway.y + 42),
        [TRIAL_PRODUCT_LANE_X, cTrialGateway.y + 42],
        [TRIAL_PRODUCT_LANE_X, cProduct.y + cProduct.h + 35],
        [320, cProduct.y + cProduct.h + 35],
        [320, cProduct.y + 120],
        right(cProduct, cProduct.y + 120),
      ],
      'Reads the product model\nfolder of the copy\n[file system]',
      [(TRIAL_PRODUCT_LANE_X + TRIAL_X) / 2, cTrialGateway.y + 42],
    ),

    // The designer
    designerArrow(0, 'flow', cPage, 340, 'Looks at, and\nimports files\n[web browser]'),
    designerArrow(1, 'quiet', cProcess, cProcess.y + LY.dk1, 'Starts and stops [terminal]'),
    clearChip(designerArrow(2, 'flow', cModel, cModel.y + 64, 'Edits files\n[text editor,\nimage editor]'), false),
    clearChip(designerArrow(3, 'quiet', cProduct, cProduct.y + 34, 'Edits files\n[text editor,\nimage editor]'), false),
    designerArrow(4, 'quiet', cCommand, cCommand.y + LY.dk4, 'Starts and stops [terminal]'),
    designerArrow(5, 'flow', cReactPage, cReactPage.y + 40, 'Looks at [web browser]'),
    designerArrow(6, 'quiet', cReactServer, cReactServer.y + 52, 'Starts and stops [terminal]'),
    designerArrow(7, 'quiet', cSample, cSample.y + 52, 'Starts and stops [terminal]'),
    designerArrow(8, 'quiet', cPixiProcess, cPixiProcess.y + 52, 'Starts and stops [terminal]'),
    designerArrow(9, 'flow', cPixiPage, cPixiPage.y + 40, 'Looks at and presses keys [web browser]'),
    designerArrow(10, 'quiet', cGodotRunner, cGodotRunner.y + 52, 'Starts and looks at the screenshots [terminal]'),
    designerArrow(11, 'quiet', cScripts, cScripts.y + 40, 'Edits files [text editor]', 629),
    designerArrow(12, 'quiet', cWorkbenchScripts, cWorkbenchScripts.y + 40, 'Edits files [text editor]', 625),

    rel(
      'quiet',
      [
        top(cDesigner, LY.dv.tx),
        [LY.dv.tx, LY.dv.y],
        [LY.dv.x, LY.dv.y],
        [LY.dv.x, cViews.y + LY.dv.en],
        right(cViews, cViews.y + LY.dv.en),
      ],
      'Edits files [text editor]',
      [540, cViews.y + LY.dv.en],
    ),

    // The secret store
    rel('quiet', [right(cProcess, SECRETS_LINE_Y), left(cSecrets)], 'Reads and\nwrites the\nsecrets\n[file system]', [
      (CONTAINERS_WIDTH + SECRETS_X) / 2,
      SECRETS_LINE_Y,
    ]),
    rel(
      'quiet',
      [top(cDesigner, 247), [247, 22], [SECRETS_X + SECRETS_W / 2, 22], top(cSecrets)],
      'Edits [text editor]',
      [SECRETS_X + SECRETS_W / 2, 330],
    ),
    rel(
      'quiet',
      [
        top(cCommand, 200),
        [200, cCommand.y - 46],
        [SECRETS_COMMAND_X, cCommand.y - 46],
        bottom(cSecrets, SECRETS_COMMAND_X),
      ],
      'Reads the secrets\nof a task\n[file system]',
      [SECRETS_COMMAND_X, 1200],
    ),
    rel(
      'quiet',
      [
        bottom(cProductProcess, 220),
        [220, cProductProcess.y + CARD_H + 40],
        [SECRETS_BUILD_LANE_X, cProductProcess.y + CARD_H + 40],
        [SECRETS_BUILD_LANE_X, SECRETS_LINE_Y + 90],
        [SECRETS_BUILD_X, SECRETS_LINE_Y + 90],
        bottom(cSecrets, SECRETS_BUILD_X),
      ],
      'Reads the secrets\nof a task\n[file system]',
      [SECRETS_BUILD_LANE_X, cProductProcess.y - 400],
    ),

    // The session log
    rel(
      'quiet',
      [top(cProcess, 215), [215, SESSION_WRITE_Y], left(cSession, SESSION_WRITE_Y)],
      'Writes the actions\nof a session\n[file system]',
      [1100, SESSION_WRITE_Y],
    ),
    rel(
      'quiet',
      [
        right(cCommand, cCommand.y + SESSION_COMMAND_Y),
        [SESSION_READ_X, cCommand.y + SESSION_COMMAND_Y],
        bottom(cSession, SESSION_READ_X),
      ],
      'Reads a session for\nwishem actions\n[file system]',
      [SESSION_READ_X, 1200],
    ),

    // The workbench process
    stacked('quiet', cPage, cProcess, 100, 'Gets page code\nand bytes,\nsends imported\nfiles,\nsaves code\n[HTTP]'),
    stacked('flow', cPage, cProcess, 265, 'Connects to the hub\nand to each product\nconstruct [WebSocket]'),
    stacked(
      'flow',
      cProcess,
      cPcp,
      110,
      'Starts, stops,\nreaches the hub,\ngives bytes, and\nrelays the tasks\n[child process,\nlink, bytes, and\ntasks over IPC]',
    ),
    stacked('flow', cProcess, cPcp, 240, 'Passes the\nproduct links\n[WebSocket]'),
    rel(
      'flow',
      [
        right(cProcess, cProcess.y + 88),
        [MODEL_X, cProcess.y + 88],
        [MODEL_X, cModel.y + 30],
        right(cModel, cModel.y + 30),
      ],
      'Reads,\nwatches, and\nwrites\n[file system]',
      [MODEL_X, (cCommand.y + CARD_H + cModel.y) / 2],
    ),
    rel(
      'quiet',
      [
        right(cProcess, cProcess.y + 70),
        [SKIP_X, cProcess.y + 70],
        [SKIP_X, cProduct.y + 66],
        right(cProduct, cProduct.y + 66),
      ],
      'Reads, watches, and writes [file system]',
      [SKIP_X, (cModel.y + STORE_H + cProduct.y) / 2],
    ),

    // The reaper, the check process, and the product scripts folder
    rel(
      'quiet',
      [
        right(cProcess, cProcess.y + LY.pt.ex),
        [LANE_PROCESS_SCRIPTS_X, cProcess.y + LY.pt.ex],
        [LANE_PROCESS_SCRIPTS_X, cScripts.y + LY.pt.en],
        right(cScripts, cScripts.y + LY.pt.en),
      ],
      'Reads,\nwatches, and\nwrites\n[file system]',
      [LANE_PROCESS_SCRIPTS_X, cScripts.y - 60],
    ),
    rel(
      'quiet',
      [
        right(cProcess, cProcess.y + LY.pq.ex),
        [LANE_PROCESS_TESTS_X, cProcess.y + LY.pq.ex],
        [LANE_PROCESS_TESTS_X, cTests.y + LY.pq.en],
        right(cTests, cTests.y + LY.pq.en),
      ],
      'Reads,\nwatches, and\nwrites\n[file system]',
      [LANE_PROCESS_TESTS_X, cTests.y - 40],
    ),
    rel(
      'quiet',
      [
        right(cProcess, cProcess.y + LY.pr.ex),
        [LANE_PROCESS_REAPER_X, cProcess.y + LY.pr.ex],
        [LANE_PROCESS_REAPER_X, cReaper.y + LY.pr.en],
        right(cReaper, cReaper.y + LY.pr.en),
      ],
      'Starts\n[child process,\ndetached]',
      [LANE_PROCESS_REAPER_X, cReaper.y - 110],
    ),
    rel(
      'quiet',
      [
        right(cProcess, cProcess.y + LY.pc.ex),
        [LANE_PROCESS_CHECK_X, cProcess.y + LY.pc.ex],
        [LANE_PROCESS_CHECK_X, cCheck.y + LY.pc.en],
        right(cCheck, cCheck.y + LY.pc.en),
      ],
      'Starts\n[child process]',
      [LANE_PROCESS_CHECK_X, cCheck.y - 90],
    ),
    stacked('quiet', cReaper, cPcp, 100, 'Kills [SIGKILL]'),
    stacked('quiet', cReaper, cCheck, 100, 'Kills [SIGKILL]'),
    stacked('quiet', cCommand, cCheck, 100, 'Starts [child process]'),
    rel(
      'flow',
      [
        bottom(cProcess, LY.ws.bx),
        [LY.ws.bx, cProcess.y + cProcess.h + LY.ws.ex],
        [LANE_WORKBENCH_SCRIPT_PROCESS_X, cProcess.y + cProcess.h + LY.ws.ex],
        [LANE_WORKBENCH_SCRIPT_PROCESS_X, cScriptProcess.y + LY.ws.en],
        right(cScriptProcess, cScriptProcess.y + LY.ws.en),
      ],
      'Starts, stops, and\ncalls the handlers\n[child process, IPC]',
      [480, cScriptProcess.y + LY.ws.en],
    ),
    rel(
      'quiet',
      [
        right(cReaper, cReaper.y + LY.wk.ex),
        [LANE_REAPER_SCRIPT_PROCESS_X, cReaper.y + LY.wk.ex],
        [LANE_REAPER_SCRIPT_PROCESS_X, cScriptProcess.y + LY.wk.en],
        right(cScriptProcess, cScriptProcess.y + LY.wk.en),
      ],
      'Kills\n[SIGKILL]',
      [645, cScriptProcess.y + LY.wk.en],
    ),
    stacked(
      'quiet',
      cScriptProcess,
      cWorkbenchScripts,
      100,
      'Reads, watches;\nalso the stages\nof image-pipeline\n[file system]',
    ),
    rel(
      'quiet',
      [
        right(cCommand, cCommand.y + LY.mr.ex),
        [LANE_COMMAND_REAPER_X, cCommand.y + LY.mr.ex],
        [LANE_COMMAND_REAPER_X, cReaper.y + LY.mr.en],
        right(cReaper, cReaper.y + LY.mr.en),
      ],
      'Starts\n[child process,\ndetached]',
      [LANE_COMMAND_REAPER_X, cCheck.y + 110],
    ),
    rel(
      'quiet',
      [
        right(cPcp, cPcp.y + LY.ps.ex),
        [LANE_PCP_SCRIPTS_X, cPcp.y + LY.ps.ex],
        [LANE_PCP_SCRIPTS_X, cScripts.y + LY.ps.en],
        right(cScripts, cScripts.y + LY.ps.en),
      ],
      'Reads and\nwatches\n[file system]',
      [LANE_PCP_SCRIPTS_X, cPcp.y + 400],
    ),
    rel(
      'quiet',
      [
        right(cCheck, cCheck.y + LY.cs.ex),
        [LANE_CHECK_SCRIPTS_X, cCheck.y + LY.cs.ex],
        [LANE_CHECK_SCRIPTS_X, cScripts.y + LY.cs.en],
        right(cScripts, cScripts.y + LY.cs.en),
      ],
      'Reads\n[file system]',
      [LANE_CHECK_SCRIPTS_X, cCheck.y + 400],
    ),
    rel(
      'quiet',
      [
        right(cCommand, cCommand.y + LY.ms.ex),
        [LANE_COMMAND_SCRIPTS_X, cCommand.y + LY.ms.ex],
        [LANE_COMMAND_SCRIPTS_X, cScripts.y + LY.ms.en],
        right(cScripts, cScripts.y + LY.ms.en),
      ],
      'Reads\n[file system]',
      [LANE_COMMAND_SCRIPTS_X, cScripts.y - 40],
    ),
    rel(
      'quiet',
      [
        right(cCommand, cCommand.y + LY.mt.ex),
        [LANE_COMMAND_TESTS_X, cCommand.y + LY.mt.ex],
        [LANE_COMMAND_TESTS_X, cTests.y + LY.mt.en],
        right(cTests, cTests.y + LY.mt.en),
      ],
      'Reads\n[file system]',
      [LANE_COMMAND_TESTS_X, cTests.y - 40],
    ),

    // The code check process, and the workbench scripts folder that the workbench process reads
    rel(
      'quiet',
      [
        bottom(cProcess, LY.cc.bx),
        [LY.cc.bx, cProcess.y + cProcess.h + LY.cc.ex],
        [LY.cc.x, cProcess.y + cProcess.h + LY.cc.ex],
        [LY.cc.x, cCcp.y + LY.cc.en],
        right(cCcp, cCcp.y + LY.cc.en),
      ],
      'Starts, stops, and\nsends code\n[child process, IPC]',
      [LY.cc.x, cCcp.y - 60],
    ),
    rel(
      'quiet',
      [
        bottom(cProcess, LY.wr.bx),
        [LY.wr.bx, cProcess.y + cProcess.h + LY.wr.ex],
        [LY.wr.x, cProcess.y + cProcess.h + LY.wr.ex],
        [LY.wr.x, cWorkbenchScripts.y + LY.wr.en],
        right(cWorkbenchScripts, cWorkbenchScripts.y + LY.wr.en),
      ],
      'Reads, watches,\nwrites; reads\nthe stages of\nimage-pipeline\n[file system]',
      [LY.wr.x, cWorkbenchScripts.y - 60],
    ),

    rel(
      'quiet',
      [
        bottom(cProcess, LY.wv.bx),
        [LY.wv.bx, cProcess.y + cProcess.h + LY.wv.ex],
        [LY.wv.x, cProcess.y + cProcess.h + LY.wv.ex],
        [LY.wv.x, cViews.y + LY.wv.en],
        right(cViews, cViews.y + LY.wv.en),
      ],
      'Reads, watches, and writes [file system]',
      [540, cViews.y + LY.wv.en],
    ),
    rel(
      'quiet',
      [
        bottom(cCommand, LY.mv.bx),
        [LY.mv.bx, cCommand.y + CARD_H + LY.mv.ex],
        [LY.mv.x, cCommand.y + CARD_H + LY.mv.ex],
        [LY.mv.x, cViews.y + LY.mv.en],
        right(cViews, cViews.y + LY.mv.en),
      ],
      'Reads [file system]',
      [540, cViews.y + LY.mv.en],
    ),

    // The Wishem command process
    rel(
      'flow',
      [
        right(cCommand, cCommand.y + LY.mp.ex),
        [LANE_COMMAND_PCP_X, cCommand.y + LY.mp.ex],
        [LANE_COMMAND_PCP_X, cPcp.y + LY.mp.en],
        right(cPcp, cPcp.y + LY.mp.en),
      ],
      'Starts, stops,\nreaches the hub,\nand gives bytes\n[child process,\nlink and bytes\nover IPC]',
      [LANE_COMMAND_PCP_X, cCheck.y + 190],
    ),
    stacked('quiet', cCommand, cModel, 150, 'Reads, watches, and\nwrites [file system]'),
    rel(
      'quiet',
      [
        right(cCommand, cCommand.y + LY.mq.ex),
        [COMMAND_X, cCommand.y + LY.mq.ex],
        [COMMAND_X, cProduct.y + LY.mq.en],
        right(cProduct, cProduct.y + LY.mq.en),
      ],
      'Reads,\nwatches, and\nwrites\n[file system]',
      [COMMAND_X, (cModel.y + STORE_H + cProduct.y) / 2],
    ),

    // The hidden byte stores
    blobsFromProcess(),
    blobsFromCommand(),

    // The React page server
    stacked('quiet', cReactPage, cReactServer, 100, 'Gets page code\nand bytes\n[HTTP]'),
    stacked('flow', cReactPage, cReactServer, 250, 'Connects to the hub [WebSocket link]'),
    stacked('flow', cReactServer, cSample, 165, 'Passes the link and\nbytes [WebSocket, HTTP]'),

    // The sample construct process reads the product model folder
    rel(
      'quiet',
      [
        right(cSample, cSample.y + 20),
        [LANE_SAMPLE_X, cSample.y + 20],
        [LANE_SAMPLE_X, cProduct.y + 90],
        right(cProduct, cProduct.y + 90),
      ],
      'Reads [file system]',
      [LANE_SAMPLE_X, cReactPage.y - UNIT_GAP / 2],
    ),

    // The PixiJS process
    stacked('flow', cPixiProcess, cSample, 165, 'Passes the link and\nbytes [WebSocket, HTTP]'),
    stacked('quiet', cPixiPage, cPixiProcess, 100, 'Gets page code\nand bytes\n[HTTP]'),
    stacked('flow', cPixiPage, cPixiProcess, 250, 'Connects to the hub [WebSocket link]'),

    // The Godot application and the Godot runner
    stacked('quiet', cGodotRunner, cGodotApp, 100, 'Starts and copies\nthe screenshots\n[Docker]'),
    stacked('flow', cGodotApp, cGodotRunner, 255, 'Connects to the hub [WebSocket link]'),
    rel(
      'quiet',
      [
        right(cGodotRunner, cGodotRunner.y + 20),
        [LANE_TCP_X, cGodotRunner.y + 20],
        [LANE_TCP_X, cSample.y + 84],
        right(cSample, cSample.y + 84),
      ],
      'Carries the link [TCP]',
      [LANE_TCP_X, cGodotApp.y - UNIT_GAP / 2],
    ),

    // The product build, the product process, the product page, and the Godot app of a build
    rel(
      'quiet',
      [
        right(cCommand, cCommand.y + LY.me.ex),
        [COMMAND_EXPORT_X, cCommand.y + LY.me.ex],
        [COMMAND_EXPORT_X, cGodotExport.y + 40],
        right(cGodotExport, cGodotExport.y + 40),
      ],
      'Exports the\nGodot pack\n[Docker]',
      [COMMAND_EXPORT_X, cGodotExport.y - UNIT_GAP / 2],
    ),
    rel(
      'quiet',
      [
        right(cCommand, cCommand.y + LY.mb.ex),
        [COMMAND_BUILD_X, cCommand.y + LY.mb.ex],
        [COMMAND_BUILD_X, cBuild.y + 30],
        right(cBuild, cBuild.y + 30),
      ],
      'Writes\n[file system]',
      [COMMAND_BUILD_X, cBuild.y - UNIT_GAP / 2],
    ),
    rel(
      'quiet',
      [
        right(cConstructProcess, cConstructProcess.y + 20),
        [BUILD_LANE_X, cConstructProcess.y + 20],
        [BUILD_LANE_X, cBuild.y + 90],
        right(cBuild, cBuild.y + 90),
      ],
      'Reads\n[file system]',
      [BUILD_LANE_X, cBuild.y + STORE_H + UNIT_GAP / 2],
    ),
    stacked('quiet', cProductPage, cConstructProcess, 100, 'Gets page code\nand bytes\n[HTTP]'),
    stacked('flow', cProductPage, cConstructProcess, 250, 'Connects to the hub [WebSocket link]'),
    stacked('quiet', cProductProcess, cReaperRun, 120, 'Starts [child\nprocess, detached]'),
    stacked('quiet', cReaperRun, cConstructProcess, 100, 'Kills [SIGKILL]'),
    rel(
      'quiet',
      [
        right(cProductProcess, cProductProcess.y + 20),
        [LANE_PRODUCT_CONSTRUCT_X, cProductProcess.y + 20],
        [LANE_PRODUCT_CONSTRUCT_X, cConstructProcess.y + 45],
        right(cConstructProcess, cConstructProcess.y + 45),
      ],
      'Starts and\nrelays the tasks\n[child process,\nIPC]',
      [LANE_PRODUCT_CONSTRUCT_X, cReaperRun.y + 30],
    ),
    stacked('quiet', cProductProcess, cBuildGodot, 100, 'Starts [child process]'),
    rel(
      'flow',
      [
        right(cBuildGodot, cBuildGodot.y + 20),
        [GODOT_LINK_LANE_X, cBuildGodot.y + 20],
        [GODOT_LINK_LANE_X, cConstructProcess.y + 70],
        right(cConstructProcess, cConstructProcess.y + 70),
      ],
      'Connects to the hub\n[WebSocket link]',
      [GODOT_LINK_LANE_X, cBuildGodot.y - UNIT_GAP / 2],
    ),
    // The task process of a build
    rel(
      'quiet',
      [
        right(cProductProcess, cProductProcess.y + 80),
        [TASK_BUILD_LANE_X, cProductProcess.y + 80],
        [TASK_BUILD_LANE_X, cTaskBuild.y + 30],
        right(cTaskBuild, cTaskBuild.y + 30),
      ],
      'Starts,\nstops,\nand sends\nthe tasks\nand bytes\n[child\nprocess,\nIPC]',
      [TASK_BUILD_LANE_X, cBuildGodot.y + 60],
    ),
    rel(
      'quiet',
      [
        right(cTaskBuild, cTaskBuild.y + 55),
        [TASK_BUILD_READ_LANE_X, cTaskBuild.y + 55],
        [TASK_BUILD_READ_LANE_X, cBuild.y + 60],
        right(cBuild, cBuild.y + 60),
      ],
      'Reads\n[file system]',
      [TASK_BUILD_READ_LANE_X, cTaskBuild.y - 100],
    ),
    rel(
      'quiet',
      [right(cTaskBuild, cTaskBuild.y + 80), [cNet.x + cNet.w / 2, cTaskBuild.y + 80], bottom(cNet)],
      'Calls the service\nof a task\n[HTTP, HTTPS]',
      [cNet.x + cNet.w / 2, cTaskBuild.y - 400],
    ),
    // The archive writer and the workbench archive
    stacked('quiet', cWriter, cArchive, 100, 'Writes [file system]'),
    rel(
      'quiet',
      [
        right(cWriter, cWriter.y + 30),
        [WRITER_LANE_X, cWriter.y + 30],
        [WRITER_LANE_X, cCommand.y + 46],
        right(cCommand, cCommand.y + 46),
      ],
      'Starts\n[child process]',
      [WRITER_LANE_X, cBuildGodot.y + 20],
    ),
    rel(
      'quiet',
      [right(cDesigner, 66), [ARCHIVE_LANE_X, 66], [ARCHIVE_LANE_X, cArchive.y + 64], right(cArchive, cArchive.y + 64)],
      'Installs [npm]',
      [720, cArchive.y + 64],
    ),
    // The task process of the workbench
    clearChip(
      rel(
        'quiet',
        [
          right(cProcess, cProcess.y + 170),
          [TASK_LANE_X, cProcess.y + 170],
          [TASK_LANE_X, cTask.y + 20],
          right(cTask, cTask.y + 20),
        ],
        'Starts, stops,\nand sends the\ntasks and bytes\n[child process,\nIPC]',
        [TASK_LANE_X, cTask.y - 300],
      ),
      false,
    ),
    rel(
      'quiet',
      [
        top(cCommand, 270),
        [270, cCommand.y - 24],
        [TASK_COMMAND_LANE_X, cCommand.y - 24],
        [TASK_COMMAND_LANE_X, cTask.y + CARD_H + 36],
        [270, cTask.y + CARD_H + 36],
        bottom(cTask, 270),
      ],
      'Starts\nand sends\n[child\nprocess]',
      [TASK_COMMAND_LANE_X, cTask.y - 500],
    ),
    stacked('quiet', cTask, cWorkbenchScripts, 100, 'Reads; also the\nstages of\nimage-pipeline\n[file system]'),
    rel(
      'quiet',
      [
        right(cTask, cTask.y + 50),
        [TASK_READ_LANE_X, cTask.y + 50],
        [TASK_READ_LANE_X, cScripts.y + STORE_H + 55],
        [250, cScripts.y + STORE_H + 55],
        bottom(cScripts, 250),
      ],
      'Reads [file system]',
      [560, cScripts.y + STORE_H + 55],
    ),
    rel(
      'quiet',
      [
        top(cTask, ASK_TOP),
        [ASK_TOP, cTask.y - ASK_DY],
        [TASK_ASK_LANE_X, cTask.y - ASK_DY],
        [TASK_ASK_LANE_X, cProcess.y + 250],
        right(cProcess, cProcess.y + 250),
      ],
      'Asks the model\nservice [IPC]',
      [TASK_ASK_LANE_X, cTask.y - ASK_DY],
    ),
    rel(
      'quiet',
      [
        right(cProcess, cProcess.y + 262),
        [MODEL_ASK_LANE_X, cProcess.y + 262],
        [MODEL_ASK_LANE_X, cTrialModel.y + CARD_H + 30],
        [cClaudeCommand.x + CARD_W / 2, cTrialModel.y + CARD_H + 30],
        bottom(cClaudeCommand),
      ],
      'Runs a model ask with the\nlogin of the user\n[claude -p, child process]',
      [cClaudeCommand.x - 120, cTrialModel.y + CARD_H + 30],
    ),
    rel('quiet', [right(cTask, cTask.y + 80), left(cNet)], 'Calls the service\nof a task\n[HTTP, HTTPS]', [
      cNet.x - 120,
      cTask.y + 80,
    ]),
    // The pnpm process, the project packages, and the npm registry
    rel(
      'quiet',
      [
        bottom(cProcess, 260),
        [260, cProcess.y + cProcess.h + 100],
        [PNPM_LANE_X, cProcess.y + cProcess.h + 100],
        [PNPM_LANE_X, cPnpm.y + 30],
        right(cPnpm, cPnpm.y + 30),
      ],
      'Starts at the start\nand after a change\nof the packages\n[child process]',
      [PNPM_LANE_X, cPnpm.y - UNIT_GAP],
    ),
    stacked('quiet', cPnpm, cPkgs, 100, 'Installs [file system]'),
    // The project files: the lane runs down from the workbench process, left of the lanes of the group edge
    rel(
      'quiet',
      [
        bottom(cProcess, 190),
        [190, cProcess.y + cProcess.h + 18],
        [PROJECT_FILES_LANE_X, cProcess.y + cProcess.h + 18],
        [PROJECT_FILES_LANE_X, cProjectFiles.y - 50],
        [165, cProjectFiles.y - 50],
        top(cProjectFiles, 165),
      ],
      'Reads text files, read-only\n(listProjectFiles, readProjectFile)',
      [500, cProjectFiles.y - 50],
    ),
    rel(
      'quiet',
      [
        right(cProcess, cProcess.y + 126),
        [VIEW_LANE_X, cProcess.y + 126],
        [VIEW_LANE_X, cPnpm.y - 45],
        [250, cPnpm.y - 45],
        top(cPnpm, 250),
      ],
      'Reads the metadata of\na package [child process]',
      [430, cPnpm.y - 45],
    ),
    // The package files: the workbench process and the designer enter the bottom of the project packages
    rel(
      'quiet',
      [
        bottom(cProcess, PKG_FILES.bx),
        [PKG_FILES.bx, cProcess.y + cProcess.h + PKG_FILES.ex],
        [PKG_FILES.x, cProcess.y + cProcess.h + PKG_FILES.ex],
        [PKG_FILES.x, cPkgs.y + STORE_H + 24],
        [PKG_FILES.en, cPkgs.y + STORE_H + 24],
        bottom(cPkgs, PKG_FILES.en),
      ],
      'Reads, watches, and writes\nthe package files\n[file system]',
      [(PKG_FILES.x + PKG_FILES.en) / 2, cPkgs.y + STORE_H + 24],
    ),
    rel(
      'quiet',
      [
        top(cDesigner, PKG_EDIT.tx),
        [PKG_EDIT.tx, PKG_EDIT.y],
        [PKG_EDIT.x, PKG_EDIT.y],
        [PKG_EDIT.x, cPkgs.y + STORE_H + 56],
        [PKG_EDIT.en, cPkgs.y + STORE_H + 56],
        bottom(cPkgs, PKG_EDIT.en),
      ],
      'Edits package.json\n[text editor]',
      [(PKG_EDIT.x + PKG_EDIT.en) / 2, cPkgs.y + STORE_H + 56],
    ),
    clearChip(
      rel(
        'quiet',
        [right(cPnpm, cPnpm.y + 70), [REGISTRY_X + 170, cPnpm.y + 70], top(cRegistry, REGISTRY_X + 170)],
        'Gets the packages [HTTPS]',
        [600, cPnpm.y + 70],
      ),
      false,
    ),
    // The agent process and its reaper
    rel(
      'quiet',
      [
        right(cProcess, cProcess.y + 126),
        [AGENT_REAPER_LANE_X, cProcess.y + 126],
        [AGENT_REAPER_LANE_X, cAgentReaper.y + 40],
        right(cAgentReaper, cAgentReaper.y + 40),
      ],
      'Starts\n[child process,\ndetached]',
      [AGENT_REAPER_LANE_X, cAgentReaper.y - 120],
    ),
    rel(
      'flow',
      [
        right(cProcess, cProcess.y + 140),
        [AGENT_START_LANE_X, cProcess.y + 140],
        [AGENT_START_LANE_X, cAgent.y + 30],
        right(cAgent, cAgent.y + 30),
      ],
      'Starts, stops,\nand sends the wish\n[child process,\nstdin and stdout]',
      [AGENT_START_LANE_X, cAgent.y - 150],
    ),
    rel(
      'flow',
      [
        right(cAgent, cAgent.y + 120),
        [AGENT_TOOLS_LANE_X, cAgent.y + 120],
        [AGENT_TOOLS_LANE_X, cProcess.y + 154],
        right(cProcess, cProcess.y + 154),
      ],
      'Calls the tools\n[MCP, Streamable HTTP\non 127.0.0.1,\nbearer token]',
      [AGENT_TOOLS_LANE_X, cAgent.y - 200],
    ),
    stacked('quiet', cAgentReaper, cAgent, AGENT_X + CARD_W / 2, 'Kills [SIGKILL]'),
    // The script processes import the packages of their side
    ...PACKAGE_LANES.map(({ from, ex, x, en, label }) =>
      clearChip(
        rel(
          'quiet',
          [right(from, from.y + ex), [x, from.y + ex], [x, cPkgs.y + en], right(cPkgs, cPkgs.y + en)],
          label,
          [x, (from.y + cPkgs.y) / 2],
        ),
        false,
      ),
    ),
    // The Wishem command process reads the product packages in its own lane, left of the lanes of the script processes
    rel(
      'quiet',
      [
        right(cCommand, cCommand.y + 98),
        [COMMAND_PACKAGES_LANE_X, cCommand.y + 98],
        [COMMAND_PACKAGES_LANE_X, cPkgs.y - 30],
        [240, cPkgs.y - 30],
        top(cPkgs, 240),
      ],
      'Reads the product packages\nto bundle them\n[file system]',
      [COMMAND_PACKAGES_LANE_X, (cCommand.y + cPkgs.y) / 2],
    ),
    // The Wishem command process starts the construct process for the load check, in a lane right of the others
    clearChip(
      rel(
        'quiet',
        [
          right(cCommand, cCommand.y + 40),
          [COMMAND_LOAD_CHECK_LANE_X, cCommand.y + 40],
          [COMMAND_LOAD_CHECK_LANE_X, cConstructProcess.y + 85],
          right(cConstructProcess, cConstructProcess.y + 85),
        ],
        'Starts for\nthe load\ncheck\n[child\nprocess,\nIPC]',
        [COMMAND_LOAD_CHECK_LANE_X, cReaperRun.y + 30],
      ),
      false,
    ),
    // The workbench process starts the build child process, which writes the build and starts its load check
    rel(
      'quiet',
      [
        right(cProcess, cProcess.y + 204),
        [WORKBENCH_BUILD_LANE_X, cProcess.y + 204],
        [WORKBENCH_BUILD_LANE_X, cBuildChild.y + 40],
        right(cBuildChild, cBuildChild.y + 40),
      ],
      'Starts\n[child process,\nIPC]',
      [WORKBENCH_BUILD_LANE_X, cBuildChild.y - UNIT_GAP / 2],
    ),
    stacked('quiet', cBuildChild, cBuild, 100, 'Writes [file system]'),
    clearChip(
      rel(
        'quiet',
        [
          right(cBuildChild, cBuildChild.y + 80),
          [WORKBENCH_LOAD_CHECK_LANE_X, cBuildChild.y + 80],
          [WORKBENCH_LOAD_CHECK_LANE_X, cConstructProcess.y + 60],
          right(cConstructProcess, cConstructProcess.y + 60),
        ],
        'Load check\n[child\nprocess]',
        [WORKBENCH_LOAD_CHECK_LANE_X, cReaperRun.y + 30],
      ),
      false,
    ),
    // The game window of a Windows export. The lane of the end user is left of the other lanes of the end user, and the
    // higher target of the game window gets the lane farther to the right.
    endUserArrow(-1, 'flow', cGameWindow, cGameWindow.y + 80, 'Starts the game\nand looks at it\n[Windows]'),
    rel(
      'quiet',
      [
        right(cGameWindow, cGameWindow.y + 20),
        [GAME_PRODUCT_LANE_X, cGameWindow.y + 20],
        [GAME_PRODUCT_LANE_X, cProductProcess.y + 66],
        right(cProductProcess, cProductProcess.y + 66),
      ],
      'Starts\nand stops\n[child\nprocess,\nIPC]',
      [GAME_PRODUCT_LANE_X, cBuildGodot.y],
    ),
    rel(
      'flow',
      [
        right(cGameWindow, cGameWindow.y + 45),
        [GAME_CONSTRUCT_LANE_X, cGameWindow.y + 45],
        [GAME_CONSTRUCT_LANE_X, cConstructProcess.y + 32],
        right(cConstructProcess, cConstructProcess.y + 32),
      ],
      'Shows the\nproduct page\n[HTTP,\nWebSocket]',
      [GAME_CONSTRUCT_LANE_X, cReaperRun.y],
    ),
    endUserArrow(0, 'flow', cBuildGodot, cBuildGodot.y + LY.eg, 'Looks at [Godot window]'),
    endUserArrow(1, 'quiet', cProductProcess, cProductProcess.y + 52, 'Runs node run.mjs [terminal]'),
    endUserArrow(2, 'flow', cProductPage, cProductPage.y + 52, 'Looks at [web browser]'),
    {
      kind: 'legend',
      x: 24,
      y: LEGEND_Y,
      w: CONTAINERS_WIDTH - 48,
      entries: [
        ['person', 'Person'],
        ['container', 'Container'],
        ['store', 'Store'],
        ['external', 'External system'],
        ['boundary', 'Boundary'],
        ['flow', 'Primary path'],
        ['quiet', 'Other relationship'],
      ],
    },
  ],
}

placeLabels(containers.items)

// Dynamic: the path of a change
const dDesigner = el('person', LEFT, 72, 'Designer', '[Person]')
const dModel = el('store', RIGHT, 72, 'Model folder', '[Container: JSON files]')
const dProcess = el('container', RIGHT, 272, 'Workbench process', '[Container: Node.js]')
const dPage = el('container', LEFT, 272, 'Page', '[Container: React, web browser]')

const dynamicChange = {
  name: 'dynamic-change',
  title: 'Dynamic diagram: a change to the model becomes a new picture',
  description:
    'Four steps in order. The designer saves a model file in the model folder. The workbench process reads after the watch event. The process sends the part changes to the page over the WebSocket link. The page shows the new picture to the designer.',
  width: WIDTH_PX,
  height: 492,
  items: [
    dDesigner,
    dModel,
    dProcess,
    dPage,
    rel('flow', [right(dDesigner), left(dModel)], '1. Saves a model file', [440, 124]),
    rel('flow', [top(dProcess), bottom(dModel)], '2. Reads after the watch event', [707, 224]),
    rel('flow', [left(dProcess), right(dPage)], '3. Sends the part changes [WebSocket link]', [440, 324]),
    rel('flow', [top(dPage), bottom(dDesigner)], '4. Shows the new picture', [173, 224]),
    {
      kind: 'legend',
      x: 24,
      y: 424,
      w: 832,
      entries: [
        ['person', 'Person'],
        ['container', 'Container'],
        ['store', 'Store'],
        ['flow', 'Step, in the order of the flow'],
      ],
    },
  ],
}

// Components of the page
const P_LEFT = 124
const P_ROW = (n) => 416 + 200 * (n - 1)
const pProcess = el(
  'container',
  RIGHT,
  64,
  'Workbench process',
  '[Container: Node.js]',
  'Holds the construct and the product constructs, and serves the page.',
)
const pSidecars = el(
  'component',
  P_LEFT,
  P_ROW(1),
  'Sidecars',
  '[Component: JSON files]',
  'Attach each view to a component type, and map its props to fields.',
)
const pClient = el(
  'component',
  RIGHT,
  P_ROW(1),
  'Client of the hub',
  '[Component: connectHub]',
  'Gives the output port and the input port of each link.',
)
const pTable = el(
  'component',
  P_LEFT,
  P_ROW(2),
  'Table of views',
  '[Component: renderer-react]',
  'Gives the view of a component type, behind a guard.',
)
const pRenderer = el(
  'component',
  RIGHT,
  P_ROW(2),
  'Renderer',
  '[Component: renderer-react]',
  'Draws each component in a marked element.',
)
const pViews = el('component', P_LEFT, P_ROW(3), 'Views', '[Component: React]', 'Draw one component type each.')
const pCatalog = el(
  'component',
  RIGHT,
  P_ROW(3),
  'Catalog',
  '[Component: React]',
  'The app bar, the zero state, the panel parts, the button, the run bar, and the stage frame.',
  { h: 200 * 2 + CARD_H },
)
const pPanel = el(
  'component',
  P_LEFT,
  P_ROW(4),
  'Product panel',
  '[Component: React]',
  'Lists entities, changes a value or a flag, and imports PNG, JPEG, and WebP files.',
)
const pRun = el(
  'component',
  P_LEFT,
  P_ROW(5),
  'Run controls',
  '[Component: React]',
  'Run, stop, pause, step, and step back the product construct.',
)
const pStage = el(
  'component',
  P_LEFT,
  P_ROW(6),
  'Stage',
  '[Component: renderer-react]',
  'Draws the product construct through its own link.',
)
const pPackages = el(
  'component',
  P_LEFT,
  P_ROW(7),
  'Packages panel',
  '[Component: React]',
  'Lists the packages of each side, adds and removes a package, and starts an install.',
)
const pSettings = el(
  'component',
  RIGHT,
  P_ROW(8),
  'Settings panel',
  '[Component: React]',
  'Lists the names of the secrets, replaces and removes one, and never shows a value.',
)
const pProblems = el(
  'component',
  RIGHT,
  P_ROW(9),
  'Problems panel',
  '[Component: React]',
  'Reads the parts problems, tasks, and the stage link. Shows the problems and the counts.',
)
const pProductViews = el(
  'component',
  RIGHT,
  P_ROW(6),
  'Views of the product',
  '[Component: dynamic import]',
  'The React views of the product.',
)
const pProjectViews = el(
  'component',
  P_LEFT,
  P_ROW(8),
  'Views of the project',
  '[Component: dynamic import]',
  'The React views of the views folder of the project.',
)

const pImageTab = el(
  'component',
  P_LEFT,
  P_ROW(11),
  'Image tab',
  '[Component: React]',
  'Shows the stages of an image asset. A view starts a paid run only from a click.',
)

// One lane at the left of the cards for each arrow that goes up to the top. The lower the card, the further out the lane.
const P_LANE = { stage: 34, run: 64, panel: 94, assets: 109 }
// The lane of the Packages panel to the client: right of the cards, left of the boundary.
const P_PACKAGES_LANE_X = 844
const P_PANEL_Y = 362
const P_RUN_Y = 302
const P_BELOW_RENDERER = P_ROW(2) + CARD_H
const P_MID = (n) => P_ROW(n) + CARD_H / 2
// The lane of the Settings panel to the workbench process: right of the cards, left of the boundary.
const P_SETTINGS_LANE_X = 862
const P_SETTINGS_CATALOG_X = 562
const P_PROBLEMS_LANE_X = 853
const P_PROBLEMS_CATALOG_X = 502
const P_PROBLEMS_STAGE_X = 430
// The reporter of shown errors stands under the Problems panel. Its lane runs right of the lanes of the panels.
const P_REPORT_LANE_X = 880
const pReporter = el(
  'component',
  P_LEFT,
  P_ROW(10),
  'Reporter of shown errors',
  '[Component: workbench-app]',
  'Posts the text of each error that the page shows.',
)
const P_LEGEND_Y = P_ROW(11) + CARD_H + 66

const componentsPage = {
  name: 'components-page',
  title: 'Component diagram: the page of the workbench',
  description:
    'The page has sixteen components. The client of the hub connects to the workbench process through the link, with an output subsystem and an input subsystem. The renderer reads the parts store and tasks from the output port and sends inputs through the input port. It finds the view in the table of views, and mounts it with props. A view sends an input through the prop wishem. The table collects the views and reads the sidecars, and it holds the views of the project over the built-in views, each one behind a guard. The views of the project get their list, their sidecars, and their view files from the workbench process through HTTP. The product panel reads the part product and the part product-code for the model Game, and the part store and the part code for Workbench (tools), for the list of the component types and the problem marks. It reads the pair that its select Model gives, and one entry of the part product-bytes or bytes for the picture of the selected asset. It sends the field inputs and the enabled inputs to the store of that part (product/<operation> or store/<operation>). During a run of the product, it reads the part constructs for the run status and the part store of the stage, and shows the live values. It also shows the assets of that model, gets their thumbnails from the address of the page, posts dropped and selected PNG, JPEG, and WebP files to the workbench process at /import, and sends product/add-asset through the input port. The run controls read the part constructs and send the controls through the same ports, and read the part time of the stage. The stage connects to the product construct through the workbench process, with its own link, and mounts the views of the product. The Settings panel gets the names of the secrets from the workbench process, and sets and removes a secret, through HTTP. It never shows a value. The Problems panel reads the part problems and the part tasks from the output port, reads the parts update and tasks of the stage link, and the part constructs, and shows the table of the problems and the counts of the tab. The views, the views of the project, the product panel, the run controls, the stage, the Packages panel, the Settings panel, and the Problems panel draw with the catalog. The reporter of shown errors posts the text of each error that the page shows to the workbench process over HTTP. The image tab reads the parts product, store, tasks, code, and update through the output port, sends its inputs through the input port, mounts the view of a stage with the renderer behind the money check, and draws with the catalog.',
  width: WIDTH_PX + 40,
  height: P_LEGEND_Y + LEGEND_H + 24,
  items: [
    pProcess,
    {
      kind: 'group',
      x: 24,
      y: 244,
      w: 872,
      h: P_ROW(11) + CARD_H + 30 - 244,
      label: 'Page [Container: React, web browser]',
    },
    pSidecars,
    pClient,
    pTable,
    pRenderer,
    pViews,
    pCatalog,
    pPanel,
    pRun,
    pStage,
    pPackages,
    pSettings,
    pProblems,
    pProductViews,
    pProjectViews,
    pReporter,
    pImageTab,

    // The image tab: the lane to the client runs right of the cards, the other lanes run between the columns
    rel(
      'quiet',
      [right(pImageTab, P_ROW(11) + 24), [871, P_ROW(11) + 24], [871, P_ROW(1) + 48], right(pClient, P_ROW(1) + 48)],
      'Reads parts product, store,\ntasks, code, and update\nSends inputs [ports]',
      [640, P_ROW(11) + 24],
    ),
    rel(
      'quiet',
      [right(pImageTab, P_ROW(11) + 56), [440, P_ROW(11) + 56], [440, P_ROW(2) + 88], left(pRenderer, P_ROW(2) + 88)],
      'Mounts a stage view\n[money check]',
      [440, P_ROW(10) + 150],
    ),
    rel(
      'quiet',
      [right(pImageTab, P_ROW(11) + 88), [545, P_ROW(11) + 88], [545, P_ROW(5) + 75], left(pCatalog, P_ROW(5) + 75)],
      'Draws with',
      [545, P_ROW(10) + 160],
    ),

    // The path of the model to a view
    rel('flow', [top(pClient), bottom(pProcess)], 'Connects to the hub [WebSocket link]', [707, 216]),
    rel('flow', [top(pRenderer), bottom(pClient)], 'Reads and sends [ports]', [707, P_ROW(1) + CARD_H + 48]),
    rel(
      'flow',
      [bottom(pRenderer, 740), [740, P_BELOW_RENDERER + 58], [326, P_BELOW_RENDERER + 58], top(pViews, 326)],
      'Mounts with props',
      [533, P_BELOW_RENDERER + 58],
    ),
    rel('flow', [right(pViews), left(pCatalog, P_MID(3))], 'Draw with', [478, P_MID(3)]),
    rel(
      'flow',
      [top(pViews, 276), [276, P_BELOW_RENDERER + 18], [620, P_BELOW_RENDERER + 18], bottom(pRenderer, 620)],
      'Send inputs, read assets [wishem]',
      [480, P_BELOW_RENDERER + 18],
    ),

    // The product panel
    rel(
      'quiet',
      [left(pPanel), [P_LANE.panel, P_MID(4)], [P_LANE.panel, P_PANEL_Y], [620, P_PANEL_Y], top(pClient, 620)],
      'Reads parts product and product-code\nor store and code, as the select Model gives,\nand part constructs, and one entry of product-bytes or bytes\nSends the field and enabled inputs to that store\nSends add-asset to the store product\n[ports]',
      [380, P_PANEL_Y],
    ),
    rel('quiet', [right(pPanel), left(pCatalog, P_MID(4))], 'Draws with', [478, P_MID(4)]),
    rel(
      'quiet',
      [
        bottom(pPanel, 330),
        [330, P_ROW(4) + CARD_H + 48],
        [P_LANE.assets, P_ROW(4) + CARD_H + 48],
        [P_LANE.assets, P_ROW(6) + 80],
        left(pStage, P_ROW(6) + 80),
      ],
      'Reads part store\nduring a run\n[stage link]',
      [220, P_ROW(4) + CARD_H + 48],
    ),
    rel(
      'quiet',
      [left(pPanel, P_ROW(4) + 24), [P_LANE.assets, P_ROW(4) + 24], [P_LANE.assets, 164], left(pProcess, 164)],
      'Gets thumbnails, sends imported files [HTTP]',
      [308, 164],
    ),

    // The run controls and the stage
    rel(
      'quiet',
      [left(pRun), [P_LANE.run, P_MID(5)], [P_LANE.run, P_RUN_Y], [665, P_RUN_Y], top(pClient, 665)],
      'Reads part constructs and sends the controls [ports]',
      [380, P_RUN_Y],
    ),
    rel('quiet', [right(pRun), left(pCatalog, P_MID(5))], 'Draws with', [478, P_MID(5)]),
    rel('quiet', [bottom(pRun), top(pStage)], 'Reads part time of', [P_LEFT + CARD_W / 2, P_ROW(5) + CARD_H + 48]),
    rel(
      'quiet',
      [left(pStage), [P_LANE.stage, P_MID(6)], [P_LANE.stage, 116], left(pProcess, 116)],
      'Connects to the product construct [WebSocket link]',
      [308, 116],
    ),
    rel(
      'quiet',
      [right(pStage, P_ROW(6) + 24), [478, P_ROW(6) + 24], [478, P_ROW(5) + 86], left(pCatalog, P_ROW(5) + 86)],
      'Draws with',
      [478, P_ROW(6) - 20],
    ),
    rel('quiet', [right(pStage, P_ROW(6) + 76), left(pProductViews, P_ROW(6) + 76)], 'Mounts with props', [
      478,
      P_ROW(6) + 76,
    ]),

    // The Packages panel: the lane to the client runs right of the cards, so that it crosses no card
    rel(
      'quiet',
      [
        right(pPackages, P_ROW(7) + 56),
        [P_PACKAGES_LANE_X, P_ROW(7) + 56],
        [P_PACKAGES_LANE_X, P_ROW(1) + 70],
        right(pClient, P_ROW(1) + 70),
      ],
      'Reads parts packages,\ncode, and product-code\nSends packages/add,\npackages/remove, and\npackages/install [ports]',
      [700, P_ROW(7) + 56],
    ),
    rel(
      'quiet',
      [right(pPackages, P_ROW(7) + 24), [398, P_ROW(7) + 24], [398, P_ROW(5) + 14], left(pCatalog, P_ROW(5) + 14)],
      'Draws with',
      [490, P_ROW(5) + 14],
    ),

    // The reporter of shown errors: the lane to the process runs right of the lanes of the panels
    rel(
      'quiet',
      [
        right(pReporter, P_ROW(10) + 52),
        [P_REPORT_LANE_X, P_ROW(10) + 52],
        [P_REPORT_LANE_X, 100],
        right(pProcess, 100),
      ],
      'Reports a shown error\n[HTTP POST]',
      [600, P_ROW(10) + 52],
    ),

    // The Settings panel: the lane to the process runs right of the cards
    rel(
      'quiet',
      [
        top(pSettings, 640),
        [640, P_ROW(8) - 48],
        [P_SETTINGS_LANE_X, P_ROW(8) - 48],
        [P_SETTINGS_LANE_X, 140],
        right(pProcess, 140),
      ],
      'Gets the names,\nsets and removes\nsecrets [HTTP]',
      [746, P_ROW(8) - 48],
    ),
    rel(
      'quiet',
      [
        left(pSettings, P_ROW(8) + 56),
        [P_SETTINGS_CATALOG_X, P_ROW(8) + 56],
        [P_SETTINGS_CATALOG_X, P_ROW(5) + 40],
        left(pCatalog, P_ROW(5) + 40),
      ],
      'Draws\nwith',
      [P_SETTINGS_CATALOG_X, P_ROW(8) - 20],
    ),

    // The Problems panel: the lane to the client runs right of the cards, between the lanes of the Packages panel and the Settings panel
    rel(
      'quiet',
      [
        top(pProblems, 600),
        [600, P_ROW(9) - 47],
        [P_PROBLEMS_LANE_X, P_ROW(9) - 47],
        [P_PROBLEMS_LANE_X, P_ROW(1) + 92],
        right(pClient, P_ROW(1) + 92),
      ],
      'Reads\n[ports]',
      [726, P_ROW(9) - 47],
    ),
    rel(
      'quiet',
      [
        left(pProblems, P_ROW(9) + 56),
        [P_PROBLEMS_CATALOG_X, P_ROW(9) + 56],
        [P_PROBLEMS_CATALOG_X, P_ROW(5) + 96],
        left(pCatalog, P_ROW(5) + 96),
      ],
      'Draws with',
      [P_PROBLEMS_CATALOG_X, P_ROW(9) - 20],
    ),

    // The Problems panel reads the stage link: the lane runs between the columns
    rel(
      'quiet',
      [
        left(pProblems, P_ROW(9) + 24),
        [P_PROBLEMS_STAGE_X, P_ROW(9) + 24],
        [P_PROBLEMS_STAGE_X, P_ROW(6) + 96],
        right(pStage, P_ROW(6) + 96),
      ],
      'Reads update\nand tasks\n[stage link]',
      [P_PROBLEMS_STAGE_X, P_ROW(8) + 10],
    ),

    // The views of the project: the lanes run left of the cards and between the columns
    rel(
      'quiet',
      [left(pProjectViews, P_ROW(8) + 24), [79, P_ROW(8) + 24], [79, 74], left(pProcess, 74)],
      'Gets the list and the files\n[HTTP /@wishem/workbench-views.json]',
      [308, 74],
    ),
    rel(
      'quiet',
      [left(pProjectViews, P_ROW(8) + 80), [49, P_ROW(8) + 80], [49, P_ROW(2) + 52], left(pTable, P_ROW(2) + 52)],
      'Gives\nviews',
      [49, P_ROW(7) + 50],
    ),
    rel(
      'quiet',
      [right(pProjectViews, P_ROW(8) + 24), [520, P_ROW(8) + 24], [520, P_ROW(5) + 66], left(pCatalog, P_ROW(5) + 66)],
      'Draw with\n[@thrashplay/\nwishem-ui]',
      [520, P_ROW(6) + 150],
    ),

    // How the table of views gets its content
    rel('flow', [left(pRenderer), right(pTable)], 'Finds the view', [478, P_ROW(2) + 52]),
    rel('quiet', [top(pTable), bottom(pSidecars)], 'Reads', [P_LEFT + CARD_W / 2, P_ROW(1) + CARD_H + 48]),
    rel('quiet', [bottom(pTable, 186), top(pViews, 186)], 'Collects', [186, P_ROW(2) + CARD_H + 48]),
    {
      kind: 'legend',
      x: 24,
      y: P_LEGEND_Y,
      w: 872,
      entries: [
        ['container', 'Container'],
        ['component', 'Component'],
        ['boundary', 'Boundary'],
        ['flow', 'Primary path'],
        ['quiet', 'Other relationship'],
      ],
    },
  ],
}

// Components of the workbench process (`workbench-app/scripts/start.ts`)
const WP_ROW = (n) => 404 + 200 * (n - 1)
const wpComponent = (x, row, name, type, description, extra) =>
  el('component', x, WP_ROW(row), name, type, description, extra)

const wPage = el(
  'container',
  RIGHT,
  64,
  'Page',
  '[Container: React, web browser]',
  'Draws each component that has a view.',
)
// The Vite development server and the storage subsystems reach left of their column, for the lane of the import.
const WP_WIDE = { x: 545, w: RIGHT + CARD_W - 545 }
const WP_IMPORT_X = 567
const wVite = wpComponent(
  RIGHT,
  1,
  'Vite development server',
  '[Component: Vite]',
  'Serves the page, passes /bytes/<hash>, answers /constructs/<id>/bytes/<hash> and POST /import.',
  { ...WP_WIDE, y: WP_ROW(1) - 20, h: CARD_H + 20, descriptionLines: 4 },
)
// The secret store stands right of the group, between the lines of the launcher and of the script host.
const WP_SECRETS_X = 1500
const WP_SECRETS_W = 220
const WP_SECRETS_MID_X = WP_SECRETS_X + WP_SECRETS_W / 2
const WP_SECRETS_Y = 1112
// The lane of the Vite development server runs up from its right edge, then right above the group.
const WP_SECRETS_LANE_X = 990
const WP_SECRETS_TOP_Y = 216
const wSecrets = el(
  'store',
  WP_SECRETS_X,
  WP_SECRETS_Y,
  'Secret store',
  '[Container: JSON file]',
  'Holds the secrets of the user, outside each project.',
  { w: WP_SECRETS_W, h: 112 },
)
const wConstruct = wpComponent(
  RIGHT,
  2,
  'Workbench construct',
  '[Component: host-nodejs]',
  'The hub, the stores, the byte indexes, the part product-load, and the construct list.',
)
const wGen = wpComponent(
  RIGHT,
  3,
  'Generator of the view types',
  '[Component: renderer-react]',
  'Writes the prop maps of new sidecars and the types of the props.',
  { w: 270, x: 578, y: WP_ROW(3) + 12 },
)
const wStorage = wpComponent(
  RIGHT,
  4,
  'Storage subsystems',
  '[Component: host-nodejs]',
  'Read, watch, and write the model folders and their bytes. The product loader reads a held product.',
  WP_WIDE,
)
// The project files stand between the page and the pnpm process.
const wProjectFiles = el(
  'store',
  862,
  64,
  'Project files',
  '[Container: text files]',
  'The files of the project folder outside the model.',
  { w: 230, h: 112 },
)
const wClient = el(
  'container',
  MIDDLE,
  64,
  'Agent process',
  '[External: MCP client]',
  'Reads and changes the project with a wish session.',
)
const wFiles = el(
  'store',
  LEFT,
  64,
  'Views, scripts, and guide',
  '[Container: files]',
  'Holds the views, the scripts, the guide, and the prompt.',
  { h: 112 },
)
const wTool = wpComponent(LEFT, 1, 'Tool server', '[Component: agent]', 'Serves the tools of the agent over MCP.')
const wStart = wpComponent(
  LEFT,
  2,
  'Start script',
  '[Component: workbench-app]',
  'Reads the options and starts each part.',
)
const wManager = wpComponent(
  LEFT,
  3,
  'Construct manager',
  '[Component: construct-manager]',
  'Starts and stops the product constructs.',
)
const wLauncher = wpComponent(
  LEFT,
  4,
  'Launcher',
  '[Component: construct-manager]',
  'Starts, stops, and reaches a product construct process.',
)

const WP_NEW_X = 312
const wBridge = wpComponent(
  MIDDLE,
  5,
  'Script bridge',
  '[Component: construct-manager]',
  'Calls the script process from a worker thread.',
  { w: 236, x: WP_NEW_X },
)
const wHost = wpComponent(
  MIDDLE,
  6,
  'Script host',
  '[Component: construct-manager]',
  'Starts the script process and the task process, and holds the update proxy.',
  { w: 236, x: WP_NEW_X },
)

const WP_GROUP_Y = 364
const WP_GROUP_BOTTOM = WP_ROW(6) + CARD_H + 30
// The task process stands below the group, under the script host and the launcher.
const WP_TASK_Y = WP_GROUP_BOTTOM + 150
const WP_FOLDER_Y = WP_TASK_Y + CARD_H + 96
const WP_FOLDER_H = 112
const wTask = el(
  'container',
  195,
  WP_TASK_Y,
  'Task process',
  '[Container: Node.js]',
  'Runs the tasks of the scripts, with the network.',
  { w: 210 },
)
const wModel = el(
  'store',
  RIGHT,
  WP_FOLDER_Y,
  'Model folder',
  '[Container: JSON, binary files]',
  'Holds the definitions, state.json, assets/, and bytes/.',
  { h: WP_FOLDER_H },
)
const wPcp = el(
  'container',
  LEFT,
  WP_FOLDER_Y,
  'Product construct process',
  '[Container: Node.js]',
  'Runs one product construct.',
)
const wScriptProcess = el(
  'container',
  MIDDLE,
  WP_FOLDER_Y + 100,
  'Workbench script process',
  '[Container: Node.js]',
  'Runs the handlers of the workbench scripts.',
  { x: WP_NEW_X },
)
const WP_PRODUCT_Y = WP_FOLDER_Y + CARD_H + 72
const wProduct = el(
  'store',
  LEFT,
  WP_PRODUCT_Y,
  'Product model folder',
  '[Container: JSON, binary files]',
  'The model of the mounted product, assets/, and bytes/.',
  { h: WP_FOLDER_H },
)
const wBlobs = el(
  'store',
  RIGHT,
  WP_PRODUCT_Y,
  'Hidden byte stores',
  '[Container: files]',
  'By content hash, a local cache.',
  { h: WP_FOLDER_H },
)
// The code storages stand in a column right of the lanes of the other components.
const WP_CODE_X = 1116
const WP_CODE_LANE = { construct: 1102, files: 1386, model: 1398, product: 1428 }
const wAgent = wpComponent(
  WP_CODE_X,
  1,
  'Agent subsystem',
  '[Component: agent]',
  'Runs each wish with the adapter, and reports the tools and the changes.',
)
const wCode = wpComponent(
  WP_CODE_X,
  3,
  'Code storages',
  '[Component: host-nodejs]',
  'Keep the code files and the code parts in agreement.',
)
const wPkgStorage = wpComponent(
  WP_CODE_X,
  2,
  'Package storage',
  '[Component: host-nodejs]',
  'Keeps the package files and the part packages in agreement.',
)
// The task storage stands below the code storages, left of their lanes to the model folders.
const wTaskStorage = wpComponent(
  WP_CODE_X,
  4,
  'Task storage',
  '[Component: construct-manager]',
  'Keeps the facts of the task results in tasks.json.',
)
const WP_TASK_STORAGE_LANE = 1046
// The tasks.json lane leaves the task storage right of the session log writer.
const WP_TASK_FILE_X = 1348
// The wish times lane leaves the agent subsystem right of the lanes of the code storages.
const WP_WISH_TIMES_LANE = 1448
// The session log writer stands under the task storage. The session log stands right of the secret store.
const wSession = wpComponent(
  WP_CODE_X,
  5,
  'Session log writer',
  '[Component: workbench-app]',
  'Appends one line for each action of the session.',
  { w: 210 },
)
const WP_SESSION_X = 1780
const WP_SESSION_W = 220
const WP_SESSION_LINE_Y = wSession.y + 52
const WP_SESSION_LANE_X = 952
const wSessionLog = el(
  'store',
  WP_SESSION_X,
  WP_SESSION_LINE_Y - 64,
  'Session log',
  '[Container: JSONL files]',
  'One file for each run of the workbench.',
  { w: WP_SESSION_W, h: 128, pkg: 'Package: host-nodejs' },
)
// The pnpm process stands outside the group, above the package storage.
const wPnpm = el(
  'container',
  WP_CODE_X,
  64,
  'pnpm process',
  '[Container: Node.js]',
  'Installs the packages of a project.',
)
const WP_CCP_LINE_Y = WP_PRODUCT_Y + WP_FOLDER_H + 56
const wCcp = el(
  'container',
  WP_NEW_X,
  WP_CCP_LINE_Y + 56,
  'Code check process',
  '[Container: Node.js]',
  'Checks the code in a worker thread.',
)
// The project packages stand left of the code check process, and the lane of the tool server enters them from below.
const wPkgs = el(
  'store',
  LEFT,
  WP_CCP_LINE_Y + 56,
  'Project packages',
  '[Container: files]',
  'Holds node_modules of the two sides.',
  { h: WP_FOLDER_H },
)
const WP_PKGS_LANE_Y = WP_CCP_LINE_Y + 56 + WP_FOLDER_H + 42
const WP_LEGEND_Y = WP_PKGS_LANE_Y + 92
const WP_LANE = {
  client: 402,
  start: 360,
  tool: 425,
  code: 425,
  manager: 385,
  storage: 535,
  product: 574,
  link: 525,
  model: 860,
  startHostLow: 301,
  bridge: 932,
  hostUp: 943,
  startHost: 965,
  image: 507,
  taskBytes: 655,
  blobsEnd: 800,
  launcherBytes: 30,
  playTest: 348,
  game: 490,
}
// The lane of the start script to the script host runs below the storage subsystems.
const WP_START_HOST_Y = WP_ROW(4) + CARD_H + 18
const WP_CCP_LANE_X = 12
// The lane of the package storage to the pnpm process runs right of the group, so that its chip stays outside it.
const WP_PNPM_LANE_X = 1472
const WP_WIDTH = WP_SESSION_X + WP_SESSION_W + 24
// The lane of the tool server to the pnpm process runs above the top row of cards.
const WP_VIEW_LANE_Y = 42
const WP_VIEW_LANE_X = 1450
// The lane of the tool server to the session log writer runs left of the cards, and under the script bridge.
const WP_IMAGE_CALL_LANE_X = 40
const WP_IMAGE_CALL_TURN_Y = 556
const WP_IMAGE_CALL_LANE_Y = 1328
const WP_IMAGE_CALL_END_X = 1096
const WP_GROUP_W = WP_CODE_X + CARD_W + 40 - 24
const WP_BLOBS_LANE_X = 979
const WP_MID = (row) => WP_ROW(row) + CARD_H + 48

const componentsWorkbenchProcess = {
  name: 'components-workbench-process',
  title: 'Component diagram: the workbench process',
  description:
    'The workbench process has fifteen components, and starts the code check process and the pnpm process. The Vite development server reads and writes the secret store, one file of the user outside the group, and no process gives a value to the page. The script host and the launcher read the secrets of a task from the secret store. Each one gives only the declared values to its task process over IPC, and applies the secret guard to what that process sends. The start script checks the product scripts with the launcher at the start and after each change of the product scripts folder, and sets the rows of the key scripts in the workbench construct, starts the tool server, the workbench construct, and the Vite development server, and attaches the construct manager with the launcher. The agent process outside the process calls the tools of the tool server as an MCP client with a bearer token. The agent subsystem reads the wishes and rewinds from the workbench construct, sends the reports and the rewinds to it, opens and closes the wish sessions of the tool server, and starts and stops the agent process. The tool server reads the model and the code, and sends the changes of both through a port of the workbench construct. It reads the views folders and the scripts folders only for a check of code and for a file that is not state. The tool server reads the stages folder of the installed package image-pipeline for readScript, readView, and deriveStageType. It reads the guide and the system prompt in the files of its store. The tool server reads the text files of the project folder outside the model, read-only, with listProjectFiles and readProjectFile. The tool server keeps the bytes of an image in the storage subsystems. The page gets page code and bytes, and sends imported files, to the Vite development server over HTTP, and connects to the hub and to each product construct through it. The Vite development server answers POST /import and keeps the imported bytes in the storage subsystems. The Vite development server passes the link and the requests for /bytes/<hash> to the workbench construct, answers /constructs/<id>/bytes/<hash> from the bytes of the product construct and of the workbench construct, and passes the link of each product construct to its product construct process, outside the boundary. The storage subsystems read and watch the model folder and the product model folder, write the definition files, state.json, the asset files, and the byte files of each one, and send the model and the paths of the asset files to the workbench construct. They also write the bytes of each hash to the hidden byte stores, outside the boundary, and read them from there. While the product model is not correct, the product loader reads and watches the product model folder, writes no file, and holds the store product in the workbench construct until the files are correct. The construct manager reads the product and the construct list from the workbench construct, and starts, stops, and updates the product constructs through the launcher. The tool server starts and stops each play-test construct through the launcher. The tool server reads the state of play through the construct manager. The launcher starts, stops, and reaches each product construct process through a child process link, and gives it bytes. The generator of the view types reads the definitions from the workbench construct. The start script starts the script host, and starts and stops a code check process for the key check. The script host starts the script bridge and the workbench script process, outside the boundary, through a child process with an IPC channel, and sends the start and reload inputs to the workbench construct. The script host also starts the task process, outside the boundary, through a child process with an IPC channel, starts, stops, and sends the tasks to it, and keeps the bytes of a task in the storage subsystems. The launcher starts, stops, and relays the tasks to a task process, and writes the bytes of a product task to the hidden byte stores. The task process runs the tasks with --allow-net, serves no link, and has no connection to the hub. The workbench construct calls the script bridge once for each input with the parts store and bytes, and with a product also the parts product and product-bytes. A workbench script reads and writes a component of the product through a reference. The workbench process never loads a workbench script. The tool server starts and stops the code check process, outside the boundary, through a child process with an IPC channel, and sends the code of a check to it. The code check process checks the code in a worker thread. The tool server starts the pnpm process to read the metadata of a package, and reads the entry points and the types of the installed packages in the project packages in the file system. The code storages keep the code files of the views folders and the scripts folders in agreement with the code parts of the workbench construct. A code storage sends a hand edit to the workbench construct as an input, writes each change of a code part to the files, moves each file that it overwrites or removes to .wishem/replaced/ of the model folder or of the product model folder, and loads no script. The task storage restores the result facts to the workbench construct at the start, reads the part tasks from it, and reads and writes .wishem/tasks.json of the model folder. The agent subsystem gives the time record of each wish to the start script, which writes .wishem/wish-times/<wish>.json of the model folder. The session log writer subscribes to the applied inputs of the workbench construct, and appends one line for each action to the session log, outside the boundary. The tool server reports each kept image to the session log writer through a function call.',
  width: WP_WIDTH,
  height: WP_LEGEND_Y + LEGEND_H + 24,
  items: [
    wPage,
    wClient,
    wCcp,
    wFiles,
    wProjectFiles,
    wTool,
    {
      kind: 'group',
      x: 24,
      y: WP_GROUP_Y,
      w: WP_GROUP_W,
      h: WP_GROUP_BOTTOM - WP_GROUP_Y,
      label: 'Workbench process [Container: Node.js]',
    },
    wVite,
    wConstruct,
    wGen,
    wStorage,
    wStart,
    wManager,
    wLauncher,
    wHost,
    wBridge,
    wPcp,
    wScriptProcess,
    wTask,
    wModel,
    wProduct,
    wBlobs,
    wCode,
    wAgent,
    wPkgStorage,
    wTaskStorage,
    wPnpm,
    wSecrets,
    wSession,
    wSessionLog,

    // The secret store
    rel(
      'quiet',
      [
        right(wVite, wVite.y + 24),
        [WP_SECRETS_LANE_X, wVite.y + 24],
        [WP_SECRETS_LANE_X, WP_SECRETS_TOP_Y],
        [WP_SECRETS_MID_X, WP_SECRETS_TOP_Y],
        top(wSecrets, WP_SECRETS_MID_X),
      ],
      'Reads and writes\nthe secrets\n[file system]',
      [WP_SECRETS_LANE_X, 325],
    ),
    // The launcher reads below the storage subsystems, and the script host reads along the bottom of the group
    rel(
      'quiet',
      [bottom(wLauncher, 285), [285, WP_SECRETS_Y + 28], left(wSecrets, WP_SECRETS_Y + 28)],
      'Reads the secrets\nof a task\n[file system]',
      [1060, WP_SECRETS_Y + 28],
    ),
    rel(
      'quiet',
      [
        bottom(wHost, 530),
        [530, WP_GROUP_BOTTOM - 10],
        [WP_SECRETS_MID_X, WP_GROUP_BOTTOM - 10],
        bottom(wSecrets, WP_SECRETS_MID_X),
      ],
      'Reads the secrets\nof a task\n[file system]',
      // The label is right of the group, clear of its border.
      [WP_SECRETS_MID_X, 1370],
    ),
    wPkgs,

    // The package storage
    clearChip(
      rel(
        'quiet',
        [left(wPkgStorage, WP_ROW(2) + 78), right(wConstruct, WP_ROW(2) + 78)],
        'Sends hand\nedits and\ninstall\nreports, reads\nthe packages',
        [1026, WP_ROW(2) + 78],
      ),
    ),
    rel(
      'quiet',
      [
        right(wPkgStorage, WP_ROW(2) + 36),
        [WP_PNPM_LANE_X, WP_ROW(2) + 36],
        [WP_PNPM_LANE_X, 64 + 48],
        right(wPnpm, 64 + 48),
      ],
      'Runs one install\nat a time\n[child process]',
      [WP_PNPM_LANE_X, 280],
    ),

    // The path of the page to the construct
    rel(
      'quiet',
      [bottom(wPage, 806), top(wVite, 806)],
      'Gets page code and\nbytes, sends\nimported files [HTTP]',
      [806, 325],
    ),
    rel(
      'flow',
      [bottom(wPage, 600), top(wVite, 600)],
      'Connects to the hub and each\nproduct construct [WebSocket]',
      [600, 320],
    ),
    rel('flow', [bottom(wVite, 665), top(wConstruct, 665)], 'Passes the link and\nbytes [WebSocket, HTTP]', [
      665,
      WP_MID(1),
    ]),
    rel(
      'flow',
      [
        left(wVite, WP_ROW(1) + 90),
        [WP_LANE.link, WP_ROW(1) + 90],
        [WP_LANE.link, WP_FOLDER_Y + 52],
        right(wPcp, WP_FOLDER_Y + 52),
      ],
      'Passes each\nproduct link\n[WebSocket]',
      [488, WP_FOLDER_Y + 52],
    ),

    // The agent subsystem
    rel(
      'quiet',
      [left(wAgent, WP_ROW(1) + 70), [1082, WP_ROW(1) + 70], [1082, WP_ROW(2) + 40], right(wConstruct, WP_ROW(2) + 40)],
      'Reads the wishes,\nsends reports\nand rewinds',
      [1082, WP_ROW(1) + 150],
    ),
    rel(
      'quiet',
      [
        right(wAgent, WP_ROW(1) + 50),
        [WP_WISH_TIMES_LANE, WP_ROW(1) + 50],
        [WP_WISH_TIMES_LANE, WP_FOLDER_Y + 100],
        right(wModel, WP_FOLDER_Y + 100),
      ],
      'Writes\n.wishem/wish-times/\n<wish>.json\n[file system]',
      [WP_WISH_TIMES_LANE, WP_ROW(2) + 96],
    ),
    rel(
      'quiet',
      [top(wAgent, 1160), [1160, 270], [280, 270], top(wTool, 280)],
      'Opens and closes\nwish sessions',
      [700, 270],
    ),
    rel(
      'quiet',
      [top(wAgent, 1260), [1260, 244], [470, 244], bottom(wClient, 470)],
      'Starts and stops\n[child process]',
      [1180, 244],
    ),

    // The tool server
    rel(
      'flow',
      [bottom(wClient, WP_LANE.client), [WP_LANE.client, WP_ROW(1) + 26], right(wTool, WP_ROW(1) + 26)],
      'Calls the tools\n[MCP, Streamable\nHTTP on 127.0.0.1,\nbearer token]',
      [WP_LANE.client, 325],
    ),
    rel(
      'quiet',
      [top(wTool, 258), bottom(wFiles, 258)],
      'Reads; also\nthe stages of\nimage-pipeline\n[file system]',
      [258, 329],
    ),
    rel(
      'quiet',
      [top(wTool, 180), [180, 230], [977, 230], bottom(wProjectFiles, 977)],
      'Reads text\nfiles, read-only\n(listProjectFiles,\nreadProjectFile)',
      [180, 257],
    ),
    rel(
      'quiet',
      [
        left(wTool, WP_ROW(1) + 92),
        [WP_CCP_LANE_X, WP_ROW(1) + 92],
        [WP_CCP_LANE_X, WP_CCP_LINE_Y],
        [top(wCcp, 430)[0], WP_CCP_LINE_Y],
        top(wCcp, 430),
      ],
      'Starts, stops,\nand sends code\n[child process,\nIPC]',
      [220, WP_CCP_LINE_Y],
    ),
    // The metadata of a package: the lane runs over the top of the cards, and enters the pnpm process from the right
    rel(
      'quiet',
      [
        left(wTool, WP_ROW(1) + 40),
        [WP_CCP_LANE_X, WP_ROW(1) + 40],
        [WP_CCP_LANE_X, WP_VIEW_LANE_Y],
        [WP_VIEW_LANE_X, WP_VIEW_LANE_Y],
        [WP_VIEW_LANE_X, 64 + 24],
        right(wPnpm, 64 + 24),
      ],
      'Reads the metadata of a package [child process]',
      [820, WP_VIEW_LANE_Y],
    ),
    // The entry points and the types of a package: the lane runs down the left edge, and enters the store from below
    rel(
      'quiet',
      [
        left(wTool, WP_ROW(1) + 66),
        [WP_CCP_LANE_X, WP_ROW(1) + 66],
        [WP_CCP_LANE_X, WP_PKGS_LANE_Y],
        [240, WP_PKGS_LANE_Y],
        bottom(wPkgs, 240),
      ],
      'Reads the entry\npoints and the types\n[file system]',
      [126, WP_PKGS_LANE_Y],
    ),
    rel('quiet', [top(wStart, 173), bottom(wTool, 173)], 'Starts', [173, WP_MID(1)]),
    // The code check of the product files: the lane runs down the left edge, right of the lane of the tool server
    rel(
      'quiet',
      [
        left(wStart, WP_ROW(2) + 60),
        [WP_CCP_LANE_X + 14, WP_ROW(2) + 60],
        [WP_CCP_LANE_X + 14, WP_CCP_LINE_Y + 44],
        [top(wCcp, 360)[0], WP_CCP_LINE_Y + 44],
        top(wCcp, 360),
      ],
      'Starts and stops\n[child process, IPC]',
      [126, WP_CCP_LINE_Y + 44],
    ),
    rel(
      'flow',
      [
        right(wTool, WP_ROW(1) + 78),
        [WP_LANE.tool, WP_ROW(1) + 78],
        [WP_LANE.tool, WP_ROW(2) + 20],
        left(wConstruct, WP_ROW(2) + 20),
      ],
      'Reads and\nchanges [port]',
      [WP_LANE.tool, WP_ROW(1) + 183],
    ),
    rel(
      'quiet',
      [
        right(wTool, WP_ROW(1) + 52),
        [WP_LANE.playTest, WP_ROW(1) + 52],
        [WP_LANE.playTest, WP_ROW(4) + 20],
        right(wLauncher, WP_ROW(4) + 20),
      ],
      'Starts\nand stops\neach\nplay-test\nconstruct',
      [WP_LANE.playTest, WP_MID(3)],
    ),
    // The read of play: the chip stands below the tool server, and the lane passes left of the image lane
    rel(
      'quiet',
      [
        bottom(wTool, 215),
        [215, WP_MID(1) + 8],
        [WP_LANE.game, WP_MID(1) + 8],
        [WP_LANE.game, WP_ROW(3) + 10],
        right(wManager, WP_ROW(3) + 10),
      ],
      'Reads\nthe state\nof play',
      [290, WP_MID(1) + 8],
    ),
    rel(
      'quiet',
      [
        right(wTool, WP_ROW(1) + 96),
        [WP_LANE.image, WP_ROW(1) + 96],
        [WP_LANE.image, WP_ROW(4) + 26],
        left(wStorage, WP_ROW(4) + 26),
      ],
      'Keeps the\nbytes of\nan image',
      [WP_LANE.image, 532],
    ),

    // The start script
    rel(
      'quiet',
      [
        right(wStart, WP_ROW(2) + 16),
        [WP_LANE.start, WP_ROW(2) + 16],
        [WP_LANE.start, WP_ROW(1) + 52],
        left(wVite, WP_ROW(1) + 52),
      ],
      'Starts',
      [470, WP_ROW(1) + 52],
    ),
    rel('quiet', [right(wStart, WP_ROW(2) + 46), left(wConstruct, WP_ROW(2) + 46)], 'Starts', [420, WP_ROW(2) + 46]),
    rel('quiet', [bottom(wStart, 173), top(wManager, 173)], 'Attaches with the launcher', [173, WP_MID(2)]),
    rel(
      'quiet',
      [
        right(wStart, WP_ROW(2) + 82),
        [WP_LANE.code, WP_ROW(2) + 82],
        [WP_LANE.code, WP_ROW(4) + 52],
        right(wLauncher, WP_ROW(4) + 52),
      ],
      'Checks the\nproduct scripts',
      [WP_LANE.code, WP_ROW(3) + 60],
    ),

    // The construct manager and the product constructs
    rel(
      'quiet',
      [
        right(wManager, WP_ROW(3) + 26),
        [WP_LANE.manager, WP_ROW(3) + 26],
        [WP_LANE.manager, WP_ROW(2) + 66],
        left(wConstruct, WP_ROW(2) + 66),
      ],
      'Reads\nand\nreports\n[port]',
      [WP_LANE.manager, WP_ROW(3) - 56],
    ),
    rel('flow', [bottom(wManager, 173), top(wLauncher, 173)], 'Starts and stops each\nproduct construct', [
      173,
      WP_MID(3),
    ]),
    rel(
      'flow',
      [bottom(wLauncher, 173), top(wPcp, 173)],
      'Starts, stops,\nreaches the hub,\nand gives bytes\n[child process,\nlink and bytes\nover IPC]',
      [173, WP_ROW(5) + 30],
    ),

    // The storage subsystems and the generator
    rel('quiet', [top(wGen, 700), bottom(wConstruct, 700)], 'Reads the definitions [port]', [700, WP_MID(2)]),
    rel(
      'quiet',
      [
        right(wStorage, WP_ROW(4) + 18),
        [WP_LANE.model, WP_ROW(4) + 18],
        [WP_LANE.model, WP_ROW(2) + 100],
        right(wConstruct, WP_ROW(2) + 100),
      ],
      'Sends the model\nand the paths\nof the asset\nfiles [port]',
      [WP_LANE.model, WP_ROW(2) + 170],
    ),
    rel('quiet', [bottom(wVite, WP_IMPORT_X), top(wStorage, WP_IMPORT_X)], 'Keeps\nimported\nbytes', [
      WP_IMPORT_X,
      WP_MID(2),
    ]),
    rel('quiet', [bottom(wStorage, 700), top(wModel, 700)], 'Reads,\nwatches, and\nwrites\n[file system]', [
      700,
      WP_FOLDER_Y - 140,
    ]),
    rel(
      'quiet',
      [
        bottom(wStorage, 610),
        [610, WP_GROUP_BOTTOM + 36],
        [WP_LANE.product, WP_GROUP_BOTTOM + 36],
        [WP_LANE.product, WP_PRODUCT_Y + 56],
        right(wProduct, WP_PRODUCT_Y + 56),
      ],
      'Reads, watches, and\nwrites [file system]',
      [420, WP_PRODUCT_Y + 56],
    ),
    rel(
      'quiet',
      [
        right(wStorage, WP_ROW(4) + 60),
        [WP_BLOBS_LANE_X, WP_ROW(4) + 60],
        [WP_BLOBS_LANE_X, WP_PRODUCT_Y + 56],
        right(wBlobs, WP_PRODUCT_Y + 56),
      ],
      'Reads and\nwrites\n[file system]',
      [WP_BLOBS_LANE_X, WP_PRODUCT_Y - 20],
    ),

    // The code storages
    rel(
      'flow',
      [
        left(wCode, WP_ROW(3) + 20),
        [WP_CODE_LANE.construct, WP_ROW(3) + 20],
        [WP_CODE_LANE.construct, WP_ROW(2) + 20],
        right(wConstruct, WP_ROW(2) + 20),
      ],
      'Send hand edits,\nread the code',
      [940, WP_ROW(2) + 20],
    ),
    rel(
      'quiet',
      [
        right(wCode, WP_ROW(3) + 30),
        [WP_CODE_LANE.files, WP_ROW(3) + 30],
        [WP_CODE_LANE.files, 190],
        [90, 190],
        bottom(wFiles, 90),
      ],
      'Reads, watches, and writes [file system]',
      [1230, 190],
    ),
    rel(
      'quiet',
      [
        right(wCode, WP_ROW(3) + 56),
        [WP_CODE_LANE.model, WP_ROW(3) + 56],
        [WP_CODE_LANE.model, WP_FOLDER_Y + 80],
        right(wModel, WP_FOLDER_Y + 80),
      ],
      'Moves\nreplaced files\n[file system]',
      [1052, WP_FOLDER_Y + 80],
    ),
    rel(
      'quiet',
      [
        right(wCode, WP_ROW(3) + 82),
        [WP_CODE_LANE.product, WP_ROW(3) + 82],
        [WP_CODE_LANE.product, WP_CCP_LINE_Y + 40],
        [100, WP_CCP_LINE_Y + 40],
        bottom(wProduct, 100),
      ],
      'Moves replaced files [file system]',
      [800, WP_CCP_LINE_Y + 40],
    ),

    // The session log
    rel(
      'quiet',
      [
        right(wConstruct, WP_ROW(2) + 100),
        [WP_SESSION_LANE_X, WP_ROW(2) + 100],
        [WP_SESSION_LANE_X, wSession.y + 52],
        left(wSession, wSession.y + 52),
      ],
      'Gives the\napplied\ninputs\n[subscribe]',
      [1034, wSession.y + 52],
    ),
    rel(
      'quiet',
      [right(wSession, WP_SESSION_LINE_Y), left(wSessionLog, WP_SESSION_LINE_Y)],
      'Appends a line\n[file system]',
      [1500, WP_SESSION_LINE_Y],
    ),

    rel(
      'quiet',
      [
        bottom(wTool, 100),
        [100, WP_IMAGE_CALL_TURN_Y],
        [WP_IMAGE_CALL_LANE_X, WP_IMAGE_CALL_TURN_Y],
        [WP_IMAGE_CALL_LANE_X, WP_IMAGE_CALL_LANE_Y],
        [WP_IMAGE_CALL_END_X, WP_IMAGE_CALL_LANE_Y],
        [WP_IMAGE_CALL_END_X, wSession.y + 72],
        left(wSession, wSession.y + 72),
      ],
      'Reports each kept\nimage\n[function call]',
      [800, WP_IMAGE_CALL_LANE_Y],
    ),

    // The task storage
    rel(
      'quiet',
      [
        left(wTaskStorage, WP_ROW(4) + 18),
        [WP_TASK_STORAGE_LANE, WP_ROW(4) + 18],
        [WP_TASK_STORAGE_LANE, WP_ROW(2) + 128],
        [814, WP_ROW(2) + 128],
        bottom(wConstruct, 814),
      ],
      'Restores the\nresult facts, reads\nthe part tasks',
      [WP_TASK_STORAGE_LANE, WP_ROW(3) + CARD_H + 48],
    ),
    rel(
      'quiet',
      [bottom(wTaskStorage, WP_TASK_FILE_X), [WP_TASK_FILE_X, WP_FOLDER_Y + 28], right(wModel, WP_FOLDER_Y + 28)],
      'Reads and writes\n.wishem/tasks.json\n[file system]',
      [1130, WP_FOLDER_Y + 28],
    ),

    // The script host and the script bridge
    rel(
      'quiet',
      [
        bottom(wStart, 292),
        [292, WP_ROW(3) - 8],
        [WP_LANE.startHostLow, WP_ROW(3) - 8],
        [WP_LANE.startHostLow, WP_START_HOST_Y],
        [WP_LANE.startHost, WP_START_HOST_Y],
        [WP_LANE.startHost, WP_ROW(6) + 30],
        right(wHost, WP_ROW(6) + 30),
      ],
      'Starts',
      [790, WP_ROW(6) + 30],
    ),
    rel('quiet', [top(wHost, 426), bottom(wBridge, 426)], 'Starts the worker thread', [426, WP_ROW(5) + CARD_H + 48]),
    rel(
      'flow',
      [
        right(wConstruct, WP_ROW(2) + 60),
        [WP_LANE.bridge, WP_ROW(2) + 60],
        [WP_LANE.bridge, WP_ROW(5) + 50],
        right(wBridge, WP_ROW(5) + 50),
      ],
      'Calls once for\neach input\n[synchronous]',
      [786, WP_ROW(5) + 50],
    ),
    rel(
      'quiet',
      [
        right(wHost, WP_ROW(6) + 86),
        [WP_LANE.hostUp, WP_ROW(6) + 86],
        [WP_LANE.hostUp, WP_ROW(2) + 90],
        right(wConstruct, WP_ROW(2) + 90),
      ],
      'Sends the start\nand reload inputs\n[port]',
      [790, WP_ROW(6) + 86],
    ),
    rel(
      'quiet',
      [bottom(wLauncher, 250), top(wTask, 250)],
      'Starts, stops,\nand relays the\ntasks [child\nprocess, IPC]',
      [250, WP_ROW(6)],
    ),
    rel('quiet', [bottom(wHost, 340), top(wTask, 340)], 'Starts, stops,\nand sends the\ntasks [child\nprocess, IPC]', [
      340,
      WP_GROUP_BOTTOM + 60,
    ]),
    rel(
      'quiet',
      [right(wHost, WP_ROW(6) + 58), [WP_LANE.taskBytes, WP_ROW(6) + 58], bottom(wStorage, WP_LANE.taskBytes)],
      'Keeps\nthe bytes\nof a task',
      [WP_LANE.taskBytes, 1190],
    ),
    rel(
      'quiet',
      [
        left(wLauncher, WP_ROW(4) + 60),
        [WP_LANE.launcherBytes, WP_ROW(4) + 60],
        [WP_LANE.launcherBytes, WP_PKGS_LANE_Y + 42],
        [WP_LANE.blobsEnd, WP_PKGS_LANE_Y + 42],
        bottom(wBlobs, WP_LANE.blobsEnd),
      ],
      'Writes the bytes of a\nproduct task [file system]',
      [500, WP_PKGS_LANE_Y + 42],
    ),
    rel(
      'flow',
      [bottom(wHost, 426), top(wScriptProcess, 426)],
      'Starts, stops, and calls\nthe handlers [child\nprocess, IPC]',
      [426, WP_FOLDER_Y - 50],
    ),
    {
      kind: 'legend',
      x: 24,
      y: WP_LEGEND_Y,
      w: WP_WIDTH - 48,
      entries: [
        ['container', 'Container'],
        ['component', 'Component'],
        ['store', 'Store'],
        ['boundary', 'Boundary'],
        ['flow', 'Primary path'],
        ['quiet', 'Other relationship'],
      ],
    },
  ],
}

// Entities of the model folder (`core/src/model.ts`)
const ENTITY_W = 290
const ENTITY_LEFT = 48
const ENTITY_RIGHT = 542
const ROW_1 = 72
const ROW_2 = 252
const ROW_3 = 472
const ROW_4 = 612
const ENTITY_WIDTH = 960

// Card heights: one key, two keys, and four keys.
const H_SHORT = 64
const H_MID = 84
const H_TALL = 124

const ent = (x, y, h, name, keys) => ({ kind: 'entity', x, y, w: ENTITY_W, h, name, keys })
const pk = (name) => ({ tag: 'PK', name })
const pkfk = (name) => ({ tag: 'PK, FK', name })
const fk = (name) => ({ tag: 'FK', name })

const eType = ent(ENTITY_LEFT, ROW_1, H_MID, 'ComponentTypeDefinition', [pk('id')])
const eField = ent(ENTITY_RIGHT, ROW_1, H_MID, 'FieldDefinition', [pkfk('ComponentTypeDefinition.id'), pk('id')])
const eComponent = ent(ENTITY_LEFT, ROW_2, H_TALL, 'Component', [
  pk('id'),
  fk('Entity.id'),
  fk('Asset.id'),
  fk('ComponentTypeDefinition.id'),
])
const eValue = ent(ENTITY_RIGHT, ROW_2, H_MID, 'FieldValue', [pkfk('Component.id'), pkfk('FieldDefinition.id')])
const eEntity = ent(ENTITY_LEFT, ROW_3, H_SHORT, 'Entity', [pk('id')])
const eAssetFile = { ...ent(ENTITY_RIGHT, ROW_3, H_MID, 'AssetFile', [pk('path'), fk('hash')]), w: 150 }
const eByteFile = { ...ent(770, ROW_3, H_SHORT, 'ByteFile', [pk('hash')]), w: 142 }
const eAsset = ent(ENTITY_RIGHT, ROW_4, H_SHORT, 'Asset', [pk('id')])
const eReplaced = ent(ENTITY_LEFT, ROW_4, H_SHORT, 'ReplacedFile', [pk('path')])

// A relationship from point `from` to point `to`, with a mark at each end: `one`, `many`, or `zero-or-one`.
const link = (from, fromMark, to, toMark, label) => ({ kind: 'relationship', from, to, fromMark, toMark, label })

const entitiesModelFolder = {
  name: 'entities-model-folder',
  title: 'Entity diagram: the model folder',
  description:
    'The model folder has nine entities. A component type has zero or more fields. An entity or an asset has zero or more components in a list, and each component has one component type. A component has zero or more field values, and each field value has one field. A field value of the type reference or reference-list refers to zero or more entities. A field value of the type asset, asset-list, or image-list uses zero or more assets. The candidate of an item of an image-list value is one use. A field value of the type component names zero or one component. An asset file holds the bytes of one field value, and each field value has zero or one asset file. A byte file holds the bytes of one or more field values that have no asset file, and each of these field values has zero or one byte file. A replaced file has the primary key path, which is the path under .wishem/replaced/, and has no relationship. No program reads or removes it.',
  width: ENTITY_WIDTH,
  height: 792,
  items: [
    eType,
    eField,
    eComponent,
    eValue,
    eEntity,
    eAssetFile,
    eByteFile,
    eAsset,
    eReplaced,
    link(right(eType), 'one', left(eField), 'many'),
    link(bottom(eType), 'one', top(eComponent), 'many'),
    link(top(eEntity, 140), 'zero-or-one', bottom(eComponent, 140), 'many'),
    link(right(eComponent, 350), 'many', left(eAsset, 640), 'zero-or-one'),
    link(right(eComponent, ROW_2 + 42), 'one', left(eValue, ROW_2 + 42), 'many'),
    link(left(eValue, ROW_2 + 16), 'many', right(eComponent, ROW_2 + 16), 'zero-or-one', {
      line: 'Names',
      at: [440, ROW_2 + 16],
    }),
    link(bottom(eField), 'one', top(eValue), 'many'),
    link(bottom(eValue, 590), 'many', right(eEntity, 504), 'many', { line: 'Refers to', at: [527, 378] }),
    link(bottom(eValue, 735), 'many', top(eAsset, 735), 'many', { line: 'Uses', at: [735, 470] }),
    link(bottom(eValue, 617), 'one', top(eAssetFile, 617), 'zero-or-one', {
      line: 'Holds the bytes of',
      at: [617, 404],
    }),
    link(bottom(eValue, 815), 'one-or-many', top(eByteFile, 815), 'zero-or-one', {
      line: 'Holds the bytes of',
      at: [815, 404],
    }),
    {
      kind: 'legend',
      x: 24,
      y: 724,
      w: ENTITY_WIDTH - 48,
      entries: [
        ['entity', 'Entity'],
        ['pk', 'Primary key'],
        ['fk', 'Foreign key'],
        ['one', 'One'],
        ['zero-or-one', 'Zero or one'],
        ['one-or-many', 'One or more'],
        ['many', 'Zero or more'],
      ],
    },
  ],
}

// Entity of the hidden byte store (`host-nodejs/src/byte-store.ts`)
const eBytes = ent(ENTITY_LEFT, 72, H_SHORT, 'Bytes', [pk('hash')])
const eState = ent(ENTITY_RIGHT, 72, H_MID, 'PipelineState', [pk('asset'), pk('key')])

const entitiesByteStore = {
  name: 'entities-byte-store',
  title: 'Entity diagram: the hidden byte store',
  description:
    'The hidden byte store has two entities. Bytes has the primary key hash, and the store keeps one file blobs/<hash> for each record. PipelineState has the keys asset and key, and the file .wishem/pipeline-history.json of the workbench model folder keeps it. A PipelineState record names zero or more Bytes records by their hashes, and a state can name a hash whose file the store no longer has. A bytes value and the image of an item of an image-list value each name one Bytes record by its hash. A start needs no file of the store for a hash that an asset file or a byte file holds. The byte index is part of the joined state, and no file of the store holds it.',
  width: WIDTH_PX,
  height: 230,
  items: [
    eBytes,
    eState,
    link(right(eBytes, 104), 'many', left(eState, 104), 'many', { line: 'Names by hash', at: [440, 104] }),
    {
      kind: 'legend',
      x: 24,
      y: 162,
      w: 832,
      entries: [
        ['entity', 'Entity'],
        ['pk', 'Primary key'],
        ['many', 'Zero or more'],
      ],
    },
  ],
}

// Entity of the secret store (`host-nodejs/src/secret-store.ts`)
const eSecret = ent(ENTITY_LEFT, 72, H_SHORT, 'Secret', [pk('name')])

const entitiesSecretStore = {
  name: 'entities-secret-store',
  title: 'Entity diagram: the secret store',
  description:
    'The secret store has one entity. Secret has the primary key name, and the store keeps each Secret as one entry of the file secrets.json of the user. The file is outside each project, and no model, record, or joined state holds a value.',
  width: WIDTH_PX,
  height: 230,
  items: [
    eSecret,
    {
      kind: 'legend',
      x: 24,
      y: 162,
      w: 832,
      entries: [
        ['entity', 'Entity'],
        ['pk', 'Primary key'],
      ],
    },
  ],
}

// Entities of the task facts (`construct-manager/src/task-storage.ts`)
const eFactComponent = ent(ENTITY_LEFT, 72, H_SHORT, 'Component', [pk('id')])
const eTaskFact = ent(590, 72, 104, 'TaskFact', [
  pkfk('Component.id'),
  { tag: '', name: 'fields' },
  { tag: '', name: 'hash' },
])

const entitiesTaskFacts = {
  name: 'entities-task-facts',
  title: 'Entity diagram: the task facts',
  description:
    'The file .wishem/tasks.json of the model folder of the workbench has one entity. TaskFact has the primary key Component.id and the keys fields and hash. A component of the model folder has zero or one TaskFact, which holds the facts of its last successful task result. The file is local and holds no value of a field.',
  width: ENTITY_WIDTH,
  height: 270,
  items: [
    eFactComponent,
    eTaskFact,
    link(right(eFactComponent), 'one', left(eTaskFact, eFactComponent.y + H_SHORT / 2), 'zero-or-one', {
      line: 'Has the result facts of',
      at: [464, 72 + H_SHORT / 2],
    }),
    {
      kind: 'legend',
      x: 24,
      y: 202,
      w: ENTITY_WIDTH - 48,
      entries: [
        ['entity', 'Entity'],
        ['pk', 'Primary key'],
        ['fk', 'Foreign key'],
        ['one', 'One'],
        ['zero-or-one', 'Zero or one'],
      ],
    },
  ],
}

// Entities of the session log (`host-nodejs/src/session-log.ts`)
const eSession = ent(ENTITY_LEFT, 72, H_SHORT, 'Session', [pk('id')])
const eActionLine = ent(590, 72, H_MID, 'ActionLine', [pkfk('Session.id'), pk('line')])

const entitiesSessionLog = {
  name: 'entities-session-log',
  title: 'Entity diagram: the session log',
  description:
    'The session log has two entities. Session has the primary key id. ActionLine has the keys Session.id and line. A session has zero or more action lines, and each action line belongs to one session.',
  width: ENTITY_WIDTH,
  height: 270,
  items: [
    eSession,
    eActionLine,
    link(right(eSession), 'one', left(eActionLine, eSession.y + H_SHORT / 2), 'many', {
      line: 'Holds',
      at: [464, 72 + H_SHORT / 2],
    }),
    {
      kind: 'legend',
      x: 24,
      y: 202,
      w: ENTITY_WIDTH - 48,
      entries: [
        ['entity', 'Entity'],
        ['pk', 'Primary key'],
        ['fk', 'Foreign key'],
        ['one', 'One'],
        ['many', 'Zero or more'],
      ],
    },
  ],
}

// Entities of the wish times (`agent/src/runner/times.ts`)
const eWishTimes = ent(ENTITY_LEFT, 72, H_SHORT, 'WishTimes', [pk('wish')])
const eTurnTime = ent(590, 40, H_MID, 'TurnTime', [pkfk('WishTimes.wish'), pk('index')])
const eCallTime = ent(590, 168, H_MID, 'CallTime', [pkfk('WishTimes.wish'), pk('index')])

const entitiesWishTimes = {
  name: 'entities-wish-times',
  title: 'Entity diagram: the wish times',
  description:
    'The folder .wishem/wish-times of the model folder of the workbench holds one file for each wish. WishTimes has the primary key wish. TurnTime and CallTime each have the keys WishTimes.wish and index. A WishTimes holds zero or more TurnTime and zero or more CallTime. The files are local and hold no code and no argument of a tool.',
  width: ENTITY_WIDTH,
  height: 400,
  items: [
    eWishTimes,
    eTurnTime,
    eCallTime,
    link(right(eWishTimes, 90), 'one', left(eTurnTime, eTurnTime.y + H_MID / 2), 'many', {
      line: 'Holds',
      at: [464, (90 + eTurnTime.y + H_MID / 2) / 2],
    }),
    link(right(eWishTimes, 118), 'one', left(eCallTime, eCallTime.y + H_MID / 2), 'many', {
      line: 'Holds',
      at: [464, (118 + eCallTime.y + H_MID / 2) / 2],
    }),
    {
      kind: 'legend',
      x: 24,
      y: 332,
      w: ENTITY_WIDTH - 48,
      entries: [
        ['entity', 'Entity'],
        ['pk', 'Primary key'],
        ['fk', 'Foreign key'],
        ['one', 'One'],
        ['many', 'Zero or more'],
      ],
    },
  ],
}

// Entities of the image trial run folder (`image-trial/src/run.ts`)
const eTrialRun = ent(ENTITY_LEFT, 72, H_MID, 'Run', [pk('trial'), pk('run')])
const eGatewayCall = ent(590, 40, H_MID, 'GatewayCall', [pkfk('Run'), pk('line')])
const eModelCall = ent(590, 168, H_MID, 'ModelCall', [pkfk('Run'), pk('line')])
const eSubmit = ent(590, 296, H_MID, 'Submit', [pkfk('Run'), pk('n')])
const eEvaluation = ent(ENTITY_LEFT, 340, H_SHORT, 'Evaluation', [pkfk('Run')])
const ePreflight = ent(ENTITY_LEFT, 252, H_SHORT, 'Preflight', [pkfk('Run')])

const entitiesTrialRun = {
  name: 'entities-trial-run',
  title: 'Entity diagram: the image trial run folder',
  description:
    'The image trial run folder holds one run of an image asset trial. Run has the keys trial and run. GatewayCall and ModelCall each have the keys Run and line. Submit has the keys Run and n. A Run records zero or more GatewayCall in private/gateway.jsonl and zero or more ModelCall in private/model.jsonl. A Run has zero or more Submit in private/submits.jsonl. An Evaluation has the key Run and checks again exactly one Submit; a Run has zero or one Evaluation in private/evaluation.json. A Preflight has the key Run and proves the settings of exactly one Run; a Run has zero or one Preflight in private/preflight.json. The diagram shows the keys only.',
  width: ENTITY_WIDTH,
  height: 504,
  items: [
    eTrialRun,
    eGatewayCall,
    eModelCall,
    eSubmit,
    eEvaluation,
    ePreflight,
    link(right(eTrialRun, 90), 'one', left(eGatewayCall, eGatewayCall.y + H_MID / 2), 'many', {
      line: 'Records',
      at: [464, (90 + eGatewayCall.y + H_MID / 2) / 2],
    }),
    link(right(eTrialRun, 118), 'one', left(eModelCall, eModelCall.y + H_MID / 2), 'many', {
      line: 'Records',
      at: [464, (118 + eModelCall.y + H_MID / 2) / 2],
    }),
    link(right(eTrialRun, 146), 'one', left(eSubmit, eSubmit.y + H_MID / 2), 'many', {
      line: 'Has',
      at: [464, (146 + eSubmit.y + H_MID / 2) / 2],
    }),
    link(right(eEvaluation, 360), 'zero-or-one', left(eSubmit, 360), 'one', {
      line: 'Checks again',
      at: [464, 360],
    }),
    link([ENTITY_LEFT + 60, ePreflight.y], 'zero-or-one', [ENTITY_LEFT + 60, eTrialRun.y + H_MID], 'one', {
      line: 'Proves the settings of',
      at: [ENTITY_LEFT + 60, (ePreflight.y + eTrialRun.y + H_MID) / 2],
    }),
    {
      kind: 'legend',
      x: 24,
      y: 436,
      w: ENTITY_WIDTH - 48,
      entries: [
        ['entity', 'Entity'],
        ['pk', 'Primary key'],
        ['fk', 'Foreign key'],
        ['one', 'One'],
        ['many', 'Zero or more'],
        ['zero-or-one', 'Zero or one'],
      ],
    },
  ],
}

// ---------------------------------------------------------------------------
// Packages: the layers, the checks, and the package dependency view
// ---------------------------------------------------------------------------

// The layers, from the lowest to the highest. A runtime dependency goes to the same layer or a lower layer.
const packageLayers = [
  { name: 'Hub', packages: ['hub'] },
  { name: 'Model and subsystems', packages: ['core', 'clock', 'scripts', 'update'] },
  {
    name: 'Hosts, renderers, and products',
    packages: [
      'host-nodejs',
      'construct-manager',
      'renderer-react',
      'renderer-pixi',
      'renderer-godot',
      'sample-product',
      'agent',
      'ui',
      'image-pipeline',
    ],
  },
  { name: 'Commands', packages: ['command', 'product-build', 'windows-export'] },
  { name: 'Applications', packages: ['workbench', 'workbench-app', 'pixi-page', 'three-renderers'] },
  {
    name: 'Checks and releases',
    packages: [
      'art-judge',
      'bench',
      'browser-server',
      'change-check',
      'designer-driver',
      'docs-check',
      'fake-image-service',
      'image-trial',
      'lint-rules',
      'trial-game',
    ],
  },
]

const PACKAGE_PREFIX = '@thrashplay/wishem-'
const CHECK_PACKAGE = 'docs-check'
/**
 * Each package lints with the package `LINT_PACKAGE`, so the line `Tests with` of a card leaves it out.
 */
const LINT_PACKAGE = 'lint-rules'
/** The package of the folder `VERSION_FOLDER` is for the version only, so the view leaves it out. */
const VERSION_PACKAGE = '@thrashplay/wishem'
const VERSION_FOLDER = 'workbench-archive'
const TABLE_HEADING = '## Package dependency view: Wishem'

/** Reads each package of the folder: its folder name, its name field, and its Wishem dependencies. */
const readPackages = () =>
  readdirSync(packagesFolder, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsSync(join(packagesFolder, entry.name, 'package.json')))
    .map((entry) => entry.name)
    .sort()
    .map((folder) => {
      const manifest = JSON.parse(readFileSync(join(packagesFolder, folder, 'package.json'), 'utf8'))
      const wishemNames = (record) =>
        Object.keys(record ?? {})
          .filter((name) => name.startsWith(PACKAGE_PREFIX))
          .map((name) => name.slice(PACKAGE_PREFIX.length))
      const uses = [
        ...new Set([...wishemNames(manifest.dependencies), ...wishemNames(manifest.peerDependencies)]),
      ].sort()
      const tests = wishemNames(manifest.devDependencies)
        .filter((name) => !uses.includes(name))
        .sort()
      return { folder, name: manifest.name, uses, tests, devDependencies: wishemNames(manifest.devDependencies) }
    })

/** Reads the short names of the packages in the first table after the heading of the view in `README.md`. */
const readTableRows = () => {
  const file = join(outFolder, 'README.md')
  if (!existsSync(file)) {
    return new Set()
  }
  const lines = readFileSync(file, 'utf8').split('\n')
  const start = lines.findIndex((line) => line.trim() === TABLE_HEADING)
  const rows = new Set()
  if (start === -1) {
    return rows
  }
  let inTable = false
  for (const line of lines.slice(start + 1)) {
    if (line.startsWith('|')) {
      inTable = true
      const first = /^\|\s*`([^`]+)`\s*\|/.exec(line)
      if (first) {
        rows.add(first[1])
      }
    } else if (inTable) {
      break
    }
  }
  return rows
}

/** The rank of each package of one layer: 1 plus the highest rank of the packages of the layer that it uses. */
const rankLayer = (names, byName) => {
  const rank = new Map()
  let pending = names
  while (pending.length > 0) {
    const inLayer = (name) => byName.get(name).uses.filter((use) => names.includes(use))
    const ready = pending.filter((name) => inLayer(name).every((use) => rank.has(use)))
    if (ready.length === 0) {
      return undefined
    }
    for (const name of ready) {
      rank.set(name, 1 + Math.max(0, ...inLayer(name).map((use) => rank.get(use))))
    }
    pending = pending.filter((name) => !rank.has(name))
  }
  return rank
}

/** True for the package of the folder `VERSION_FOLDER` with the name `VERSION_PACKAGE`. */
const isVersionPackage = (pkg) => pkg.folder === VERSION_FOLDER && pkg.name === VERSION_PACKAGE

/** Finds each disagreement between the packages, the layers, and the table of the packages. */
const checkPackages = (allPackages) => {
  const problems = []
  for (const pkg of allPackages) {
    if (pkg.name !== `${PACKAGE_PREFIX}${pkg.folder}` && !isVersionPackage(pkg)) {
      problems.push(`render: the folder ${pkg.folder} holds the package ${String(pkg.name)}`)
    }
  }
  const packages = allPackages.filter((pkg) => !isVersionPackage(pkg))
  const known = new Set(packages.map((pkg) => pkg.folder))
  const layerOf = new Map()
  const doubled = new Set()
  packageLayers.forEach((layer, index) => {
    for (const name of layer.packages) {
      if (!known.has(name)) {
        problems.push(`render: the layer "${layer.name}" names ${name}, which is not a package`)
      } else if (layerOf.has(name)) {
        doubled.add(name)
      } else {
        layerOf.set(name, index)
      }
    }
  })
  const rows = readTableRows()
  const checker = packages.find((pkg) => pkg.folder === CHECK_PACKAGE)
  for (const pkg of packages) {
    if (doubled.has(pkg.folder)) {
      problems.push(`render: the package ${pkg.folder} is in two layers`)
    } else if (!layerOf.has(pkg.folder)) {
      problems.push(`render: the package ${pkg.folder} has no layer`)
    }
    for (const used of pkg.uses) {
      if (layerOf.has(pkg.folder) && layerOf.has(used) && layerOf.get(used) > layerOf.get(pkg.folder)) {
        problems.push(
          `render: ${pkg.folder} (layer "${packageLayers[layerOf.get(pkg.folder)].name}") uses ${used} (layer "${packageLayers[layerOf.get(used)].name}"), which is a higher layer`,
        )
      }
    }
    if (!rows.has(pkg.folder)) {
      problems.push(`render: the table of the packages has no row for ${pkg.folder}`)
    }
    if (checker !== undefined && pkg !== checker && !checker.devDependencies.includes(pkg.folder)) {
      problems.push(`render: ${pkg.folder} is not a development dependency of ${CHECK_PACKAGE}`)
    }
  }
  const byName = new Map(packages.map((pkg) => [pkg.folder, pkg]))
  packageLayers.forEach((layer, index) => {
    const members = packages.filter((pkg) => layerOf.get(pkg.folder) === index).map((pkg) => pkg.folder)
    if (rankLayer(members, byName) === undefined) {
      problems.push(`render: the packages of the layer "${layer.name}" use one another in a cycle`)
    }
  })
  return { problems, layerOf }
}

/** The lines of a card below its name: the packages that it tests with. */
const cardLines = (pkg, packages) => {
  const inner = GRID.cardW - 2 * CARD_PAD
  const shown = pkg.tests.filter((name) => name !== LINT_PACKAGE)
  if (shown.length === 0) {
    return []
  }
  const others = packages.filter((other) => other !== pkg)
  const all = others.every((other) => pkg.tests.includes(other.folder))
  return wrap(all ? 'Tests with: each other package' : `Tests with: ${shown.join(', ')}`, inner, CARD_LINES_MAX)
}

/** The lines of the label of a layer band. */
const bandLabel = (layerIndex) =>
  wrap(`Layer ${String(layerIndex + 1)}: ${packageLayers[layerIndex].name}`, LABEL.w - 6, LABEL_LINES_MAX)

// ---------------------------------------------------------------------------
// Package dependency view: the grid, the ports, the lanes, the tracks, and the checks of the routes
// ---------------------------------------------------------------------------

const colX = (column) => BAND.x + GRID.left + column * (GRID.cardW + GRID.gutter)

/** The rows of the cards from the highest to the lowest: one row for each chunk of three packages of one rank. */
const arrangeRows = (packages, layerOf) => {
  const byName = new Map(packages.map((pkg) => [pkg.folder, pkg]))
  const column = new Map()
  const rows = []
  packageLayers.forEach((layer, index) => {
    const members = packages.filter((pkg) => layerOf.get(pkg.folder) === index).map((pkg) => pkg.folder)
    const rank = rankLayer(members, byName)
    for (let level = 1; level <= Math.max(0, ...rank.values()); level++) {
      const mean = (name) => {
        const used = byName
          .get(name)
          .uses.map((other) => column.get(other))
          .filter((value) => value !== undefined)
        return used.length === 0 ? 1 : used.reduce((sum, value) => sum + value, 0) / used.length
      }
      const group = members
        .filter((name) => rank.get(name) === level)
        .sort((a, b) => mean(a) - mean(b) || a.localeCompare(b))
      for (let start = 0; start < group.length; start += GRID.columns) {
        const free = Array.from({ length: GRID.columns }, (_, value) => value)
        for (const name of group.slice(start, start + GRID.columns)) {
          const target = mean(name)
          free.sort((a, b) => Math.abs(a - target) - Math.abs(b - target) || a - b)
          column.set(name, free.shift())
        }
        rows.push({ layer: index, names: group.slice(start, start + GRID.columns) })
      }
    }
  })
  return { rows: rows.reverse(), column }
}

// The two ends of a route. A route goes from the first (above) to the second (below).
const arrowEnds = (edge) => [edge.from, edge.to]

const cardRects = (cards) => cards

/** The box of the label of a band, with a margin. */
const labelBox = (item) => ({
  x: item.x + LABEL.x - 3,
  y: item.y + LABEL.top - 14,
  w: LABEL.w + 6,
  h: item.labelLines.length * LABEL.line + 6,
})

const hitsBox = ([[ax, ay], [bx, by]], box, margin = 0.5) =>
  Math.min(ax, bx) < box.x + box.w - margin &&
  Math.max(ax, bx) > box.x + margin &&
  Math.min(ay, by) < box.y + box.h - margin &&
  Math.max(ay, by) > box.y + margin

const segmentsOf = (points) => points.slice(1).map((point, index) => [points[index], point])

const near = (a, b) => Math.abs(a - b) < 0.5
const overlap = (a1, a2, b1, b2) =>
  Math.min(Math.max(a1, a2), Math.max(b1, b2)) - Math.max(Math.min(a1, a2), Math.min(b1, b2)) > 0.5

/** True when two straight segments lie on one line and overlap. */
const shareLine = ([[ax, ay], [bx, by]], [[cx, cy], [dx, dy]]) => {
  if (near(ay, by) && near(cy, dy) && near(ay, cy)) {
    return overlap(ax, bx, cx, dx)
  }
  if (near(ax, bx) && near(cx, dx) && near(ax, cx)) {
    return overlap(ay, by, cy, dy)
  }
  return false
}

/** Fails the run when a card is not inside the band that holds its top edge. */
const checkCards = (cards, bands) => {
  for (const card of cards) {
    const item = bands.find((entry) => card.y >= entry.y && card.y < entry.y + entry.h)
    if (card.x < item.x || card.x + card.w > item.x + item.w || card.y + card.h > item.y + item.h) {
      throw new Error(`The card ${card.name} is outside the band of the layer "${item.layerName}"`)
    }
  }
}

/** Fails the run when a route goes up, crosses a card or a label, or shares a line with another route. */
const checkRoutes = (routes, cards, bands) => {
  for (const route of routes) {
    const name = `${route.edge.from} -> ${route.edge.to}`
    const { points } = route
    if (points[points.length - 1][1] <= points[0][1]) {
      throw new Error(`The arrow ${name} does not go down`)
    }
    for (const segment of segmentsOf(points)) {
      for (const card of cardRects(cards)) {
        if (hitsBox(segment, card)) {
          throw new Error(`The arrow ${name} crosses the card ${card.name}`)
        }
      }
      for (const item of bands) {
        if (hitsBox(segment, labelBox(item), 0)) {
          throw new Error(`The arrow ${name} crosses the label of the layer "${item.layerName}"`)
        }
      }
    }
  }
  routes.forEach((first, index) => {
    for (const second of routes.slice(index + 1)) {
      if (segmentsOf(first.points).some((a) => segmentsOf(second.points).some((b) => shareLine(a, b)))) {
        throw new Error(
          `The arrows ${first.edge.from} -> ${first.edge.to} and ${second.edge.from} -> ${second.edge.to} share a line`,
        )
      }
    }
  })
}

/** True when the vertical line at `x` meets the segment, also at its end (a port that nearly equals an end is a meeting). */
const covers = (segment, x) => x > segment.min - 0.5 && x < segment.max + 0.5
const crossings = (upper, lower) => Number(covers(lower, upper.down)) + Number(covers(upper, lower.up))
const clashes = (a, b) => a.min < b.max + ROUTE.trackClear && b.min < a.max + ROUTE.trackClear

/** Selects the track of a segment: an index in `tracks`, and whether a new track goes in at that index. */
const trackIndex = (tracks, segment) => {
  let best
  const consider = (index, insert, above, below) => {
    const cost =
      above.flat().reduce((sum, other) => sum + crossings(other, segment), 0) +
      below.flat().reduce((sum, other) => sum + crossings(segment, other), 0) +
      (insert ? 0.5 : 0)
    if (best === undefined || cost < best.cost) {
      best = { cost, index, insert }
    }
  }
  tracks.forEach((track, index) => {
    if (!track.some((other) => clashes(other, segment))) {
      consider(index, false, tracks.slice(0, index), tracks.slice(index + 1))
    }
  })
  for (let index = 0; index <= tracks.length; index++) {
    consider(index, true, tracks.slice(0, index), tracks.slice(index))
  }
  return best
}

/** Puts the segments of one channel in tracks. The longest segment goes first. */
const placeTracks = (segments) => {
  const tracks = []
  const sorted = [...segments].sort((a, b) => b.max - b.min - (a.max - a.min) || a.name.localeCompare(b.name))
  for (const segment of sorted) {
    const { index, insert } = trackIndex(tracks, segment)
    if (insert) {
      tracks.splice(index, 0, [segment])
    } else if (tracks[index] === undefined) {
      tracks.push([segment])
    } else {
      tracks[index].push(segment)
    }
  }
  return tracks
}

/** The height of the space under a row that holds `count` tracks. */
const channelHeight = (count) => (count === 0 ? BAND.pad : 2 * ROUTE.channelPad + (count - 1) * ROUTE.trackGap)

/** The ports of each card: evenly spaced on the edge, in the order of the card at the other end. */
const assignPorts = (packages, routes, column) => {
  const centerX = (name) => colX(column.get(name)) + GRID.cardW / 2
  for (const pkg of packages) {
    const name = pkg.folder
    for (const [side, mine, other] of [
      ['out', 'src', 'dst'],
      ['in', 'dst', 'src'],
    ]) {
      const own = routes
        .filter((route) => route[mine] === name)
        .sort(
          (x, y) => (x.lane ?? centerX(x[other])) - (y.lane ?? centerX(y[other])) || x[other].localeCompare(y[other]),
        )
      if ((own.length + 1) * ROUTE.portGap > GRID.cardW) {
        throw new Error(`The card of ${name} has no room for ${String(own.length)} ports`)
      }
      own.forEach((route, index) => {
        route[side] =
          colX(column.get(name)) +
          (GRID.cardW * (index + 1)) / (own.length + 1) +
          (side === 'out' ? -ROUTE.stagger : ROUTE.stagger)
      })
    }
  }
  // An arrow into a row must not share a vertical line with an arrow out of the row above.
  for (const route of routes) {
    const above = routes.filter((other) => other.a === route.b - 1 && other.src !== route.dst)
    while (above.some((other) => Math.abs(other.out - route.in) < ROUTE.portClear / 2)) {
      route.in += ROUTE.portClear / 2
    }
  }
}

/** Tries one spacing of the lanes. Returns false when an arrow has no free lane. */
const tryLanes = (routes, rows, column, gap) => {
  for (const route of routes) route.lane = undefined
  const slots = []
  for (let index = 0; index < GRID.columns; index++) {
    for (let x = colX(index) + gap; x <= colX(index) + GRID.cardW - gap; x += gap) {
      slots.push({ x, column: index, used: [] })
    }
    const start = colX(index) + GRID.cardW
    const limit = index === GRID.columns - 1 ? BAND.x + BAND.w - ROUTE.edge : colX(index + 1) - gap
    for (let x = start + gap; x <= limit; x += gap) {
      slots.push({ x, column: undefined, used: [] })
    }
  }
  const occupied = rows.map((row) => new Set(row.names.map((name) => column.get(name))))
  const everyPort = routes.flatMap((route) => [route.out, route.in])
  const long = routes
    .filter((route) => route.b - route.a >= 2)
    .sort((x, y) => y.b - y.a - (x.b - x.a) || x.src.localeCompare(y.src) || x.dst.localeCompare(y.dst))
  for (const route of long) {
    const between = occupied.slice(route.a + 1, route.b)
    const free = slots
      .filter((slot) => slot.used.every(([from, to]) => to < route.a || from > route.b - 1))
      .filter((slot) => slot.column === undefined || between.every((used) => !used.has(slot.column)))
      .filter((slot) => everyPort.every((port) => Math.abs(port - slot.x) >= ROUTE.portClear))
      .sort(
        (p, q) =>
          Math.abs(p.x - route.out) +
            Math.abs(p.x - route.in) -
            (Math.abs(q.x - route.out) + Math.abs(q.x - route.in)) || p.x - q.x,
      )
    if (free.length === 0) return false
    free[0].used.push([route.a, route.b - 1])
    route.lane = free[0].x
  }
  return true
}

/** The lane of each route that passes a row: a vertical line in a gutter, in the margin, or in a free column. The spacing narrows from `ROUTE.laneGap` to `ROUTE.laneGapMin` when a graph needs more lanes. */
const assignLanes = (routes, rows, column) => {
  for (let gap = ROUTE.laneGap; gap >= ROUTE.laneGapMin; gap -= 2) {
    if (tryLanes(routes, rows, column, gap)) return
  }
  const lost = routes.find((route) => route.b - route.a >= 2 && route.lane === undefined)
  throw new Error(`The arrow ${lost?.edge.from} -> ${lost?.edge.to} has no free lane`)
}

/** The package dependency view: one band for each layer (the highest at the top), the cards, and the arrows. */
const packagesDiagram = (packages, layerOf) => {
  const { rows: ordered, column } = arrangeRows(packages, layerOf)
  const rows = ordered.map((row) => ({ ...row }))
  const rowOf = new Map(rows.flatMap((row, index) => row.names.map((name) => [name, index])))
  const lines = new Map(packages.map((pkg) => [pkg.folder, cardLines(pkg, packages)]))
  for (const row of rows) {
    row.h = Math.max(
      CARD_MIN_H,
      ...row.names.map((name) => CARD_TOP + LEAD.name + lines.get(name).length * LEAD.description + 12),
    )
  }
  const routes = packages
    .flatMap((pkg) => pkg.uses.map((use) => ({ edge: { from: pkg.folder, to: use } })))
    .map((route) => {
      const [src, dst] = arrowEnds(route.edge)
      return { ...route, src, dst, a: rowOf.get(src), b: rowOf.get(dst) }
    })
  assignPorts(packages, routes, column)
  assignLanes(routes, rows, column)
  assignPorts(packages, routes, column)
  assignLanes(routes, rows, column)

  // Tracks: each segment of a route in a channel has its own line.
  const channels = Array.from({ length: Math.max(0, rows.length - 1) }, () => [])
  for (const route of routes) {
    const add = (channel, up, down, key) => {
      if (Math.abs(up - down) >= 0.5) {
        const segment = {
          key,
          name: `${route.edge.from} -> ${route.edge.to}`,
          up,
          down,
          min: Math.min(up, down),
          max: Math.max(up, down),
        }
        channels[channel].push(segment)
        route[key] = segment
      }
    }
    if (route.b - route.a === 1) {
      add(route.a, route.out, route.in, 'first')
    } else if (route.b - route.a >= 2) {
      add(route.a, route.out, route.lane, 'first')
      add(route.b - 1, route.lane, route.in, 'last')
    }
  }
  const tracks = channels.map((segments) => placeTracks(segments))
  const trackCount = tracks.map((list, index) =>
    Math.max(list.length, routes.some((route) => route.a === index && route.b === index + 1) ? 1 : 0),
  )

  // Heights: the tracks of the channel below a row sit under that row.
  const bands = []
  const rowBottom = []
  let y = BAND.top
  let current
  rows.forEach((row, index) => {
    if (current === undefined || current.layer !== row.layer) {
      current = { layer: row.layer, y }
      bands.push(current)
      y += BAND.pad
    }
    row.y = y
    y += row.h
    rowBottom.push(y)
    const last = index === rows.length - 1
    y += last ? BAND.pad : channelHeight(trackCount[index])
    if (last || rows[index + 1].layer !== row.layer) {
      current.labelLines = bandLabel(current.layer)
      y = Math.max(y, current.y + LABEL.top + (current.labelLines.length - 1) * LABEL.line + 14)
      current.bottom = y
      y += BAND.spacing
    }
  })
  const bandItems = bands.map((entry) => ({
    kind: 'band',
    x: BAND.x,
    y: entry.y,
    w: BAND.w,
    h: entry.bottom - entry.y,
    labelLines: entry.labelLines,
    layerName: packageLayers[entry.layer].name,
  }))
  const cards = rows.flatMap((row) =>
    row.names.map((name) => ({
      kind: 'card',
      x: colX(column.get(name)),
      y: row.y,
      w: GRID.cardW,
      h: row.h,
      name,
      lines: lines.get(name),
    })),
  )

  // Routes: the points of each arrow.
  const trackY = (channel, segment) =>
    rowBottom[channel] +
    ROUTE.channelPad +
    tracks[channel].findIndex((track) => track.includes(segment)) * ROUTE.trackGap
  const items = routes.map((route) => {
    const from = [route.out, rowBottom[route.a]]
    const to = [route.in, rows[route.b].y]
    let points
    if (route.b <= route.a) {
      points = [from, to]
    } else if (route.b - route.a === 1) {
      points =
        route.first === undefined ?
          [from, [route.out, to[1]]]
        : [from, [route.out, trackY(route.a, route.first)], [route.in, trackY(route.a, route.first)], to]
    } else {
      const first = trackY(route.a, route.first)
      const last = trackY(route.b - 1, route.last)
      points = [from, [route.out, first], [route.lane, first], [route.lane, last], [route.in, last], to]
    }
    route.points = points
    return { kind: 'arrow', tone: 'uses', width: 2, points, uses: { from: route.edge.from, to: route.edge.to } }
  })
  checkCards(cards, bandItems)
  checkRoutes(routes, cards, bandItems)

  const names = packageLayers.map((layer, index) => `layer ${String(index + 1)} (${layer.name})`).join(', ')
  return {
    name: 'packages',
    title: 'Package dependency view: Wishem',
    description: `The view shows ${String(packages.length)} packages in ${String(packageLayers.length)} layers: ${names}. Layer 1 is at the bottom and layer ${String(packageLayers.length)} is at the top. Each of the ${String(routes.length)} arrows goes down from a package to a package that it uses at run time, in dependencies or peerDependencies. A package uses only packages in its own layer or in a lower layer. The line Tests with on a card names the packages that its package has only in devDependencies.`,
    width: BAND.w + 2 * BAND.x,
    height: y + LEGEND_H + 24,
    items: [
      ...bandItems,
      ...cards,
      ...items,
      {
        kind: 'legend',
        x: BAND.x,
        y,
        w: BAND.w,
        entries: [
          ['band', 'Layer'],
          ['card', 'Package'],
          ['uses', 'Uses at run time [dependencies, peerDependencies]'],
        ],
      },
    ],
  }
}

const allPackages = readPackages()
const packages = allPackages.filter((pkg) => !isVersionPackage(pkg))
const { problems, layerOf } = checkPackages(allPackages)
if (problems.length > 0) {
  for (const problem of problems) {
    console.error(problem)
  }
  process.exit(1)
}

const diagrams = [
  context,
  containers,
  dynamicChange,
  componentsPage,
  componentsWorkbenchProcess,
  packagesDiagram(packages, layerOf),
  entitiesModelFolder,
  entitiesByteStore,
  entitiesSecretStore,
  entitiesTaskFacts,
  entitiesSessionLog,
  entitiesWishTimes,
  entitiesTrialRun,
]

// ---------------------------------------------------------------------------
// Output
// ---------------------------------------------------------------------------

// Each theme has the same definitions. Only the strength of the shadow changes.
const shadowFilter = (c, theme) =>
  `<filter id="shadow" x="-10%" y="-10%" width="120%" height="130%"><feDropShadow dx="0" dy="1" stdDeviation="2" flood-color="${c.night}" flood-opacity="${theme === 'light' ? '0.12' : '0.5'}"/></filter>`

const renderDiagram = (diagram, theme, tokens) => {
  const c = buildColors(tokens, theme)
  const { width, height } = diagram
  chips.length = 0
  const body = order
    .flatMap((kind) => diagram.items.filter((item) => item.kind === kind))
    .map((item) => layers[item.kind](c, item))
    .join('\n')
  checkChips(width, height)
  const title = text(c, {
    x: 24,
    y: 36,
    line: diagram.title,
    size: SIZE.title,
    weight: 600,
    maxWidth: width - 48,
  })
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${String(width)} ${String(height)}" width="${String(width)}" height="${String(height)}" role="img" aria-labelledby="title desc">`,
    `<title id="title">${escapeXml(diagram.title)}</title>`,
    `<desc id="desc">${escapeXml(diagram.description)}</desc>`,
    `<defs>${shadowFilter(c, theme)}</defs>`,
    `<rect width="${String(width)}" height="${String(height)}" fill="${c.ground}"/>`,
    title,
    body,
    '</svg>',
    '',
  ].join('\n')
}

const tokens = readTokens()

// Render every file first, so that a failed check writes no file.
const files = diagrams.flatMap((diagram) =>
  ['light', 'dark'].map((theme) => ({
    file: join(outFolder, `${diagram.name}-${theme}.svg`),
    content: renderDiagram(diagram, theme, tokens),
  })),
)

if (options.check) {
  const stale = files.filter(({ file, content }) => !existsSync(file) || readFileSync(file, 'utf8') !== content)
  if (stale.length === 0) {
    console.log('render: each file is current')
  } else {
    for (const { file } of stale) {
      console.log(`render: ${basename(file)} is out of date`)
    }
    console.log('render: run node nodejs/wishem/docs/architecture/render.mjs')
    process.exitCode = 1
  }
} else {
  for (const { file, content } of files) {
    writeFileSync(file, content)
    console.log(`wrote ${file}`)
  }
}

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { hexToRgb, writePng } from '@thrashplay/wishem-art-judge'
import { afterEach } from 'vitest'
import { checkRequest } from './check.js'
import type { CheckResult, RuleSpec } from './types.js'

/**
 * The letters of the made-up pictures. `.` is clear.
 */
export const COLORS: Record<string, string> = {
  o: '#222222',
  t: '#00a0a0',
  m: '#80ffd0',
  r: '#cc2222',
  v: '#7030a0',
  V: '#401060',
  l: '#c090e0',
  a: '#f0a000',
  g: '#ffd040',
  w: '#ffffff',
  b: '#3050f0',
}

export const PALETTE = Object.values(COLORS)

/**
 * A piece: rows of letters, or the bytes of a file.
 */
export type Piece = readonly string[] | Uint8Array

export const png = (rows: readonly string[], alpha: Record<string, number> = {}): Uint8Array => {
  const width = rows[0]?.length ?? 0
  const data = new Uint8Array(width * rows.length * 4)
  rows.forEach((row, y) => {
    for (let x = 0; x < width; x++) {
      const letter = row[x] ?? '.'
      if (letter === '.') {
        continue
      }
      data.set([...hexToRgb(COLORS[letter] ?? '#000000'), alpha[letter] ?? 255], (y * width + x) * 4)
    }
  })
  return writePng({ width, height: rows.length, data })
}

const folders: string[] = []

/**
 * Removes the folders of the tests that ran. Call it once in a test file.
 */
export const useWorlds = () => {
  afterEach(() => {
    for (const folder of folders.splice(0)) {
      rmSync(folder, { recursive: true, force: true })
    }
  })
}

const write = (folder: string, pieces: Record<string, Piece | null>) => {
  mkdirSync(folder)
  for (const [name, piece] of Object.entries(pieces)) {
    if (piece === null) {
      continue
    }
    writeFileSync(join(folder, `${name}.png`), piece instanceof Uint8Array ? piece : png(piece))
  }
}

export interface World {
  start: Record<string, Piece>
  before: Record<string, Piece>
  after: Record<string, Piece | null>
}

/**
 * Writes the three folders of a world and checks a request. A piece of `before` or `after` that the world
 * leaves out is the piece of `start`, or of `before`. A piece that is `null` in `after` has no file.
 */
export const run = (world: World, rules: RuleSpec[]): CheckResult => {
  const root = mkdtempSync(join(tmpdir(), 'change-check-'))
  folders.push(root)
  const before = { ...world.start, ...world.before }
  const after = { ...before, ...world.after }
  write(join(root, 'start'), world.start)
  write(join(root, 'before'), before)
  write(join(root, 'after'), after)
  return checkRequest({
    startDir: join(root, 'start'),
    beforeDir: join(root, 'before'),
    afterDir: join(root, 'after'),
    request: { rules },
  })
}

import { isHexColour } from '@thrashplay/wishem-art-judge'
import { CheckFault } from './pixels.js'
import type { Box, RuleSpec } from './types.js'

const PIECE_NAME = /^[A-Za-z0-9_-]+$/

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)

/**
 * Reads the values of one rule. Each wrong or missing value is a `CheckFault` with a message.
 */
export class Spec {
  constructor(private readonly raw: RuleSpec) {}

  private fault(field: string, wanted: string): CheckFault {
    return new CheckFault(`the request has a wrong value: ${this.raw.rule} needs "${field}" as ${wanted}`)
  }

  piece(field = 'piece'): string {
    const value = this.raw[field]
    if (typeof value !== 'string' || !PIECE_NAME.test(value)) {
      throw this.fault(field, 'a piece name')
    }
    return value
  }

  optionalPiece(field: string): string | undefined {
    return this.raw[field] === undefined ? undefined : this.piece(field)
  }

  oneOf<T extends string>(field: string, allowed: readonly T[]): T {
    const value = this.raw[field]
    const found = allowed.find((item) => item === value)
    if (found === undefined) {
      throw this.fault(field, `one of ${allowed.join(', ')}`)
    }
    return found
  }

  number(field: string, fallback?: number): number {
    const value = this.raw[field]
    if (value === undefined && fallback !== undefined) {
      return fallback
    }
    if (!isNumber(value)) {
      throw this.fault(field, 'a number')
    }
    return value
  }

  /**
   * A number from 0 up.
   */
  share(field: string, fallback?: number): number {
    const value = this.number(field, fallback)
    if (value < 0) {
      throw this.fault(field, 'a number from 0 up')
    }
    return value
  }

  colors(field: string): string[] {
    const value = this.raw[field]
    if (!Array.isArray(value) || value.length === 0 || !value.every(isHexColour)) {
      throw this.fault(field, 'a list of #rrggbb colors')
    }
    return value.map((color) => color.toLowerCase())
  }

  color(field: string): string {
    const value = this.raw[field]
    if (!isHexColour(value)) {
      throw this.fault(field, 'a #rrggbb color')
    }
    return value.toLowerCase()
  }

  /**
   * One #rrggbb color, or a list of them.
   */
  colorOrColors(field: string): string[] {
    const value = this.raw[field]
    if (typeof value === 'string') {
      return [this.color(field)]
    }
    if (!Array.isArray(value) || value.length === 0 || !value.every(isHexColour)) {
      throw this.fault(field, 'a #rrggbb color or a list of #rrggbb colors')
    }
    return value.map((color) => color.toLowerCase())
  }

  boxes(field: string): Box[] {
    return this.boxList(this.raw[field], field)
  }

  parts(field: string): Box[][] {
    const value = this.raw[field]
    if (!Array.isArray(value) || value.length === 0) {
      throw this.fault(field, 'a list of parts, each with "areas"')
    }
    return value.map((part: unknown) => {
      if (!isRecord(part)) {
        throw this.fault(field, 'a list of parts, each with "areas"')
      }
      return this.boxList(part.areas, `${field}.areas`)
    })
  }

  pieces(field: string): string[] | undefined {
    const value = this.raw[field]
    if (value === undefined) {
      return undefined
    }
    if (!Array.isArray(value) || !value.every((item) => typeof item === 'string' && PIECE_NAME.test(item))) {
      throw this.fault(field, 'a list of piece names')
    }
    return value as string[]
  }

  private boxList(value: unknown, field: string): Box[] {
    const wanted = 'a list of boxes {x, y, w, h}'
    if (!Array.isArray(value) || value.length === 0) {
      throw this.fault(field, wanted)
    }
    return value.map((item: unknown) => {
      if (!isRecord(item) || !isNumber(item.x) || !isNumber(item.y) || !isNumber(item.w) || !isNumber(item.h)) {
        throw this.fault(field, wanted)
      }
      return { x: item.x, y: item.y, w: item.w, h: item.h }
    })
  }
}

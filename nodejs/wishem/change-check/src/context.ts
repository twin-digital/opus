import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { InputError, readPng } from '@thrashplay/wishem-art-judge'
import type { Image } from '@thrashplay/wishem-art-judge'
import { CheckFault } from './pixels.js'
import type { CheckInput } from './types.js'

export type State = 'start' | 'before' | 'after'

/**
 * The folders of one check, and a reader of the pieces in them.
 */
export class Context {
  constructor(
    private readonly input: CheckInput,
    readonly named: string[],
  ) {}

  folder(state: State): string {
    return (
      state === 'start' ? this.input.startDir
      : state === 'before' ? this.input.beforeDir
      : this.input.afterDir
    )
  }

  file(state: State, name: string): string {
    return join(this.folder(state), `${name}.png`)
  }

  /**
   * The names of the pieces in the folder of a state.
   */
  names(state: State): string[] {
    try {
      return readdirSync(this.folder(state))
        .filter((file) => file.endsWith('.png'))
        .map((file) => file.slice(0, -4))
        .sort()
    } catch {
      throw new CheckFault(`the ${state} folder cannot be read`)
    }
  }

  has(state: State, name: string): boolean {
    return existsSync(this.file(state, name))
  }

  bytes(state: State, name: string): Uint8Array {
    if (!this.has(state, name)) {
      throw new CheckFault(`the piece ${name} is missing in the ${state} folder`)
    }
    return readFileSync(this.file(state, name))
  }

  piece(state: State, name: string): Image {
    try {
      return readPng(this.bytes(state, name))
    } catch (error) {
      if (error instanceof InputError) {
        throw new CheckFault(`the piece ${name} in the ${state} folder is not a PNG file`)
      }
      throw error
    }
  }

  /**
   * The same piece before and after the request. The two have the same size, or the check stops.
   */
  pair(name: string): { before: Image; after: Image } {
    const before = this.piece('before', name)
    const after = this.piece('after', name)
    if (before.width !== after.width || before.height !== after.height) {
      throw new CheckFault(
        `the piece ${name} has the size ${after.width} x ${after.height}, it had ${before.width} x ${before.height}`,
      )
    }
    return { before, after }
  }
}

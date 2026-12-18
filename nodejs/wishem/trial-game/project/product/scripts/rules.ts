import type { ComponentInfo, Lookups, PropValue } from '@thrashplay/wishem-scripts'

// The numbers of the game, in pixels of the stage. One tick is 50 milliseconds.

export const STAGE = { width: 608, height: 688 }

/**
 * The band at the top of the stage that shows the score and the lives.
 */
export const TOP = 40

export const TYPES = {
  playerShot: 'ct_33549fc7-ff22-490b-81e0-566c7391646d',
  enemyShot: 'ct_ee892835-6d1f-4992-8967-21f6156c0df4',
  player: 'ct_2446af1e-9c0e-46f2-8f24-88876ccef03c',
  formation: 'ct_a9cbf527-17c9-4701-80b6-f7cb66aa5846',
  enemy: 'ct_6318fd9b-3942-432b-8840-7118bad3c32c',
  shieldBlock: 'ct_769bf195-d6f1-4b83-8a4a-572c095bf941',
  explosion: 'ct_9c7f48ec-c67a-45af-8af2-1c22fb73bb6b',
  game: 'ct_54497e35-ed03-4346-8d53-a363dbd5f8ee',
}

export const PLAYER = { width: 64, height: 64, speed: 10, minX: 20, maxX: 524, startX: 272 }
export const PLAYER_SHOT = { width: 6, height: 20, speed: 20 }
export const ENEMY_SHOT = { width: 10, height: 20, speed: 10, chance: 0.015 }
export const ENEMY = { width: 64, height: 64, spacing: 76 }
export const BLOCK = { width: 20, height: 20, hits: 3 }
export const FORMATION = { startX: 44, startY: 64, step: 4, drop: 20, minX: 8, maxX: 600 }

/**
 * The ticks that the explosion shows, and the ticks of each of its four frames.
 */
export const EXPLOSION_TICKS = 8
export const EXPLOSION_FRAME_TICKS = 2

export interface Box {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

export type Props = Readonly<Record<string, PropValue>>

export const text = (value: unknown): string => (typeof value === 'string' ? value : '')

export const num = (value: unknown, fallback = 0): number => (typeof value === 'number' ? value : fallback)

export const overlaps = (a: Box, b: Box): boolean =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height

export const boxOf = (props: Props, size: { readonly width: number; readonly height: number }): Box => ({
  x: num(props.x),
  y: num(props.y),
  width: size.width,
  height: size.height,
})

/**
 * The enabled components of one type, in the order of the entities.
 */
export const componentsOf = (lookups: Pick<Lookups, 'entitiesWith'>, type: string): ComponentInfo[] =>
  lookups
    .entitiesWith(type)
    .filter((entity) => entity.enabled)
    .flatMap((entity) => entity.components.filter((component) => component.componentType === type && component.enabled))

/**
 * The props of the first component of one type.
 */
export const propsOf = (lookups: Pick<Lookups, 'entitiesWith'>, type: string): Props =>
  componentsOf(lookups, type).at(0)?.props ?? {}

/**
 * False after the game ends. Then no script changes a value.
 */
export const playing = (lookups: Pick<Lookups, 'entitiesWith'>): boolean =>
  propsOf(lookups, TYPES.game).state !== 'over'

/**
 * The enemies that are not removed.
 */
export const aliveEnemies = (lookups: Pick<Lookups, 'entitiesWith'>): ComponentInfo[] =>
  componentsOf(lookups, TYPES.enemy).filter((enemy) => enemy.props?.alive === true)

/**
 * The ID of the first component of the types that is not removed and that the box touches.
 */
export const targetOf = (
  lookups: Pick<Lookups, 'entitiesWith'>,
  box: Box,
  targets: readonly { readonly type: string; readonly width: number; readonly height: number }[],
): string | undefined => {
  for (const target of targets) {
    const hit = componentsOf(lookups, target.type).find(
      ({ props }) => props?.alive === true && overlaps(box, boxOf(props, target)),
    )
    if (hit !== undefined) {
      return hit.id
    }
  }
  return undefined
}

/**
 * The ticks between two steps of the formation. A later wave steps faster.
 */
export const stepTicks = (wave: number): number => Math.max(2, 10 - 2 * wave)

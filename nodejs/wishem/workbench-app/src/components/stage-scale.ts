export interface Size {
  width: number
  height: number
}

const MIN_SCALE = 0.5

/**
 * The factor of the picture on the stage: it fits both sides of the free room, never above 1 and never below 0.5. A
 * size that is not known gives 1.
 */
export const stageScale = (free: Size, picture: Size): number => {
  if (![free.width, free.height, picture.width, picture.height].every((length) => length > 0)) {
    return 1
  }
  return Math.max(MIN_SCALE, Math.min(1, free.width / picture.width, free.height / picture.height))
}

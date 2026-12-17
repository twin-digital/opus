export const LAYOUT_KEY = 'wishem.workbench.layout'

/**
 * The width of the run area in pixels when the layout holds no `panelWidth`.
 */
export const RUN_AREA_DEFAULT = 672

const DOCK_HEIGHT_MIN = 256
const DOCK_HEIGHT_SHARE = 0.7
const PANEL_WIDTH_MIN = 320
const MAIN_RESERVE = 360

/**
 * One open image tab.
 */
export interface OpenImage {
  asset: string
  /**
   * The component ID of the selected stage. No value: the row Result.
   */
  stage?: string
}

/**
 * The layout of the page. One record in the local storage of the browser.
 * A size that is not set has no field.
 */
export interface PageLayout {
  version: 1
  /**
   * Pixels. No value: the maximum height `--dock-max-height`.
   */
  dockHeight?: number
  dockFolded: boolean
  /**
   * The width of the left column in pixels. No value: the run area is 672 pixels wide.
   */
  panelWidth?: number
  largerStage: boolean
  /**
   * The toggle `Selection outline` is not pressed: the stage shows no outline. A record with no field gives `false`.
   */
  hideOutline: boolean
  /**
   * The selected tab of the tab list `Workbench`: `game`, `packages`, `settings`, an entity ID, or an asset ID.
   */
  tab?: string
  /**
   * The open image tabs, in their order. No value: no open image.
   */
  images?: readonly OpenImage[]
}

export const DEFAULT_LAYOUT: PageLayout = {
  version: 1,
  dockFolded: false,
  largerStage: false,
  hideOutline: false,
}

const isSize = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value > 0

const flag = (value: unknown): boolean => value === true

const isText = (value: unknown): value is string => typeof value === 'string' && value !== ''

/**
 * The correct entries of the value, with the first entry of each asset.
 */
const imagesOf = (value: unknown): OpenImage[] => {
  const found = new Map<string, OpenImage>()
  for (const entry of Array.isArray(value) ? (value as unknown[]) : []) {
    const { asset, stage } = (typeof entry === 'object' && entry !== null ? entry : {}) as Record<string, unknown>
    if (isText(asset) && !found.has(asset)) {
      found.set(asset, { asset, ...(isText(stage) ? { stage } : {}) })
    }
  }
  return [...found.values()]
}

/**
 * Reads the layout. Never throws: a missing storage, a record that is not correct, or a version other than 1
 * gives the default layout, and a field of the wrong type gives the default of that field.
 */
export const readLayout = (storage: Pick<Storage, 'getItem'> | undefined): PageLayout => {
  let record: unknown
  try {
    const text = storage?.getItem(LAYOUT_KEY)
    record = typeof text === 'string' ? JSON.parse(text) : undefined
  } catch {
    return { ...DEFAULT_LAYOUT }
  }
  if (typeof record !== 'object' || record === null || Array.isArray(record)) {
    return { ...DEFAULT_LAYOUT }
  }
  const fields = record as Record<string, unknown>
  if (fields.version !== 1) {
    return { ...DEFAULT_LAYOUT }
  }
  const images = imagesOf(fields.images)
  return {
    version: 1,
    ...(isSize(fields.dockHeight) ? { dockHeight: fields.dockHeight } : {}),
    dockFolded: flag(fields.dockFolded),
    ...(isSize(fields.panelWidth) ? { panelWidth: fields.panelWidth } : {}),
    largerStage: flag(fields.largerStage),
    hideOutline: flag(fields.hideOutline),
    ...(isText(fields.tab) ? { tab: fields.tab } : {}),
    ...(images.length > 0 ? { images } : {}),
  }
}

/**
 * Writes the full record. Never throws: the layout stays in memory when the storage refuses.
 */
export const writeLayout = (storage: Pick<Storage, 'setItem'> | undefined, layout: PageLayout): void => {
  try {
    storage?.setItem(LAYOUT_KEY, JSON.stringify(layout))
  } catch {
    // The storage refuses (quota, security).
  }
}

/**
 * The dock height in the range 256 pixels to 70 percent of the window height. The least value wins.
 */
export const clampDockHeight = (height: number, windowHeight: number): number =>
  Math.max(DOCK_HEIGHT_MIN, Math.min(height, Math.floor(DOCK_HEIGHT_SHARE * windowHeight)))

/**
 * The width of the left column in the range 320 pixels to the main width less 360 pixels. The least value wins.
 */
export const clampPanelWidth = (width: number, mainWidth: number): number =>
  Math.max(PANEL_WIDTH_MIN, Math.min(width, mainWidth - MAIN_RESERVE))

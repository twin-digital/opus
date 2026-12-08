/**
 * The endings of the files that a view imports as assets.
 */
export const ASSET_ENDINGS: readonly string[] = [
  '.css',
  '.svg',
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.webp',
  '.avif',
  '.woff',
  '.woff2',
]

/**
 * True when the path ends with the ending of an asset.
 */
export const isAssetPath = (path: string): boolean => ASSET_ENDINGS.some((ending) => path.endsWith(ending))

/**
 * The ambient file of a view: a module for each ending of an asset, with a default export of type `string`. A style
 * module (`.module.css`) has the type `Readonly<Record<string, string>>`. It comes first, because the first pattern
 * that fits wins.
 */
export const AMBIENT_VIEW = [
  "declare module '*.module.css' {",
  '  const classes: Readonly<Record<string, string>>',
  '  export default classes',
  '}',
  ...ASSET_ENDINGS.flatMap((ending) => [
    `declare module '*${ending}' {`,
    '  const url: string',
    '  export default url',
    '}',
  ]),
  '',
].join('\n')

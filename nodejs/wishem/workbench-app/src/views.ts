import { collectViews } from '@thrashplay/wishem-renderer-react'

/**
 * The text of each code file of the stages folder of the image pipeline, by its name, for `stageTypesOf`.
 */
export const stageFiles: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(
    import.meta.glob<string>(['../../image-pipeline/stages/*.{ts,json}', '!../../image-pipeline/stages/*.test.ts'], {
      eager: true,
      query: '?raw',
      import: 'default',
    }),
  ).map(([path, text]) => [path.slice(path.lastIndexOf('/') + 1), text]),
)

/**
 * Collects the sidecars and the view files of the `views` folder. Throws a `ViewCollectionError` when a sidecar is not correct.
 */
export const collectAppViews = () =>
  collectViews(
    import.meta.glob('./views/*.view.json', { eager: true }),
    import.meta.glob(['./views/*.tsx', '!./views/*.test.tsx'], { eager: true }),
  )

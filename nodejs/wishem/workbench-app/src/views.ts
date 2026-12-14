import { collectViews } from '@thrashplay/wishem-renderer-react'

/*
 * The package of the image pipeline is `image-pipeline` in the repository and `wishem-image-pipeline` in a workbench
 * archive. A pattern of the other layout matches no file.
 */

/**
 * The text of each code file of the stages folder of the image pipeline, by its name, for `stageTypesOf`.
 */
export const stageFiles: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(
    import.meta.glob<string>(
      [
        '../../image-pipeline/stages/*.{ts,json}',
        '../../wishem-image-pipeline/stages/*.{ts,json}',
        '!../../image-pipeline/stages/*.test.ts',
        '!../../wishem-image-pipeline/stages/*.test.ts',
      ],
      { eager: true, query: '?raw', import: 'default' },
    ),
  ).map(([path, text]) => [path.slice(path.lastIndexOf('/') + 1), text]),
)

/**
 * Collects the sidecars and the view files of the `views` folder and of the stage types of Wishem. Throws a
 * `ViewCollectionError` when a sidecar is not correct.
 */
export const collectAppViews = () =>
  collectViews(
    {
      ...import.meta.glob('./views/*.view.json', { eager: true }),
      ...import.meta.glob(
        ['../../image-pipeline/stages/views/*.view.json', '../../wishem-image-pipeline/stages/views/*.view.json'],
        { eager: true },
      ),
    },
    {
      ...import.meta.glob(['./views/*.tsx', '!./views/*.test.tsx'], { eager: true }),
      ...import.meta.glob(
        [
          '../../image-pipeline/stages/views/*.tsx',
          '../../wishem-image-pipeline/stages/views/*.tsx',
          '!../../image-pipeline/stages/views/*.test.tsx',
          '!../../wishem-image-pipeline/stages/views/*.test.tsx',
        ],
        { eager: true },
      ),
    },
  )

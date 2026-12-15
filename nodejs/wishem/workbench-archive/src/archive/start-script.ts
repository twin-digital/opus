import { build } from 'vite'

/**
 * Builds `scripts/start.js` in `outDir` from `scripts/start.ts` of the workbench application.
 * Builds `stage-scope.js` next to it from `src/components/stage-scope.ts`, for the Vite config of an installed workbench.
 * The file holds its relative imports. Each package import stays an import.
 */
export const buildStartScript = async (appFolder: string, outDir: string): Promise<void> => {
  await build({
    root: appFolder,
    configFile: false,
    logLevel: 'warn',
    ssr: { external: true },
    build: {
      ssr: 'scripts/start.ts',
      outDir,
      emptyOutDir: false,
      target: 'node26',
      minify: false,
      copyPublicDir: false,
      rollupOptions: { output: { format: 'es', entryFileNames: 'start.js' } },
    },
  })
  await build({
    root: appFolder,
    configFile: false,
    logLevel: 'warn',
    ssr: { external: true },
    build: {
      ssr: 'src/components/stage-scope.ts',
      outDir,
      emptyOutDir: false,
      target: 'node26',
      minify: false,
      copyPublicDir: false,
      rollupOptions: { output: { format: 'es', entryFileNames: 'stage-scope.js' } },
    },
  })
}

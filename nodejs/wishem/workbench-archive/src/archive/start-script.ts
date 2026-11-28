import { build } from 'vite'

/**
 * Builds `scripts/start.js` in `outDir` from `scripts/start.ts` of the workbench application.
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
      target: 'node24',
      minify: false,
      copyPublicDir: false,
      rollupOptions: { output: { format: 'es', entryFileNames: 'start.js' } },
    },
  })
}

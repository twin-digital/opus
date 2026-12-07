// WISHEM_VITE_CACHE_DIR sets the cache folder of Vite. Tests set it. Vite uses its default folder when it is not set.
export default process.env.WISHEM_VITE_CACHE_DIR === undefined ? {} : { cacheDir: process.env.WISHEM_VITE_CACHE_DIR }

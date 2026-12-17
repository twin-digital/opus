import { fileURLToPath } from 'node:url'

/**
 * The absolute path of `project-guide/PROJECT-GUIDE.md`, the guide that `wishem new` copies into a new project.
 */
export const PROJECT_GUIDE_FILE: string = fileURLToPath(new URL('../project-guide/PROJECT-GUIDE.md', import.meta.url))

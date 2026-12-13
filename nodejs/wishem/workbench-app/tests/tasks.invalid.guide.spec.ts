/**
 * Step 8 of "The test guide" of the change 951-task-status: a file of facts that is not valid.
 * Limits (see `tasks-support.ts`): the sum of the waits is 142 s, with the changes of the tab; the timeout of the test is 300 s.
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import {
  C,
  expect,
  factsFile,
  factsOf,
  factWritten,
  generate,
  inspect,
  INVALID_LINE,
  LINE_MS,
  open,
  setField,
  status,
  QUICK_MS,
  TEST_MS,
  test,
} from './tasks-support.js'

test.use({ actionTimeout: QUICK_MS })

test('step 8: the workbench ignores the file, and the next result writes it again', async ({ page, tasks }) => {
  test.setTimeout(TEST_MS)
  const { url } = await tasks.startService()
  await mkdir(dirname(factsFile(tasks.folder)), { recursive: true })
  await writeFile(factsFile(tasks.folder), '{')
  const server = await tasks.start()
  await expect.poll(() => server.lines(), { timeout: LINE_MS }).toContain(INVALID_LINE)

  await open(page)
  await expect(status(page)).toHaveText('Idle')

  await inspect(page, 'Workbench (tools)', 'Generator')
  await setField(page, 'Generator', 'service', url)
  await generate(page)
  await factWritten(tasks.folder)
  expect(Object.keys(factsOf(tasks.folder) ?? {})).toEqual([C])
})

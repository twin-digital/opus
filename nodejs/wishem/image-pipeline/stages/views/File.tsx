import type { ViewTools } from '@thrashplay/wishem-renderer-react'
import { Button } from '@thrashplay/wishem-ui'
import { useRef, useState } from 'react'

/**
 * The texts of the answers of the import route that are not a success.
 */
const TEXTS: Readonly<Record<number, string>> = {
  415: 'The file is not a PNG, JPEG, or WebP image, or the image is too large.',
  413: 'The file has more than 32 MiB.',
  400: 'The file name cannot be used.',
  408: 'The upload took too long. Try again.',
  429: 'The workbench imports other files. Try again.',
  503: 'The workbench does not run. Start it, and try again.',
}
const GENERAL = 'The workbench did not import the file.'
const ENDED = 'The connection to the workbench ended. Try again.'

interface Props {
  file: string | undefined
  wishem: ViewTools<{ file: string }>
}

/**
 * Keeps the file in the workbench byte storage. Gives its hash, or the text of the failure.
 */
const upload = async (file: File): Promise<{ hash: string } | { text: string }> => {
  try {
    const response = await fetch(`/import?store=workbench&name=${encodeURIComponent(file.name.toWellFormed())}`, {
      method: 'POST',
      headers: { 'Content-Type': file.type },
      body: file,
    })
    if (response.status !== 200) {
      return { text: TEXTS[response.status] ?? GENERAL }
    }
    const body = (await response.json().catch(() => null)) as { hash?: unknown } | null
    return typeof body?.hash === 'string' && /^sha256-[0-9a-f]{64}$/.test(body.hash) ?
        { hash: body.hash }
      : { text: GENERAL }
  } catch {
    return { text: ENDED }
  }
}

/**
 * The view of the stage type File: the picture of `file` and the button that chooses a new file.
 */
const FileView = ({ file, wishem }: Props) => {
  const input = useRef<HTMLInputElement>(null)
  const running = useRef(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string>()
  const address = wishem.bytesUrl(file)

  const take = async (chosen: File) => {
    running.current = true
    setBusy(true)
    setProblem(undefined)
    const result = await upload(chosen)
    if ('text' in result) {
      setProblem(result.text)
    } else {
      const outcome = await wishem.setField('file', result.hash)
      if (!outcome.ok) {
        setProblem(`The file is not set. ${outcome.problems[0]?.message ?? ''}`.trim())
      }
    }
    running.current = false
    setBusy(false)
  }

  return (
    <div className='grid justify-items-start gap-2'>
      {address === undefined ?
        <p className='text-small text-fg-muted'>No file.</p>
      : <img
          src={address}
          alt='The file of the stage'
          className='max-h-64 max-w-full border border-line object-contain [image-rendering:pixelated]'
        />
      }
      <input
        ref={input}
        type='file'
        accept='image/png,image/jpeg,image/webp'
        hidden
        onChange={(event) => {
          const chosen = event.currentTarget.files?.[0]
          // The same file can be chosen again.
          event.currentTarget.value = ''
          if (chosen && !running.current) {
            void take(chosen)
          }
        }}
      />
      <Button loading={busy} onClick={() => input.current?.click()}>
        Choose a file...
      </Button>
      {problem !== undefined && (
        <p role='alert' className='text-small text-danger-text'>
          {problem}
        </p>
      )}
    </div>
  )
}

export default FileView

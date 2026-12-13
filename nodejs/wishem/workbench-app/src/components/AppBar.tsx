import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Button, MenuButton, Spinner, type MenuButtonItem } from '@thrashplay/wishem-ui'

export type RenameOutcome = { saved: true } | { saved: false; reason: string }

export type ResetOutcome = { reset: true } | { reset: false; reason: string }

const FAILED = 'The workbench failed to apply the change.'

type Phase = 'read' | 'edit' | 'saving' | 'not-saved'

export interface AppBarProps {
  /**
   * The identity of the application. Drawn in lowercase.
   */
  title: string
  /**
   * With no value, the title is a heading and not a control.
   */
  onRename?: (title: string) => Promise<RenameOutcome>
  /**
   * With no value, the bar has no button `Reset title`.
   */
  onResetTitle?: () => Promise<ResetOutcome>
  /**
   * The first state of the button `Reset title`, for the style guide.
   */
  initialReset?: { state: 'saving' } | { state: 'not-reset'; reason: string }
  /**
   * The first state, for the style guide and the tests.
   */
  initial?: { state: 'edit' | 'saving' | 'not-saved'; draft: string; reason?: string }
  /**
   * The name of the project folder. The bar shows it after the title.
   */
  project?: string
  /**
   * The state of the build. `folder` is for `done`, `lines` is for `failed`.
   */
  build?: { state: 'idle' | 'running' | 'done' | 'failed'; folder?: string; lines?: readonly string[] }
  /**
   * With a value, the bar has the menu button `Project` with the item `Build`.
   */
  onBuild?: () => void
  /**
   * The state of the export of a Windows application. `step` is for `running`, `file` is for `done`, `lines` is for
   * `failed`.
   */
  exportState?: {
    state: 'idle' | 'running' | 'done' | 'failed'
    step?: 'build' | 'electron' | 'zip'
    file?: string
    lines?: readonly string[]
  }
  /**
   * With a value, the menu `Project` has the item `Export to Windows`.
   */
  onExport?: () => void
  /**
   * The address of the file of a done export. With a value, the line of a done export has the link `Download`.
   */
  exportHref?: string
  /**
   * With a value, the menu has the link item `Guide`.
   */
  guideHref?: string
  /**
   * Holds the menu open, for the style guide.
   */
  menuOpen?: boolean
}

const STEP_TEXT = {
  build: 'Building the game',
  electron: 'Getting Electron',
  zip: 'Writing the zip',
}

const markClass = 'flex items-center gap-2'
const markLabelClass = 'font-mono text-label font-medium uppercase'

const titleClass = 'min-w-0 truncate font-display text-xl font-extrabold tracking-[-0.02em]'

/**
 * The bar at the top of the workbench. It shows the title, with a full stop in the maker color.
 */
export const AppBar = ({
  title,
  onRename,
  onResetTitle,
  initialReset,
  initial,
  project,
  build,
  onBuild,
  exportState,
  onExport,
  exportHref,
  guideHref,
  menuOpen,
}: AppBarProps) => {
  const [phase, setPhase] = useState<Phase>(initial?.state ?? 'read')
  const [draft, setDraft] = useState(initial?.draft ?? '')
  const [reason, setReason] = useState(initial?.reason ?? '')
  // The phase as a ref, so that a handler sees a change before the next render.
  const phaseRef = useRef<Phase>(phase)
  const mounted = useRef(true)
  const [resetting, setResetting] = useState(initialReset?.state === 'saving')
  const [resetLine, setResetLine] = useState<string | undefined>(
    initialReset?.state === 'not-reset' ? `The title is not reset. ${initialReset.reason}` : undefined,
  )
  const resettingRef = useRef(initialReset?.state === 'saving')
  const focusField = useRef(false)
  const focusButton = useRef(false)
  const buttonRef = useRef<HTMLButtonElement>(null)

  const go = (next: Phase) => {
    phaseRef.current = next
    setPhase(next)
  }

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  useEffect(() => {
    if (phase === 'read' && focusButton.current) {
      focusButton.current = false
      buttonRef.current?.focus()
    }
  }, [phase])

  const fieldRef = (input: HTMLInputElement | null) => {
    if (input && focusField.current) {
      focusField.current = false
      input.focus()
      input.select()
    }
  }

  const close = (refocus: boolean) => {
    focusButton.current = refocus
    go('read')
  }

  const open = () => {
    focusField.current = true
    setDraft(title)
    setReason('')
    setResetLine(undefined)
    go('edit')
  }

  const resetTitle = () => {
    if (!onResetTitle || resettingRef.current) {
      return
    }
    resettingRef.current = true
    setResetting(true)
    setResetLine(undefined)
    const finish = (line?: string) => {
      resettingRef.current = false
      if (mounted.current) {
        setResetting(false)
        setResetLine(line)
      }
    }
    let sent: Promise<ResetOutcome>
    try {
      sent = onResetTitle()
    } catch (error) {
      console.error(error)
      finish(`The title is not reset. ${FAILED}`)
      return
    }
    void sent.then(
      (outcome) => {
        finish(outcome.reset ? undefined : `The title is not reset. ${outcome.reason}`)
      },
      (error: unknown) => {
        console.error(error)
        finish(`The title is not reset. ${FAILED}`)
      },
    )
  }

  const running = build?.state === 'running'
  const exporting = exportState?.state === 'running'
  const hasMenu = onBuild !== undefined || onExport !== undefined
  const projectName = project !== undefined && (
    <>
      <span aria-hidden='true' className='shrink-0 text-on-night opacity-60'>
        /
      </span>
      <span title={project} className='min-w-0 truncate font-mono text-ui'>
        {project}
      </span>
    </>
  )
  const menuItems: MenuButtonItem[] = [
    ...(onBuild === undefined ? [] : [{ id: 'build', label: 'Build', disabled: running }]),
    ...(onExport === undefined ? [] : [{ id: 'export', label: 'Export to Windows', disabled: exporting }]),
    ...(guideHref === undefined ? [] : [{ id: 'guide', label: 'Guide', href: guideHref }]),
  ]
  const projectControl = hasMenu && (
    <span className='ml-auto flex shrink-0 items-center gap-3'>
      {running && (
        <span role='status' className={`${markClass} ${markLabelClass}`}>
          <Spinner />
          Building
        </span>
      )}
      {exporting && (
        <span role='status' className={markClass}>
          <Spinner />
          <span className={markLabelClass}>Exporting</span>
          {exportState.step !== undefined && (
            <span className='text-label max-sm:sr-only'>{STEP_TEXT[exportState.step]}</span>
          )}
        </span>
      )}
      <MenuButton
        label='Project'
        items={menuItems}
        open={menuOpen}
        onSelect={(id) => {
          if (id === 'build') {
            onBuild?.()
          } else if (id === 'export') {
            onExport?.()
          }
        }}
        variant='night'
      />
    </span>
  )
  const buildLine =
    build?.state === 'done' ?
      <p role='status' className='bg-ground px-4 py-2 text-ui text-fg'>
        Built: {build.folder}
      </p>
    : build?.state === 'failed' ?
      <div role='alert' className='bg-ground px-4 py-2 text-ui text-danger-text'>
        <p>The build failed.</p>
        <pre className='font-mono text-label whitespace-pre-wrap'>{(build.lines ?? []).join('\n')}</pre>
      </div>
    : undefined
  const exportLine =
    exportState?.state === 'done' ?
      <p role='status' className='bg-ground px-4 py-2 text-ui text-fg'>
        Exported: <span className='break-all'>{exportState.file}</span>{' '}
        {exportHref !== undefined && (
          <a
            href={exportHref}
            download
            className='ml-2 rounded-sm text-ui underline focus-visible:outline-2 focus-visible:outline-accent'
          >
            Download
          </a>
        )}
      </p>
    : exportState?.state === 'failed' ?
      <div role='alert' className='bg-ground px-4 py-2 text-ui text-danger-text'>
        <p>The export failed.</p>
        <pre className='font-mono text-label break-words whitespace-pre-wrap'>
          {(exportState.lines ?? []).join('\n')}
        </pre>
      </div>
    : undefined
  const resetButton = onResetTitle && (
    <span className={`${hasMenu ? '' : 'ml-auto '}shrink-0`}>
      <Button variant='night' loading={resetting} onClick={resetTitle}>
        Reset title
      </Button>
    </span>
  )
  const resetAlert = resetLine !== undefined && (
    <p role='alert' className='bg-ground px-4 py-2 text-ui text-danger-text'>
      {resetLine}
    </p>
  )

  const commit = (refocus: boolean) => {
    if (!onRename || (phaseRef.current !== 'edit' && phaseRef.current !== 'not-saved')) {
      return
    }
    const text = draft.trim()
    if (text === '' || text === title) {
      close(refocus)
      return
    }
    setReason('')
    go('saving')
    const fail = (error: unknown) => {
      console.error(error)
      if (mounted.current) {
        setReason(FAILED)
        go('not-saved')
      }
    }
    let sent: Promise<RenameOutcome>
    try {
      sent = onRename(text)
    } catch (error) {
      fail(error)
      return
    }
    void sent.then((outcome) => {
      if (!mounted.current) {
        return
      }
      if (outcome.saved) {
        close(true)
      } else {
        setReason(outcome.reason)
        go('not-saved')
      }
    }, fail)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
      event.preventDefault()
      commit(true)
    } else if (event.key === 'Escape' && phaseRef.current !== 'saving') {
      event.preventDefault()
      close(true)
    }
  }

  const onBlur = () => {
    if (phaseRef.current === 'edit') {
      commit(false)
    }
  }

  if (!onRename || phase === 'read') {
    return (
      <>
        <header className='flex h-12 items-center gap-3 border-b border-line bg-night px-4 text-on-night'>
          <h1 className={`${titleClass} lowercase`}>
            {onRename ?
              <button
                ref={buttonRef}
                type='button'
                title='Change the title'
                onClick={open}
                className='max-w-full cursor-text truncate rounded-sm align-bottom lowercase focus-visible:outline-2 focus-visible:outline-accent'
              >
                {title}
                <span aria-hidden='true' className='text-maker'>
                  .
                </span>
              </button>
            : <>
                {title}
                <span aria-hidden='true' className='text-maker'>
                  .
                </span>
              </>
            }
          </h1>
          {projectName}
          {projectControl}
          {resetButton}
        </header>
        {resetAlert}
        {buildLine}
        {exportLine}
      </>
    )
  }

  return (
    <>
      <header className='flex h-12 items-center gap-3 border-b border-line bg-night px-4 text-on-night'>
        <input
          ref={fieldRef}
          type='text'
          aria-label='Title'
          value={draft}
          readOnly={phase === 'saving'}
          aria-busy={phase === 'saving' ? true : undefined}
          onChange={(event) => {
            setDraft(event.target.value)
          }}
          onKeyDown={onKeyDown}
          onBlur={onBlur}
          className={`${titleClass} h-9 flex-1 rounded-sm border border-control-border bg-night px-2 text-on-night caret-maker focus-visible:outline-2 focus-visible:outline-accent`}
        />
        {phase === 'saving' && <span className='font-mono text-label font-medium text-on-night uppercase'>Saving</span>}
        {projectControl}
        {resetButton}
      </header>
      {resetAlert}
      {buildLine}
      {exportLine}
      {phase === 'not-saved' && (
        <p role='alert' className='bg-ground px-4 py-2 text-ui text-danger-text'>
          The title is not saved. {reason}
        </p>
      )}
    </>
  )
}

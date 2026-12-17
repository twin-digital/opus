import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands'
import { javascript } from '@codemirror/lang-javascript'
import { bracketMatching, HighlightStyle, indentOnInput, syntaxHighlighting } from '@codemirror/language'
import { lintGutter, setDiagnostics, type Diagnostic } from '@codemirror/lint'
import { Annotation, EditorState, StateEffect, StateField, type Extension } from '@codemirror/state'
import { Decoration, drawSelection, EditorView, keymap, lineNumbers, type DecorationSet } from '@codemirror/view'
import { tags } from '@lezer/highlight'
import type { CodeProblem } from '@thrashplay/wishem-agent'
import type { ProblemSeverity } from '@thrashplay/wishem-core'
import { useEffect, useRef } from 'react'

export interface CodeEditorProps {
  path: string
  state: EditorState
  onChange: (state: EditorState) => void
  onSave: () => void
  problems?: readonly CodeProblem[]
  markedLine?: { line: number; severity: ProblemSeverity }
  /**
   * A value moves the focus into the editor, then the editor calls `onFocused`.
   */
  focusKey?: number
  onFocused?: () => void
}

interface LineMark {
  readonly pos: number
  readonly className: string
}

const setLineMarks = StateEffect.define<readonly LineMark[]>()
const fromProps = Annotation.define<boolean>()

const lineMarks = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update: (marks, transaction) => {
    let next = marks.map(transaction.changes)
    for (const effect of transaction.effects) {
      if (effect.is(setLineMarks)) {
        next = Decoration.set(
          effect.value.map((mark) => Decoration.line({ class: mark.className }).range(mark.pos)),
          true,
        )
      }
    }
    return next
  },
  provide: (field) => EditorView.decorations.from(field),
})

const saveHandlers = new WeakMap<EditorView, () => void>()

const theme = EditorView.theme({
  '&': {
    color: 'var(--color-fg)',
    backgroundColor: 'var(--color-ground)',
    fontFamily: 'var(--font-mono)',
    fontSize: '0.875rem',
    height: '100%',
    minHeight: 'calc(15 * 1.4 * 0.875rem + 1rem)',
  },
  '&.cm-focused': { outline: '2px solid var(--color-accent)', outlineOffset: '-2px' },
  '.cm-scroller': { fontFamily: 'var(--font-mono)', overflow: 'auto' },
  '.cm-content': { caretColor: 'var(--color-fg)' },
  '.cm-cursor': { borderLeftColor: 'var(--color-fg)' },
  '.cm-gutters': {
    color: 'var(--color-fg-muted)',
    backgroundColor: 'var(--color-ground)',
    borderRight: '1px solid var(--color-line)',
  },
  '.cm-selectionBackground': { backgroundColor: 'var(--color-line)' },
  '&.cm-focused .cm-selectionBackground': { backgroundColor: 'var(--color-line)' },
  '.cm-matchingBracket': { outline: '1px solid var(--color-fg-muted)' },
  '.cm-line': { borderInlineStart: '2px solid transparent' },
  '.cm-problem-error': { borderInlineStartColor: 'var(--color-danger-text)' },
  '.cm-problem-warning': { borderInlineStartColor: 'var(--color-warning-text)' },
  '.cm-marked-line': { backgroundColor: 'var(--color-surface)' },
  '.cm-marked-line-error': { borderInlineStartColor: 'var(--color-danger-text)' },
  '.cm-marked-line-warning': { borderInlineStartColor: 'var(--color-warning-text)' },
  '.cm-marked-line-message': { borderInlineStartColor: 'var(--color-info-text)' },
  '.cm-lintRange-error': {
    backgroundImage: 'none',
    textDecoration: 'underline wavy var(--color-danger-text)',
  },
  '.cm-lintRange-warning': {
    backgroundImage: 'none',
    textDecoration: 'underline wavy var(--color-warning-text)',
  },
  '.cm-tooltip': {
    color: 'var(--color-fg)',
    backgroundColor: 'var(--color-surface)',
    border: '1px solid var(--color-line)',
  },
  '.cm-diagnostic-error': { borderLeft: '5px solid var(--color-danger-text)' },
  '.cm-diagnostic-warning': { borderLeft: '5px solid var(--color-warning-text)' },
  '.cm-diagnostic-info': { borderLeft: '5px solid var(--color-info-text)' },
  '.cm-diagnostic-hint': { borderLeft: '5px solid var(--color-fg-muted)' },
  '.cm-lintRange-info': { backgroundImage: 'none', textDecoration: 'underline wavy var(--color-info-text)' },
  '.cm-lintRange-hint': { backgroundImage: 'none', textDecoration: 'underline wavy var(--color-fg-muted)' },
  '.cm-lintRange-active': { backgroundColor: 'var(--color-line)' },
  '.cm-lintPoint:after': { borderBottomColor: 'var(--color-danger-text)' },
  '.cm-lintPoint-warning:after': { borderBottomColor: 'var(--color-warning-text)' },
  '.cm-lintPoint-info:after': { borderBottomColor: 'var(--color-info-text)' },
  '.cm-lintPoint-hint:after': { borderBottomColor: 'var(--color-fg-muted)' },
  '.cm-lint-marker': {
    content: '""',
    borderRadius: '50%',
    border: '1px solid var(--color-line)',
  },
  '.cm-lint-marker-error': { content: '""', backgroundColor: 'var(--color-danger-text)' },
  '.cm-lint-marker-warning': { content: '""', backgroundColor: 'var(--color-warning-text)' },
  '.cm-lint-marker-info': { content: '""', backgroundColor: 'var(--color-info-text)' },
  '.cm-lint-marker-hint': { content: '""', backgroundColor: 'var(--color-fg-muted)' },
})

const highlight = HighlightStyle.define([
  { tag: [tags.keyword, tags.modifier, tags.controlKeyword], color: 'var(--color-accent-text)' },
  { tag: [tags.string, tags.special(tags.string)], color: 'var(--color-spirit-text)' },
  { tag: [tags.number, tags.bool, tags.null, tags.atom], color: 'var(--color-info-text)' },
  { tag: [tags.comment, tags.lineComment, tags.blockComment], color: 'var(--color-fg-muted)' },
])

const runSave = (view: EditorView): boolean => {
  saveHandlers.get(view)?.()
  return true
}

/**
 * Makes the state of one file: the text, its own undo, the syntax (TSX for a view), and the theme of tokens.
 */
export const createEditorState = (path: string, text: string): EditorState => {
  const extensions: Extension[] = [
    lineNumbers(),
    history(),
    drawSelection({ cursorBlinkRate: 0 }),
    indentOnInput(),
    bracketMatching(),
    syntaxHighlighting(highlight),
    javascript({ typescript: true, jsx: path.endsWith('.tsx') }),
    keymap.of([
      { key: 'Mod-s', run: runSave, preventDefault: true },
      indentWithTab,
      ...historyKeymap,
      ...defaultKeymap,
    ]),
    lintGutter(),
    lineMarks,
    theme,
    EditorView.contentAttributes.of({ 'aria-label': `Code of ${path}`, tabindex: '0' }),
  ]
  return EditorState.create({ doc: text, extensions })
}

const lineStart = (state: EditorState, line: number): number => {
  const doc = state.doc
  return doc.line(Math.min(Math.max(line, 1), doc.lines)).from
}

const toDiagnostic = (state: EditorState, problem: CodeProblem): Diagnostic => {
  const doc = state.doc
  const line = doc.line(Math.min(Math.max(problem.line ?? 1, 1), doc.lines))
  const from = Math.min(line.from + Math.max((problem.column ?? 1) - 1, 0), line.to)
  return {
    from,
    to: Math.min(from + 1, line.to) > from ? from + 1 : from,
    severity: 'error',
    message: problem.code === undefined ? problem.message : `${problem.code} ${problem.message}`,
  }
}

const applyMarks = (view: EditorView, props: Pick<CodeEditorProps, 'problems' | 'markedLine'>): void => {
  const state = view.state
  const problems = props.problems ?? []
  const marks: LineMark[] = problems.map((problem) => ({
    pos: lineStart(state, problem.line ?? 1),
    className: 'cm-problem-line cm-problem-error',
  }))
  const marked = props.markedLine
  if (marked !== undefined) {
    marks.push({
      pos: lineStart(state, marked.line),
      className: `cm-marked-line cm-marked-line-${marked.severity}`,
    })
  }
  view.dispatch({
    effects: [setLineMarks.of(marks)],
    annotations: fromProps.of(true),
  })
  view.dispatch({
    ...setDiagnostics(
      view.state,
      problems.map((problem) => toDiagnostic(view.state, problem)),
    ),
    annotations: fromProps.of(true),
  })
  if (marked !== undefined) {
    view.dispatch({
      effects: EditorView.scrollIntoView(lineStart(view.state, marked.line), { y: 'center' }),
      annotations: fromProps.of(true),
    })
  }
}

/**
 * One editor for one file. The owner gives the state (each file keeps its own undo) and gets each new state in
 * `onChange`. `Mod-s` calls `onSave` and never opens the save dialog of the browser.
 */
export const CodeEditor = ({
  path,
  state,
  onChange,
  onSave,
  problems,
  markedLine,
  focusKey,
  onFocused,
}: CodeEditorProps) => {
  const host = useRef<HTMLDivElement>(null)
  const viewRef = useRef<EditorView | null>(null)
  const lastState = useRef(state)
  const onChangeRef = useRef(onChange)
  const onSaveRef = useRef(onSave)
  const first = useRef({ problems, markedLine, state })

  onChangeRef.current = onChange
  onSaveRef.current = onSave

  useEffect(() => {
    const view = new EditorView({
      state: first.current.state,
      parent: host.current as HTMLDivElement,
      dispatchTransactions: (transactions, target) => {
        target.update(transactions)
        if (transactions.every((transaction) => transaction.annotation(fromProps) === true)) {
          return
        }
        lastState.current = target.state
        onChangeRef.current(target.state)
      },
    })
    saveHandlers.set(view, () => {
      onSaveRef.current()
    })
    viewRef.current = view
    applyMarks(view, first.current)
    return () => {
      view.destroy()
      viewRef.current = null
    }
  }, [])

  useEffect(() => {
    const view = viewRef.current
    if (view === null) {
      return
    }
    if (state !== lastState.current) {
      lastState.current = state
      view.setState(state)
    }
    applyMarks(view, { problems, markedLine })
  }, [state, problems, markedLine])

  useEffect(() => {
    if (focusKey !== undefined) {
      viewRef.current?.focus()
      onFocused?.()
    }
    // `onFocused` is read at the focus only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusKey])

  return <div ref={host} className='h-full min-h-0' data-path={path} />
}

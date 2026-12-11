import {
  manifestEntries,
  packageNameProblem,
  packagesInputs,
  PACKAGES_ID,
  rangeProblem,
  type CodePart,
  type PackageRef,
  type PackageSide,
  type PackagesPart,
} from '@thrashplay/wishem-core'
import { sendInput, type InputPort } from '@thrashplay/wishem-renderer-react'
import { packageImports } from '@thrashplay/wishem-scripts'
import { useRef, useState } from 'react'
import type { AddPackageFormValues } from '../components/AddPackageForm.js'
import { PackagesPanel } from '../components/PackagesPanel.js'
import { outcomeText } from '../outcome-text.js'
import type { PagePort } from './page-port.js'
import { usePart } from './use-part.js'

export interface PackagesToolProps {
  port: PagePort
  /**
   * With no value, each control of the panel is disabled.
   */
  input: InputPort | undefined
  folded: boolean
  onFold: (folded: boolean) => void
}

const NO_CODE: CodePart = {}
const FIRST_FORM: AddPackageFormValues = { name: '', range: 'latest', side: 'product' }

/**
 * The paths `scripts/<file>` of the code whose text imports the package, in the order of the paths.
 */
const importingScripts = (code: CodePart, name: string): string[] =>
  Object.keys(code)
    .filter((path) => path.startsWith('scripts/') && packageImports(code[path] ?? '').includes(name))
    .sort()

const hasRow = (part: PackagesPart, ref: PackageRef): boolean =>
  manifestEntries(part.files[`${ref.side}/package.json`])?.some((entry) => entry.name === ref.name) ?? false

/**
 * The tool of the Packages panel. It reads the parts `packages`, `code`, and `product-code`, sends the package
 * inputs, and keeps the state of the page only: the form, the problems of its fields, the send in flight, the outcome
 * line, the open remove check, and the remove in flight.
 */
export const PackagesTool = ({ port, input, folded, onFold }: PackagesToolProps) => {
  const part = usePart(port, PACKAGES_ID) as PackagesPart | undefined
  const code = (usePart(port, 'code') as CodePart | undefined) ?? NO_CODE
  const productCode = (usePart(port, 'product-code') as CodePart | undefined) ?? NO_CODE
  const [form, setForm] = useState(FIRST_FORM)
  const [problems, setProblems] = useState<{ name?: string; range?: string }>()
  const [sending, setSending] = useState(false)
  const [notice, setNotice] = useState<string>()
  const [open, setOpen] = useState<PackageRef>()
  const [removing, setRemoving] = useState(false)
  const busy = useRef(false)

  if (part === undefined) {
    return null
  }

  // The check closes when its row goes away.
  const check = open !== undefined && hasRow(part, open) ? open : undefined
  if (open !== undefined && check === undefined) {
    setOpen(undefined)
  }

  const guarded = async (run: () => Promise<void>) => {
    if (busy.current) {
      return
    }
    busy.current = true
    try {
      await run()
    } finally {
      busy.current = false
    }
  }

  const add = () =>
    guarded(async () => {
      const name = form.name.trim()
      const range = form.range.trim()
      const nameProblem = packageNameProblem(name)
      const problemOfRange = rangeProblem(range)
      const found = {
        ...(nameProblem !== undefined && { name: nameProblem }),
        ...(problemOfRange !== undefined && { range: problemOfRange }),
      }
      if (found.name !== undefined || found.range !== undefined) {
        setProblems(found)
        setNotice(undefined)
        return
      }
      setProblems(undefined)
      setNotice(undefined)
      setSending(true)
      const outcome = await sendInput(input, packagesInputs.add({ ...form, name, range }))
      setSending(false)
      if (outcome.ok) {
        setForm({ ...form, name: '', range: 'latest' })
      } else {
        setNotice(`Not added. ${outcomeText(outcome, 'the packages')}`)
      }
    })

  const remove = () =>
    guarded(async () => {
      if (check === undefined) {
        return
      }
      setNotice(undefined)
      setRemoving(true)
      const outcome = await sendInput(input, packagesInputs.remove({ name: check.name, side: check.side }))
      setRemoving(false)
      if (outcome.ok) {
        setOpen(undefined)
      } else {
        setNotice(`Not removed. ${outcomeText(outcome, 'the packages')}`)
      }
    })

  const install = (force: boolean) =>
    guarded(async () => {
      setNotice(undefined)
      const outcome = await sendInput(input, packagesInputs.install(force ? { force: true } : {}))
      if (!outcome.ok) {
        setNotice(`Not sent. ${outcomeText(outcome, 'the packages')}`)
      }
    })

  const side = (ref: PackageSide) => (ref === 'workbench' ? code : productCode)

  return (
    <div className='p-4'>
      <PackagesPanel
        part={part}
        folded={folded}
        onFold={onFold}
        disabled={input === undefined}
        form={form}
        onFormChange={(next) => {
          setForm(next)
          setProblems(undefined)
        }}
        sending={sending}
        problems={problems}
        notice={notice}
        check={check && { ...check, scripts: importingScripts(side(check.side), check.name) }}
        removing={removing}
        onAdd={() => {
          void add()
        }}
        onOpenCheck={(ref) => {
          setNotice(undefined)
          setOpen(ref)
        }}
        onCancelCheck={() => {
          setOpen(undefined)
        }}
        onRemove={() => {
          void remove()
        }}
        onInstall={() => {
          void install(false)
        }}
        onReinstall={() => {
          void install(true)
        }}
      />
    </div>
  )
}

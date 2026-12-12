import { useRef, useState } from 'react'
import { SettingsPanel } from '../components/SettingsPanel.js'
import { useSecrets } from './use-secrets.js'

export interface SettingsToolProps {
  folded: boolean
  onFold: (folded: boolean) => void
}

interface Replacing {
  name: string
  value: string
  saving: boolean
  error?: string
}

interface Checking {
  name: string
  removing: boolean
  error?: string
}

/**
 * The tool of the panel Settings. It reads `useSecrets()` and keeps the state of the page only: the open replace
 * form with its text, the open remove check, and the outcome line. It clears the text after each send.
 */
export const SettingsTool = ({ folded, onFold }: SettingsToolProps) => {
  const secrets = useSecrets()
  const [replacing, setReplacing] = useState<Replacing>()
  const [checking, setChecking] = useState<Checking>()
  const [notice, setNotice] = useState<string>()
  const busy = useRef(false)

  // A form or a check closes when its row goes away.
  const has = (name: string | undefined) => name !== undefined && secrets.names.includes(name)
  const form = secrets.status === 'ready' && has(replacing?.name) ? replacing : undefined
  const check = secrets.status === 'ready' && has(checking?.name) ? checking : undefined
  if (replacing !== undefined && form === undefined && secrets.status === 'ready') {
    setReplacing(undefined)
  }
  if (checking !== undefined && check === undefined && secrets.status === 'ready') {
    setChecking(undefined)
  }

  const save = async () => {
    if (form === undefined || busy.current) {
      return
    }
    busy.current = true
    const { name, value } = form
    setNotice(undefined)
    setReplacing({ name, value, saving: true })
    const outcome = await secrets.save(name, value)
    busy.current = false
    if (outcome.ok) {
      setReplacing(undefined)
      setNotice(`The key of ${name} is saved.`)
    } else {
      setReplacing({ name, value, saving: false, error: outcome.error })
    }
  }

  const confirmRemove = async () => {
    if (check === undefined || busy.current) {
      return
    }
    busy.current = true
    const { name } = check
    setNotice(undefined)
    setChecking({ name, removing: true })
    const outcome = await secrets.remove(name)
    busy.current = false
    if (outcome.ok) {
      setChecking(undefined)
    } else {
      setChecking({ name, removing: false, error: outcome.error })
    }
  }

  return (
    <div className='p-4'>
      <SettingsPanel
        folded={folded}
        onFold={onFold}
        status={secrets.status}
        {...(secrets.file !== undefined && { file: secrets.file })}
        names={secrets.names}
        {...(secrets.error !== undefined && { error: secrets.error })}
        {...(notice !== undefined && { notice })}
        {...(form !== undefined && { replacing: form })}
        {...(check !== undefined && { checking: check })}
        onReplace={(name) => {
          setNotice(undefined)
          setChecking(undefined)
          setReplacing({ name, value: '', saving: false })
        }}
        onReplaceChange={(value) => {
          setReplacing((current) => current && { name: current.name, value, saving: false })
        }}
        onReplaceSave={() => {
          void save()
        }}
        onReplaceCancel={() => {
          setReplacing(undefined)
        }}
        onRemove={(name) => {
          setNotice(undefined)
          setReplacing(undefined)
          setChecking({ name, removing: false })
        }}
        onCancelRemove={() => {
          setChecking(undefined)
        }}
        onConfirmRemove={() => {
          void confirmRemove()
        }}
      />
    </div>
  )
}

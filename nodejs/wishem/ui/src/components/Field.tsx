import { createContext, useContext, useId, useLayoutEffect, useState, type ReactNode } from 'react'

export interface FieldProps {
  label: string
  /**
   * Puts the control in the error state.
   */
  error?: string
  /**
   * One control. An `id` from the caller on the control replaces the identifier of the field, and the label then does not name the control.
   */
  children: ReactNode
}

interface FieldContextValue {
  controlId: string
  errorId: string | undefined
  setFocusOnly: (focusOnly: boolean) => void
}

const FieldContext = createContext<FieldContextValue | null>(null)

/**
 * A label above one control, and an optional error message below it.
 * The error message has the attribute `data-shown-error`, which marks an error that the page shows.
 */
export const Field = ({ label, error, children }: FieldProps) => {
  const id = useId()
  const [focusOnly, setFocusOnly] = useState(false)
  const hasError = error !== undefined && error !== ''
  const errorId = hasError ? `${id}-error` : undefined
  return (
    <FieldContext value={{ controlId: id, errorId, setFocusOnly }}>
      <div className='grid gap-1'>
        <label
          htmlFor={id}
          className='text-control font-medium'
          onClick={
            focusOnly ?
              (event) => {
                event.preventDefault()
                document.getElementById(id)?.focus()
              }
            : undefined
          }
        >
          {label}
        </label>
        {children}
        {hasError && (
          <p id={errorId} data-shown-error='' className='text-small break-words text-danger-text'>
            {error}
          </p>
        )}
      </div>
    </FieldContext>
  )
}

export interface FieldControl {
  id: string | undefined
  'aria-describedby': string | undefined
  'aria-invalid': true | undefined
}

/**
 * Merges the field of the control, if it has one, with its own `id` and `invalid`.
 * An `id` of the caller replaces the identifier of the field, and the label then does not name the control.
 */
export const useFieldControl = (own: { id?: string; invalid?: boolean; 'aria-describedby'?: string }): FieldControl => {
  const field = useContext(FieldContext)
  const describedBy = [own['aria-describedby'], field?.errorId].filter((part) => part !== undefined && part !== '')
  return {
    id: own.id ?? field?.controlId,
    'aria-describedby': describedBy.length > 0 ? describedBy.join(' ') : undefined,
    'aria-invalid': own.invalid === true || field?.errorId !== undefined ? true : undefined,
  }
}

/**
 * Makes a click on the label of the field move focus to the control and not activate it.
 * A control that opens a popup on activation calls this.
 */
export const useFocusOnlyLabel = () => {
  const setFocusOnly = useContext(FieldContext)?.setFocusOnly
  useLayoutEffect(() => {
    setFocusOnly?.(true)
    return () => {
      setFocusOnly?.(false)
    }
  }, [setFocusOnly])
}

import { useEffect, useRef, type ReactNode } from 'react'

// A menu is in the document, so the driven specimens run one after the other.
let queue: Promise<void> = Promise.resolve()

const frame = () =>
  new Promise<void>((done) =>
    requestAnimationFrame(() => {
      done()
    }),
  )

const nameOf = (button: HTMLButtonElement) => button.getAttribute('aria-label') ?? button.textContent

/**
 * The events that a driven specimen sends. They are not the input of a person.
 */
export const drivenEvents = new WeakSet<Event>()

const pointer = (element: Element) => {
  for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) {
    const event = new MouseEvent(type, { bubbles: true, cancelable: true, button: 0 })
    drivenEvents.add(event)
    element.dispatchEvent(event)
  }
}

/**
 * The steps of a driven specimen. Each step does nothing when its control is missing.
 */
export interface DriveSteps {
  press: (name: string) => Promise<void>
  type: (label: string, value: string) => Promise<void>
  choose: (label: string, option: string) => Promise<void>
}

// A step moves the focus and the scroll of the page. The page keeps both as they were before the step.
const quiet = async (root: HTMLElement, step: () => Promise<void>) => {
  const before = document.activeElement
  const { scrollX, scrollY } = window
  await step()
  const active = document.activeElement
  if (active instanceof HTMLElement && root.contains(active)) {
    if (before instanceof HTMLElement && before !== document.body && before.isConnected) {
      before.focus({ preventScroll: true })
    } else {
      active.blur()
    }
  }
  window.scrollTo(scrollX, scrollY)
}

const steps = (root: HTMLElement): DriveSteps => {
  const control = (label: string) => {
    const id = Array.from(root.querySelectorAll('label')).find((item) => item.textContent === label)?.htmlFor
    return id === undefined ? null : root.querySelector<HTMLElement>(`[id="${id}"]`)
  }
  const raw: DriveSteps = {
    press: async (name) => {
      Array.from(root.querySelectorAll('button'))
        .find((button) => nameOf(button) === name)
        ?.click()
      await frame()
    },
    type: async (label, value) => {
      const input = control(label)
      if (input instanceof HTMLInputElement) {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, value)
        input.dispatchEvent(new Event('input', { bubbles: true }))
      }
      await frame()
    },
    choose: async (label, option) => {
      const trigger = control(label)
      if (trigger === null) {
        return
      }
      const before = new Set(document.querySelectorAll('[role="listbox"]'))
      pointer(trigger)
      await frame()
      const menu = Array.from(document.querySelectorAll('[role="listbox"]')).find((entry) => !before.has(entry))
      const item = Array.from(menu?.querySelectorAll('[role="option"]') ?? []).find(
        (entry) => entry.textContent === option,
      )
      if (item !== undefined) {
        pointer(item)
      }
      await frame()
    },
  }
  return {
    press: (name) => quiet(root, () => raw.press(name)),
    type: (label, value) => quiet(root, () => raw.type(label, value)),
    choose: (label, option) => quiet(root, () => raw.choose(label, option)),
  }
}

/**
 * Draws its children and then runs the steps on them, as a person does. A specimen of a state that the component
 * holds itself uses it, for example an open form.
 */
export const Drive = ({ drive, children }: { drive: (steps: DriveSteps) => Promise<void>; children: ReactNode }) => {
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (root.current !== null) {
      const element = root.current
      queue = queue
        .then(() => drive(steps(element)))
        .catch(() => undefined)
        .then(() => {
          element.dataset.drive = 'done'
        })
    }
    // The steps run once, when the specimen mounts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return (
    <div ref={root} data-drive='running'>
      {children}
    </div>
  )
}

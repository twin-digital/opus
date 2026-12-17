import { Button, Callout } from '@thrashplay/wishem-ui'

export interface ProductModelMessageProps {
  /**
   * With no value, the button is not shown.
   */
  onShowProblems?: () => void
}

/**
 * The message of a product model on the disk that is not correct: a callout and the button `Show problems`.
 */
export const ProductModelMessage = ({ onShowProblems }: ProductModelMessageProps) => (
  <section aria-label='Product model' className='px-4 py-3'>
    <Callout variant='danger' title='The model on the disk is not correct'>
      The product is empty until its files are correct. The problems panel names each fault.
    </Callout>
    {onShowProblems && (
      <div className='mt-3'>
        <Button variant='neutral' onClick={onShowProblems}>
          Show problems
        </Button>
      </div>
    )}
  </section>
)

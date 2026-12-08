import { startProductConstruct, type ProductConstruct } from '@thrashplay/wishem-construct-manager/node'
import { fullSizeModel, moverScript } from './full-size.ts'

export interface BenchConstructOptions {
  /**
   * The length of a tick in milliseconds.
   */
  stepMs: number
  /**
   * With `false`, the clock of the construct sends no tick.
   */
  running: boolean
  /**
   * The port of the link. Default: a port that the system selects.
   */
  port?: number
}

/**
 * Starts the product construct of the model of the full size with the script `Mover`, and no bytes.
 */
export const startBenchConstruct = ({ stepMs, running, port }: BenchConstructOptions): Promise<ProductConstruct> =>
  startProductConstruct({
    id: 'bench',
    model: fullSizeModel(),
    scripts: [moverScript()],
    running,
    stepMs,
    port,
  })

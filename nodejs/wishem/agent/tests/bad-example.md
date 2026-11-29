# A topic with a type error

The block below returns a number for a prop of the type string.

```ts
import type { Script } from '@thrashplay/wishem-scripts'

interface Props {
  readonly label: string
}

const script: Script<Props> = {
  start: () => ({ label: 42 }),
}

export default script
```

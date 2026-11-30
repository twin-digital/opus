import type { ViewTools } from '@thrashplay/wishem-renderer-react'

interface Props {
  image: string | undefined
  wishem: ViewTools
}

const Portrait = ({ image }: Props) => <p>{image === undefined ? 'image no value' : `image ${image.slice(0, 15)}`}</p>

export default Portrait

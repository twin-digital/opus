import { reportUnguarded } from '@thrashplay/wishem-renderer-react'
import { createRoot } from 'react-dom/client'
import inputMapTable from 'virtual:wishem-product-input-maps'
import views from 'virtual:wishem-product-views'
import { ProductPage } from './ProductPage.js'

const linkUrl = () => `${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}/link`
const createSocket = (address: string) => new WebSocket(address)
const inputMaps = inputMapTable.maps.map(({ map }) => map)

const root = document.getElementById('root')
if (root) {
  createRoot(root, { onCaughtError: reportUnguarded }).render(
    <ProductPage url={linkUrl()} createSocket={createSocket} views={views} inputMaps={inputMaps} />,
  )
}

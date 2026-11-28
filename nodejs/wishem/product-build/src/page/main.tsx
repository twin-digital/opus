import { createRoot } from 'react-dom/client'
import views from 'virtual:wishem-product-views'
import { ProductPage } from './ProductPage.js'

const linkUrl = () => `${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}/link`
const createSocket = (address: string) => new WebSocket(address)

const root = document.getElementById('root')
if (root) {
  createRoot(root).render(<ProductPage url={linkUrl()} createSocket={createSocket} views={views} />)
}

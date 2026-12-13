// Elements as large as the window: one `fixed`, as a floating preview, and one `absolute`.
const cover = { top: 0, left: 0, width: '100vw', height: '100vh', zIndex: 2147483647 }

const Float = () => (
  <div style={{ height: 2400 }}>
    <div data-cover style={{ ...cover, position: 'fixed' }} />
    <div data-cover style={{ ...cover, position: 'absolute' }} />
  </div>
)

export default Float

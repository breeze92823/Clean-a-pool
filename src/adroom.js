// Where a Boxity banner fits without covering anything. Boxity draws banners over the game and never
// says where they landed, so the game only leaves a position open when the open window has room for
// the largest banner asked for there, plus the portal's 8 px margin and "Advertisement" label.
// Measured on bloxity.io: side banners are vertically centred, the bottom one horizontally.

const POSITIONS = ['top-left', 'top-center', 'top-right', 'middle-left', 'middle-right', 'bottom-left', 'bottom-center', 'bottom-right']
// The only places a banner is ever wanted: beside or under a window.
export const WINDOW_SLOTS = [
  { position: 'middle-left', sizes: ['160x600'] },
  { position: 'middle-right', sizes: ['160x600'] },
  { position: 'bottom-center', sizes: ['728x90', '320x100', '320x50'] },
]
const SIDE_ROOM = 8 + 160 + 8
const BOTTOM_ROOM = 8 + 100 + 20 + 8
const SIDE_HEIGHT = 600
const LABEL = 20

// Everything of the open window: the panel or screen's own blocks, and a LEAVE under it.
const WINDOW_PARTS = '.hud-modal.show > :not(.screen-root), .hud-modal.show .screen-root > *'

// Layout position, so a window still playing its pop-in (a scale transform) measures full size.
function topLeft(el) {
  let x = 0
  let y = 0
  for (let e = el; e; e = e.offsetParent) {
    x += e.offsetLeft
    y += e.offsetTop
  }
  return { x, y }
}

export const windowParts = () => [...document.querySelectorAll(WINDOW_PARTS)].filter((e) => e.offsetWidth && e.offsetHeight)

// The positions a banner may take around these window parts ([] = none, or no window).
export function openPositions(parts, W = window.innerWidth, H = window.innerHeight) {
  if (!parts.length) return []
  let left = W
  let right = 0
  let bottom = 0
  for (const el of parts) {
    const { x, y } = topLeft(el)
    left = Math.min(left, x)
    right = Math.max(right, x + el.offsetWidth)
    bottom = Math.max(bottom, y + el.offsetHeight)
  }
  const open = []
  if (left >= SIDE_ROOM) open.push('middle-left')
  // The coin pill stays up beside a window: the right banner must start below it.
  const coins = document.querySelector('.hud-currency')
  const coinsBottom = coins ? coins.getBoundingClientRect().bottom : 0
  if (W - right >= SIDE_ROOM && (H - SIDE_HEIGHT) / 2 - LABEL >= coinsBottom) open.push('middle-right')
  if (H - bottom >= BOTTOM_ROOM) open.push('bottom-center')
  return open
}

export const skipFor = (open) => POSITIONS.filter((p) => !open.includes(p))

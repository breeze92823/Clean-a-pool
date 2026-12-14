// Painted preview pictures of each pool location (canvas, no image files), used by the location
// picker cards and the card that floats above a party pad. locationArt(id) -> canvas (cached),
// locationUrl(id) -> PNG data URL.
import { mulberry32 } from '../textures.js'

const W = 384
const H = 240
const cache = new Map()

function sky(g, top, bottom) {
  const s = g.createLinearGradient(0, 0, 0, H * 0.55)
  s.addColorStop(0, top)
  s.addColorStop(1, bottom)
  g.fillStyle = s
  g.fillRect(0, 0, W, H)
}
function pool(g, x, y, w, h, deep = '#1d8fe0', light = '#7fe6ff', r = 18) {
  g.fillStyle = '#e9eef3'
  rr(g, x - 8, y - 8, w + 16, h + 16, r + 6)
  g.fill()
  const wg = g.createLinearGradient(0, y, 0, y + h)
  wg.addColorStop(0, light)
  wg.addColorStop(1, deep)
  g.fillStyle = wg
  rr(g, x, y, w, h, r)
  g.fill()
  // Ripples.
  g.strokeStyle = 'rgba(255,255,255,0.45)'
  g.lineWidth = 2
  for (let i = 0; i < 6; i++) {
    const yy = y + 10 + (i * h) / 6
    g.beginPath()
    for (let xx = x + 8; xx < x + w - 8; xx += 6) g.lineTo(xx, yy + Math.sin(xx / 9 + i) * 2)
    g.stroke()
  }
}
function rr(g, x, y, w, h, r) {
  g.beginPath()
  g.moveTo(x + r, y)
  g.arcTo(x + w, y, x + w, y + h, r)
  g.arcTo(x + w, y + h, x, y + h, r)
  g.arcTo(x, y + h, x, y, r)
  g.arcTo(x, y, x + w, y, r)
  g.closePath()
}
function trash(g, x, y, w, h, n, seed) {
  const r = mulberry32(seed)
  const cols = ['#ff5a5a', '#ffd23f', '#4fb6ff', '#7dff8a', '#c77dff', '#ff9b3d', '#ffffff']
  for (let i = 0; i < n; i++) {
    g.fillStyle = cols[i % cols.length]
    const px = x + r() * w
    const py = y + r() * h
    g.save()
    g.translate(px, py)
    g.rotate(r() * 3)
    g.fillRect(-3, -2, 6 + r() * 4, 4)
    g.restore()
  }
}
function palm(g, x, y, s = 1) {
  g.strokeStyle = '#8a5a2b'
  g.lineWidth = 6 * s
  g.beginPath()
  g.moveTo(x, y)
  g.quadraticCurveTo(x + 8 * s, y - 40 * s, x + 2 * s, y - 80 * s)
  g.stroke()
  g.fillStyle = '#2f9d4f'
  for (let i = 0; i < 6; i++) {
    g.save()
    g.translate(x + 2 * s, y - 80 * s)
    g.rotate((i / 6) * Math.PI * 2)
    g.beginPath()
    g.ellipse(22 * s, 0, 24 * s, 6 * s, 0.3, 0, Math.PI * 2)
    g.fill()
    g.restore()
  }
}
function tree(g, x, y, s = 1) {
  g.fillStyle = '#7a4a24'
  g.fillRect(x - 4 * s, y - 30 * s, 8 * s, 30 * s)
  g.fillStyle = '#3f9e3a'
  for (const [dx, dy, r] of [[0, -48, 24], [-16, -36, 18], [16, -36, 18], [0, -30, 18]]) {
    g.beginPath()
    g.arc(x + dx * s, y + dy * s, r * s, 0, Math.PI * 2)
    g.fill()
  }
  g.fillStyle = 'rgba(255,255,255,0.15)'
  g.beginPath()
  g.arc(x - 8 * s, y - 56 * s, 9 * s, 0, Math.PI * 2)
  g.fill()
}

const PAINT = {
  backyard(g) {
    sky(g, '#7fc6ff', '#e6f2ff')
    // Snowy house (the real one: blue-grey siding, snow on the roof, wreaths).
    g.fillStyle = '#9fb0c8'
    g.fillRect(30, 40, 150, 80)
    g.fillStyle = '#4c5a78'
    g.beginPath()
    g.moveTo(20, 44)
    g.lineTo(105, 6)
    g.lineTo(190, 44)
    g.fill()
    g.fillStyle = '#f8fbff'
    g.beginPath()
    g.moveTo(28, 40)
    g.lineTo(105, 6)
    g.lineTo(182, 40)
    g.lineTo(170, 36)
    g.lineTo(105, 12)
    g.lineTo(40, 36)
    g.fill()
    g.fillStyle = '#ffffff'
    for (const x of [48, 92, 136]) g.fillRect(x, 62, 26, 24)
    g.fillStyle = '#2d7a45'
    for (const x of [61, 105, 149]) {
      g.beginPath()
      g.arc(x, 52, 6, 0, Math.PI * 2)
      g.fill()
    }
    g.fillStyle = '#e9eef3'
    g.fillRect(20, 112, 170, 10)
    // Lattice fence + snowy trees.
    g.fillStyle = '#d9b07a'
    for (let x = 190; x < W; x += 12) g.fillRect(x, 70, 9, 50)
    tree(g, 240, 120, 1)
    tree(g, 340, 118, 0.9)
    g.fillStyle = '#ffffff'
    for (const [x, y] of [[240, 70], [340, 73]]) {
      g.beginPath()
      g.ellipse(x, y, 16, 6, 0, 0, Math.PI * 2)
      g.fill()
    }
    // Snowy lawn with a dirty pool full of junk.
    g.fillStyle = '#eef4fb'
    g.fillRect(0, 118, W, H)
    pool(g, 60, 140, 260, 80, '#3d9a6a', '#7fcf9a')
    trash(g, 70, 148, 240, 64, 70, 11)
    // Flamingo float.
    g.fillStyle = '#ff7ab8'
    g.beginPath()
    g.ellipse(270, 196, 22, 11, 0, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = '#5cb84a'
    g.beginPath()
    g.ellipse(270, 196, 9, 4, 0, 0, Math.PI * 2)
    g.fill()
    // Umbrellas.
    for (const x of [340, 365]) {
      g.fillStyle = '#f6e3b0'
      g.beginPath()
      g.moveTo(x - 22, 132)
      g.lineTo(x, 116)
      g.lineTo(x + 22, 132)
      g.fill()
      g.fillRect(x - 1, 132, 2, 26)
    }
  },
  bathhouse(g) {
    sky(g, '#ffd59a', '#ffeccf')
    // Arcade of arches.
    g.fillStyle = '#e8c48f'
    g.fillRect(0, 30, W, 110)
    g.fillStyle = '#7a5a3a'
    for (let i = 0; i < 6; i++) {
      const x = 14 + i * 62
      g.beginPath()
      g.moveTo(x, 140)
      g.lineTo(x, 80)
      g.arc(x + 22, 80, 22, Math.PI, 0)
      g.lineTo(x + 44, 140)
      g.fill()
    }
    g.fillStyle = '#c99a62'
    g.fillRect(0, 26, W, 10)
    palm(g, 40, 150, 0.9)
    palm(g, 340, 150, 1)
    g.fillStyle = '#d8b27a'
    g.fillRect(0, 140, W, H)
    pool(g, 40, 152, 300, 70, '#1a8f8a', '#7fe0cf', 10)
    trash(g, 50, 160, 280, 54, 40, 22)
    // Red lanterns.
    g.fillStyle = '#e8362e'
    for (const x of [80, 190, 300]) {
      g.beginPath()
      g.arc(x, 50, 7, 0, Math.PI * 2)
      g.fill()
    }
  },
  championship(g) {
    sky(g, '#9fd2ff', '#d8ecff')
    // Glass roof hall.
    g.fillStyle = '#4c6c8f'
    g.fillRect(0, 20, W, 100)
    g.fillStyle = '#a8d6ff'
    for (let x = 6; x < W; x += 34) g.fillRect(x, 26, 28, 60)
    g.fillStyle = '#2b3f5a'
    g.fillRect(0, 86, W, 34)
    // Stands.
    g.fillStyle = '#e4e8ee'
    for (let i = 0; i < 4; i++) g.fillRect(0, 92 + i * 7, W, 3)
    g.fillStyle = '#cfd6df'
    g.fillRect(0, 120, W, H)
    pool(g, 20, 132, 344, 92, '#1356b8', '#5fb4ff', 6)
    // Lane ropes.
    for (let i = 1; i < 6; i++) {
      const y = 132 + (92 / 6) * i
      for (let x = 24; x < 360; x += 10) {
        g.fillStyle = x % 20 ? '#ff4a4a' : '#ffffff'
        g.fillRect(x, y - 2, 8, 4)
      }
    }
    // Moss / algae patches.
    g.fillStyle = 'rgba(70,140,60,0.55)'
    const r = mulberry32(33)
    for (let i = 0; i < 18; i++) {
      g.beginPath()
      g.ellipse(30 + r() * 320, 140 + r() * 78, 8 + r() * 14, 4 + r() * 6, r(), 0, Math.PI * 2)
      g.fill()
    }
  },
  aquapark(g) {
    sky(g, '#6fd2ff', '#ffe0f2')
    // Slides.
    const slide = (c, x, w) => {
      g.strokeStyle = c
      g.lineWidth = w
      g.lineCap = 'round'
      g.beginPath()
      g.moveTo(x, 20)
      g.bezierCurveTo(x + 80, 40, x - 40, 90, x + 60, 140)
      g.stroke()
    }
    g.fillStyle = '#ffd23f'
    g.fillRect(40, 20, 40, 120)
    slide('#ff5a7a', 70, 14)
    slide('#3fc4ff', 170, 14)
    slide('#7dff8a', 250, 12)
    palm(g, 360, 150, 0.8)
    g.fillStyle = '#f2e3c4'
    g.fillRect(0, 140, W, H)
    pool(g, 30, 150, 324, 76, '#1d6fe0', '#6fe8ff', 30)
    trash(g, 40, 158, 300, 60, 50, 44)
    // Rings.
    for (const [x, y, c] of [[120, 186, '#ff7ab8'], [230, 200, '#ffd23f']]) {
      g.strokeStyle = c
      g.lineWidth = 7
      g.beginPath()
      g.ellipse(x, y, 16, 7, 0, 0, Math.PI * 2)
      g.stroke()
    }
  },
}

// --- Newer pool types --------------------------------------------------------------
function leafShape(g, x, y, r, a, c) {
  g.save()
  g.translate(x, y)
  g.rotate(a)
  g.fillStyle = c
  g.beginPath()
  g.ellipse(0, 0, r, r * 0.55, 0, 0, Math.PI * 2)
  g.fill()
  g.restore()
}
Object.assign(PAINT, {
  kiddie(g) {
    sky(g, '#8fd8ff', '#fff2c4')
    // Yellow bungalow with a coral roof.
    g.fillStyle = '#ffe28a'
    g.fillRect(170, 64, 150, 48)
    g.fillStyle = '#ff6f5e'
    g.beginPath()
    g.moveTo(160, 66)
    g.lineTo(245, 34)
    g.lineTo(330, 66)
    g.fill()
    g.fillStyle = '#4fb6ff'
    g.fillRect(234, 80, 22, 32)
    g.fillStyle = '#ff8ac2'
    for (const x of [188, 284]) g.fillRect(x, 76, 22, 18)
    g.fillStyle = '#7ccf5a'
    g.fillRect(0, 110, W, H)
    // Slide + sandbox.
    g.fillStyle = '#ff5a8a'
    g.fillRect(40, 60, 10, 70)
    g.fillStyle = '#ffd23f'
    g.beginPath()
    g.moveTo(50, 62)
    g.quadraticCurveTo(110, 70, 120, 130)
    g.lineTo(104, 132)
    g.quadraticCurveTo(96, 84, 50, 78)
    g.fill()
    pool(g, 130, 140, 160, 70, '#4aa36a', '#8fdca0', 34)
    trash(g, 140, 150, 140, 50, 30, 21)
    // Rubber ducks.
    for (const [x, y] of [[180, 170], [240, 186]]) {
      g.fillStyle = '#ffd23f'
      g.beginPath()
      g.ellipse(x, y, 12, 8, 0, 0, Math.PI * 2)
      g.arc(x + 8, y - 8, 6, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = '#ff8a2e'
      g.fillRect(x + 13, y - 9, 6, 3)
    }
    tree(g, 330, 118, 0.9)
  },
  hottub(g) {
    sky(g, '#2c2a5e', '#ff9a6a')
    // City skyline at dusk.
    g.fillStyle = '#1e2148'
    for (const [x, w, h] of [[0, 40, 70], [44, 30, 100], [80, 50, 60], [300, 40, 90], [344, 40, 70]]) g.fillRect(x, 120 - h, w, h)
    g.fillStyle = '#ffd86a'
    for (let i = 0; i < 26; i++) g.fillRect(6 + ((i * 53) % 370), 60 + ((i * 29) % 50), 4, 5)
    // Rooftop deck.
    g.fillStyle = '#8a5a3a'
    g.fillRect(0, 120, W, H)
    g.fillStyle = '#7a4c30'
    for (let x = 0; x < W; x += 24) g.fillRect(x, 120, 2, H)
    pool(g, 110, 136, 160, 90, '#5a7a3a', '#9ac07a', 45)
    trash(g, 125, 150, 130, 60, 22, 31)
    // Steam.
    g.strokeStyle = 'rgba(255,255,255,0.5)'
    g.lineWidth = 5
    for (const x of [150, 190, 230]) {
      g.beginPath()
      g.moveTo(x, 130)
      g.bezierCurveTo(x - 14, 112, x + 14, 100, x, 84)
      g.stroke()
    }
  },
  hotel(g) {
    sky(g, '#6ec2ff', '#ffeab8')
    // Tall hotel with balconies.
    g.fillStyle = '#f3e1b8'
    g.fillRect(90, 6, 200, 110)
    g.fillStyle = '#2a9ec9'
    for (let y = 16; y < 108; y += 18) for (let x = 102; x < 280; x += 24) g.fillRect(x, y, 14, 10)
    g.fillStyle = '#c9a24a'
    g.fillRect(170, 92, 40, 24)
    palm(g, 40, 126, 0.9)
    palm(g, 350, 126, 0.9)
    g.fillStyle = '#e8dcc4'
    g.fillRect(0, 116, W, H)
    pool(g, 30, 140, 324, 84, '#3f8e7a', '#86d0b0', 10)
    trash(g, 40, 148, 300, 70, 70, 41)
    // Sun loungers.
    g.fillStyle = '#ffffff'
    for (const x of [60, 130, 250, 320]) g.fillRect(x, 124, 36, 8)
  },
  olympic(g) {
    sky(g, '#9ad2ff', '#e8f4ff')
    // Stands.
    g.fillStyle = '#3a4a6a'
    g.fillRect(0, 40, W, 80)
    const cols = ['#ff5a5a', '#ffd23f', '#4fb6ff', '#7dff8a', '#ffffff']
    for (let i = 0; i < 160; i++) {
      g.fillStyle = cols[i % 5]
      g.fillRect((i * 37) % W, 48 + ((i * 13) % 64), 5, 5)
    }
    g.fillStyle = '#dfe6ee'
    g.fillRect(0, 118, W, H)
    pool(g, 14, 130, 356, 100, '#2f7a8a', '#6ac0c8', 4)
    // Lane ropes.
    for (let i = 1; i < 6; i++) {
      for (let x = 20; x < 364; x += 10) {
        g.fillStyle = x % 20 ? '#ff4a4a' : '#ffffff'
        g.fillRect(x, 130 + i * 16.6, 8, 3)
      }
    }
    trash(g, 24, 140, 336, 80, 80, 51)
  },
  manor(g) {
    sky(g, '#1a1630', '#4a3a5a')
    // Moon + dead tree + crooked manor.
    g.fillStyle = '#f4f0c8'
    g.beginPath()
    g.arc(320, 40, 22, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = '#2a2438'
    g.fillRect(40, 30, 140, 90)
    g.beginPath()
    g.moveTo(30, 34)
    g.lineTo(110, -4)
    g.lineTo(190, 34)
    g.fill()
    g.fillStyle = '#ffd25a'
    g.fillRect(70, 56, 16, 20)
    g.fillStyle = '#3a3448'
    g.fillRect(130, 56, 16, 20)
    g.strokeStyle = '#2a2020'
    g.lineWidth = 6
    g.beginPath()
    g.moveTo(260, 120)
    g.lineTo(262, 60)
    g.lineTo(240, 36)
    g.moveTo(262, 74)
    g.lineTo(290, 50)
    g.stroke()
    g.fillStyle = '#3a4a2e'
    g.fillRect(0, 118, W, H)
    pool(g, 50, 140, 280, 82, '#2a3a1e', '#4a5a2e', 12)
    trash(g, 60, 148, 260, 66, 60, 61)
    // Bats.
    g.fillStyle = '#0e0a18'
    for (const [x, y] of [[230, 30], [270, 18], [200, 50]]) {
      g.beginPath()
      g.moveTo(x - 12, y)
      g.quadraticCurveTo(x - 6, y - 8, x, y)
      g.quadraticCurveTo(x + 6, y - 8, x + 12, y)
      g.quadraticCurveTo(x, y + 6, x - 12, y)
      g.fill()
    }
  },
  frozen(g) {
    sky(g, '#bfe4ff', '#f4fbff')
    // Snowy pines.
    for (const x of [30, 70, 320, 360]) {
      g.fillStyle = '#2f6a5a'
      g.beginPath()
      g.moveTo(x - 22, 118)
      g.lineTo(x, 50)
      g.lineTo(x + 22, 118)
      g.fill()
      g.fillStyle = '#ffffff'
      g.beginPath()
      g.moveTo(x - 10, 78)
      g.lineTo(x, 50)
      g.lineTo(x + 10, 78)
      g.fill()
    }
    // Log cabin with a snowy roof and lit windows.
    g.fillStyle = '#7a4a2a'
    g.fillRect(120, 66, 144, 52)
    g.fillStyle = '#5d3b20'
    for (let y = 70; y < 118; y += 8) g.fillRect(120, y, 144, 2)
    g.fillStyle = '#3a4a3a'
    g.beginPath()
    g.moveTo(110, 70)
    g.lineTo(192, 34)
    g.lineTo(274, 70)
    g.fill()
    g.fillStyle = '#ffffff'
    g.beginPath()
    g.moveTo(116, 66)
    g.lineTo(192, 34)
    g.lineTo(268, 66)
    g.lineTo(256, 62)
    g.lineTo(192, 40)
    g.lineTo(128, 62)
    g.fill()
    g.fillStyle = '#ffd98a'
    for (const x of [136, 226]) g.fillRect(x, 82, 22, 18)
    g.fillStyle = '#5d3b20'
    g.fillRect(182, 88, 20, 30)
    g.fillStyle = '#f4f8ff'
    g.fillRect(0, 116, W, H)
    pool(g, 70, 138, 244, 84, '#6aa0b8', '#d4f0ff', 30)
    // Ice cracks.
    g.strokeStyle = 'rgba(255,255,255,0.8)'
    g.lineWidth = 2
    for (let i = 0; i < 8; i++) {
      g.beginPath()
      g.moveTo(90 + i * 28, 145)
      g.lineTo(100 + i * 26, 180)
      g.lineTo(84 + i * 29, 214)
      g.stroke()
    }
    trash(g, 80, 148, 224, 64, 30, 71)
  },
  autumn(g) {
    sky(g, '#ffd29a', '#ffefd8')
    for (const [x, c] of [[40, '#d9531e'], [110, '#e8b62a'], [300, '#c23a1c'], [360, '#e8892a']]) {
      g.fillStyle = '#6a3a1a'
      g.fillRect(x - 4, 70, 8, 50)
      g.fillStyle = c
      g.beginPath()
      g.arc(x, 64, 30, 0, Math.PI * 2)
      g.fill()
    }
    // Red farmhouse with white trim.
    g.fillStyle = '#b23a2a'
    g.fillRect(140, 58, 110, 60)
    g.fillStyle = '#4a3a32'
    g.beginPath()
    g.moveTo(132, 60)
    g.lineTo(195, 26)
    g.lineTo(258, 60)
    g.fill()
    g.fillStyle = '#ffffff'
    for (const x of [152, 222]) g.fillRect(x, 70, 18, 16)
    g.fillRect(183, 88, 24, 30)
    g.strokeStyle = '#b23a2a'
    g.lineWidth = 3
    g.beginPath()
    g.moveTo(185, 90)
    g.lineTo(205, 116)
    g.moveTo(205, 90)
    g.lineTo(185, 116)
    g.stroke()
    g.fillStyle = '#a8a04a'
    g.fillRect(0, 116, W, H)
    pool(g, 60, 138, 264, 84, '#4a6a3a', '#8aa86a', 20)
    const r = mulberry32(81)
    const cols = ['#d9531e', '#e8892a', '#c23a1c', '#e8b62a']
    for (let i = 0; i < 90; i++) leafShape(g, 60 + r() * 264, 120 + r() * 110, 5 + r() * 4, r() * 3, cols[i % 4])
  },
})

// What each location's house and scenery is (level/scenery.js builds them), for the picker cards.
const PLACES = {
  backyard: 'Snowy family house',
  kiddie: 'Sunny bungalow + playground',
  bathhouse: 'Domed palm bathhouse',
  hottub: 'City penthouse at dusk',
  hotel: 'Grand hotel tower',
  championship: 'Glass-roofed aquatics hall',
  olympic: 'Arena with grandstands',
  aquapark: 'Water-slide park',
  manor: 'Haunted manor at night',
  frozen: 'Log cabin in the snow',
  autumn: 'Red farmhouse',
}
export const locationPlace = (id) => PLACES[id] || PLACES.backyard

export function locationArt(id) {
  if (cache.has(id)) return cache.get(id)
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const g = c.getContext('2d')
  ;(PAINT[id] || PAINT.backyard)(g)
  // Soft vignette.
  const v = g.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, W * 0.7)
  v.addColorStop(0, 'rgba(0,0,0,0)')
  v.addColorStop(1, 'rgba(0,0,0,0.25)')
  g.fillStyle = v
  g.fillRect(0, 0, W, H)
  cache.set(id, c)
  return c
}

const urls = new Map()
export function locationUrl(id) {
  if (!urls.has(id)) urls.set(id, locationArt(id).toDataURL('image/png'))
  return urls.get(id)
}

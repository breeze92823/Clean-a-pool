// The pool: a tiled basin (floor, four walls, corner steps) whose surfaces all
// share one shader. Grime comes from the high-resolution atlas in grime.js
// (algae with patchy, eroding edges and a hazy film where it is thin, black
// mould stains, a white calcium ring at the old waterline), freshly scrubbed
// tiles are wet and glossy and dry over a few seconds, finished sections get a
// glint sweep, and a mosaic mural (one per pool) hides under the grime on the
// floor. Details: waterline tile band, skimmer, return jets, drain grate,
// ladder, diving board, underwater lights (switched on at the refill).
// The water is a custom shader (murky green that clears as the job
// progresses, animated ripples, glints) that drains and refills. Raycasts
// against the basin are analytic (planes + step boxes). The job is still split
// into 80 sections (50 floor, 10 + 10 north/south wall, 5 + 5 west/east) for
// progress, highlights and rewards.
import {
  CanvasTexture,
  CatmullRomCurve3,
  Color,
  DoubleSide,
  Group,
  LinearFilter,
  MeshStandardMaterial,
  PlaneGeometry,
  RepeatWrapping,
  ShaderMaterial,
  SRGBColorSpace,
  TubeGeometry,
  Vector3,
} from 'three'
import { add, box, cyl, mat } from '../lobby/kit.js'
import { POOL, STEPS } from './data.js'
import { createGrime } from './grime.js'

const COLS = 10
const FLOOR_ROWS = 5
const SIDE_COLS = 5

function tileTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')
  g.fillStyle = '#e8f6ff'
  g.fillRect(0, 0, 128, 128)
  for (let y = 0; y < 4; y++)
    for (let x = 0; x < 4; x++) {
      const l = 0.92 + Math.random() * 0.08
      g.fillStyle = `rgb(${Math.round(40 * l)},${Math.round(170 * l)},${Math.round(235 * l)})`
      g.fillRect(x * 32 + 1.5, y * 32 + 1.5, 29, 29)
      // Bevel: light top-left edge, dark bottom-right edge.
      g.fillStyle = 'rgba(255,255,255,0.22)'
      g.fillRect(x * 32 + 1.5, y * 32 + 1.5, 29, 2)
      g.fillRect(x * 32 + 1.5, y * 32 + 1.5, 2, 29)
      g.fillStyle = 'rgba(0,30,60,0.18)'
      g.fillRect(x * 32 + 1.5, y * 32 + 28.5, 29, 2)
      g.fillRect(x * 32 + 28.5, y * 32 + 1.5, 2, 29)
      g.fillStyle = 'rgba(255,255,255,0.18)'
      g.fillRect(x * 32 + 5, y * 32 + 5, 11, 3)
    }
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  t.wrapS = t.wrapT = RepeatWrapping
  t.anisotropy = 4
  return t
}

// --- Murals: mosaic pictures under the grime (one per pool location) ---------
export const MURALS = [
  { id: 'dolphin', name: 'Dolphin Mosaic' },
  { id: 'starfish', name: 'Starfish Mosaic' },
  { id: 'sun', name: 'Sunburst Mosaic' },
  { id: 'octopus', name: 'Octopus Mosaic' },
  { id: 'duckling', name: 'Duckling Mosaic' },
  { id: 'bubbles', name: 'Bubble Mosaic' },
  { id: 'compass', name: 'Compass Rose Mosaic' },
  { id: 'laurel', name: 'Champion Laurel Mosaic' },
  { id: 'ghost', name: 'Ghost Mosaic' },
  { id: 'snowflake', name: 'Snowflake Mosaic' },
  { id: 'maple', name: 'Maple Leaf Mosaic' },
]
export const muralIndex = (id) => Math.max(0, MURALS.findIndex((m) => m.id === id))
function drawMural(g, w, h, kind) {
  g.clearRect(0, 0, w, h)
  g.lineJoin = 'round'
  g.lineCap = 'round'
  const cx = w / 2
  const cy = h / 2
  const dot = (x, y, r, c) => {
    g.fillStyle = c
    g.beginPath()
    g.arc(x, y, r, 0, Math.PI * 2)
    g.fill()
  }
  // A pale sand disc behind the picture so it reads on the blue tiles.
  g.fillStyle = 'rgba(255,236,196,1)'
  g.beginPath()
  g.ellipse(cx, cy, w * 0.36, h * 0.44, 0, 0, Math.PI * 2)
  g.fill()
  g.strokeStyle = '#0d3a7a'
  g.lineWidth = 10
  g.stroke()
  // A ring of bubbles / border dots around every picture.
  for (let i = 0; i < 9; i++) dot(w * 0.12 + Math.sin(i * 1.7) * 18, h * 0.2 + i * 22, 6 + (i % 3) * 3, '#ffffff')
  if (kind === 'dolphin') {
    g.fillStyle = '#123f86'
    g.beginPath()
    g.moveTo(cx - 170, cy + 10)
    g.bezierCurveTo(cx - 120, cy - 90, cx + 60, cy - 100, cx + 150, cy - 20)
    g.lineTo(cx + 200, cy - 10)
    g.lineTo(cx + 150, cy + 10)
    g.bezierCurveTo(cx + 60, cy + 60, cx - 60, cy + 70, cx - 170, cy + 10)
    g.fill()
    g.fillStyle = '#ffffff'
    g.beginPath()
    g.moveTo(cx - 120, cy + 20)
    g.bezierCurveTo(cx - 40, cy + 55, cx + 70, cy + 40, cx + 140, cy + 5)
    g.bezierCurveTo(cx + 60, cy + 25, cx - 40, cy + 30, cx - 120, cy + 20)
    g.fill()
    g.fillStyle = '#0a2a5e'
    g.beginPath() // dorsal fin
    g.moveTo(cx - 10, cy - 70)
    g.lineTo(cx + 30, cy - 120)
    g.lineTo(cx + 50, cy - 75)
    g.fill()
    g.beginPath() // tail
    g.moveTo(cx - 160, cy + 10)
    g.lineTo(cx - 220, cy - 40)
    g.lineTo(cx - 200, cy + 10)
    g.lineTo(cx - 225, cy + 60)
    g.fill()
    dot(cx + 115, cy - 25, 9, '#ffd84a')
    for (let i = 0; i < 6; i++) dot(cx + 200 + i * 8, cy - 50 - i * 24, 5 + i * 2, '#ffffff')
  } else if (kind === 'starfish') {
    const star = (x, y, R, r, c) => {
      g.fillStyle = c
      g.beginPath()
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 - Math.PI / 2
        const rr = i % 2 ? r : R
        g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr)
      }
      g.fill()
    }
    star(cx, cy, 120, 52, '#ff8a3d')
    star(cx, cy, 70, 30, '#ffb36b')
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 - Math.PI / 2
      for (let k = 1; k < 4; k++) dot(cx + Math.cos(a) * 28 * k, cy + Math.sin(a) * 28 * k, 6, '#fff1c9')
    }
    star(cx + 180, cy + 70, 40, 18, '#ff5a7a')
    star(cx - 190, cy - 60, 34, 15, '#ffd84a')
    g.fillStyle = '#f5d6b8'
    g.beginPath()
    g.ellipse(cx + 170, cy - 80, 38, 26, 0.4, 0, Math.PI * 2)
    g.fill()
  } else if (kind === 'sun') {
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2
      g.fillStyle = i % 2 ? '#ffb02e' : '#ff7a2e'
      g.beginPath()
      g.moveTo(cx + Math.cos(a - 0.12) * 70, cy + Math.sin(a - 0.12) * 70)
      g.lineTo(cx + Math.cos(a) * 140, cy + Math.sin(a) * 125)
      g.lineTo(cx + Math.cos(a + 0.12) * 70, cy + Math.sin(a + 0.12) * 70)
      g.fill()
    }
    dot(cx, cy, 78, '#ffd84a')
    dot(cx, cy, 58, '#ffe98a')
    dot(cx - 22, cy - 12, 8, '#0d1b3d')
    dot(cx + 22, cy - 12, 8, '#0d1b3d')
    g.strokeStyle = '#0d1b3d'
    g.lineWidth = 7
    g.beginPath()
    g.arc(cx, cy + 6, 26, 0.3, Math.PI - 0.3)
    g.stroke()
  } else if (kind === 'duckling') {
    g.fillStyle = '#ffd23f'
    g.beginPath()
    g.ellipse(cx - 10, cy + 30, 120, 70, 0, 0, Math.PI * 2)
    g.fill()
    g.beginPath()
    g.arc(cx + 80, cy - 50, 60, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = '#ff8a2e'
    g.beginPath()
    g.ellipse(cx + 150, cy - 40, 34, 14, 0.1, 0, Math.PI * 2)
    g.fill()
    dot(cx + 95, cy - 65, 10, '#0d1b3d')
    g.fillStyle = '#f2b81f'
    g.beginPath()
    g.ellipse(cx - 40, cy + 20, 60, 30, -0.3, 0, Math.PI * 2)
    g.fill()
    for (let i = 0; i < 5; i++) dot(cx - 160 + i * 70, cy + 110, 14, '#7fd6ff')
  } else if (kind === 'bubbles') {
    const cols = ['#ff7ab8', '#7fd6ff', '#ffd23f', '#9b6bff', '#7dff8a']
    for (let i = 0; i < 22; i++) {
      const a = i * 2.4
      const r = 14 + (i % 5) * 9
      const x = cx + Math.cos(a) * (20 + i * 7)
      const y = cy + Math.sin(a) * (14 + i * 4.5)
      g.strokeStyle = cols[i % cols.length]
      g.lineWidth = 7
      g.beginPath()
      g.arc(x, y, r, 0, Math.PI * 2)
      g.stroke()
      dot(x - r * 0.35, y - r * 0.35, r * 0.22, '#ffffff')
    }
  } else if (kind === 'compass') {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 - Math.PI / 2
      const R = i % 2 ? 80 : 130
      g.fillStyle = i % 2 ? '#c9a24a' : '#0d3a7a'
      g.beginPath()
      g.moveTo(cx + Math.cos(a - 0.35) * 26, cy + Math.sin(a - 0.35) * 26)
      g.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R * 0.82)
      g.lineTo(cx + Math.cos(a + 0.35) * 26, cy + Math.sin(a + 0.35) * 26)
      g.fill()
    }
    g.strokeStyle = '#c9a24a'
    g.lineWidth = 6
    g.beginPath()
    g.ellipse(cx, cy, 100, 84, 0, 0, Math.PI * 2)
    g.stroke()
    dot(cx, cy, 22, '#c9a24a')
    dot(cx, cy, 10, '#ffffff')
  } else if (kind === 'laurel') {
    // Winner's laurel wreath around a gold medal.
    for (const s of [-1, 1]) {
      for (let i = 0; i < 9; i++) {
        const a = Math.PI / 2 + s * (0.3 + i * 0.28)
        const x = cx + Math.cos(a) * 120
        const y = cy + Math.sin(a) * 105
        g.save()
        g.translate(x, y)
        g.rotate(a + (s * Math.PI) / 2.6)
        g.fillStyle = i % 2 ? '#2f9d4f' : '#3fbf5f'
        g.beginPath()
        g.ellipse(0, 0, 30, 12, 0, 0, Math.PI * 2)
        g.fill()
        g.restore()
      }
    }
    dot(cx, cy, 62, '#c9922a')
    dot(cx, cy, 50, '#ffd23f')
    g.fillStyle = '#c9922a'
    g.font = 'bold 64px sans-serif'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText('1', cx, cy + 4)
  } else if (kind === 'ghost') {
    g.fillStyle = '#f4f4ff'
    g.beginPath()
    g.moveTo(cx - 90, cy + 100)
    g.lineTo(cx - 90, cy - 20)
    g.arc(cx, cy - 20, 90, Math.PI, 0)
    g.lineTo(cx + 90, cy + 100)
    for (let i = 0; i < 4; i++) g.quadraticCurveTo(cx + 90 - i * 45 - 22, cy + 70, cx + 90 - (i + 1) * 45, cy + 100)
    g.fill()
    dot(cx - 32, cy - 30, 16, '#1a1630')
    dot(cx + 32, cy - 30, 16, '#1a1630')
    g.fillStyle = '#1a1630'
    g.beginPath()
    g.ellipse(cx, cy + 20, 20, 26, 0, 0, Math.PI * 2)
    g.fill()
    for (const [x, y] of [[cx - 180, cy - 70], [cx + 170, cy - 60], [cx + 160, cy + 80]]) {
      g.fillStyle = '#2a2438'
      g.beginPath()
      g.moveTo(x - 30, y)
      g.quadraticCurveTo(x - 15, y - 22, x, y)
      g.quadraticCurveTo(x + 15, y - 22, x + 30, y)
      g.quadraticCurveTo(x, y + 14, x - 30, y)
      g.fill()
    }
  } else if (kind === 'snowflake') {
    g.strokeStyle = '#2f8fe0'
    g.lineWidth = 14
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2
      const ex = cx + Math.cos(a) * 130
      const ey = cy + Math.sin(a) * 115
      g.beginPath()
      g.moveTo(cx, cy)
      g.lineTo(ex, ey)
      for (const k of [0.45, 0.72]) {
        const bx = cx + Math.cos(a) * 130 * k
        const by = cy + Math.sin(a) * 115 * k
        for (const s of [-1, 1]) {
          g.moveTo(bx, by)
          g.lineTo(bx + Math.cos(a + s * 0.8) * 40, by + Math.sin(a + s * 0.8) * 36)
        }
      }
      g.stroke()
    }
    dot(cx, cy, 24, '#9fd8ff')
  } else if (kind === 'maple') {
    g.fillStyle = '#d9531e'
    g.beginPath()
    const pts = [[0, -130], [22, -70], [70, -95], [58, -35], [130, -45], [100, 5], [120, 25], [40, 40], [45, 90], [8, 70], [0, 120]]
    g.moveTo(cx, cy - 130)
    for (const [x, y] of pts) g.lineTo(cx + x, cy + y * 0.9)
    for (let i = pts.length - 2; i >= 0; i--) g.lineTo(cx - pts[i][0], cy + pts[i][1] * 0.9)
    g.fill()
    g.strokeStyle = '#8a2a10'
    g.lineWidth = 6
    g.beginPath()
    g.moveTo(cx, cy + 120)
    g.lineTo(cx, cy - 90)
    g.stroke()
    for (const [x, y, c] of [[cx - 190, cy - 60, '#e8b62a'], [cx + 185, cy + 70, '#e8892a']]) {
      g.fillStyle = c
      g.beginPath()
      g.ellipse(x, y, 30, 16, 0.6, 0, Math.PI * 2)
      g.fill()
    }
  } else {
    g.fillStyle = '#a05ad8'
    g.lineWidth = 26
    g.strokeStyle = '#a05ad8'
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI + Math.PI * 0.06
      g.beginPath()
      g.moveTo(cx, cy + 10)
      const ex = cx + Math.cos(a) * 190
      const ey = cy + 30 + Math.sin(a) * 100
      g.quadraticCurveTo(cx + Math.cos(a) * 80 + 40 * Math.sin(i), cy + 120, ex, ey)
      g.stroke()
    }
    g.beginPath()
    g.ellipse(cx, cy - 30, 90, 80, 0, 0, Math.PI * 2)
    g.fill()
    dot(cx - 30, cy - 40, 18, '#ffffff')
    dot(cx + 30, cy - 40, 18, '#ffffff')
    dot(cx - 26, cy - 38, 9, '#0d1b3d')
    dot(cx + 34, cy - 38, 9, '#0d1b3d')
    for (let i = 0; i < 6; i++) dot(cx - 50 + i * 20, cy + 10 + (i % 2) * 8, 6, '#d6a6ff')
  }
}

// Small picture of a mural for the Collection book (data URL).
export function muralThumb(index, w = 128, h = 72) {
  const big = document.createElement('canvas')
  big.width = 512
  big.height = 288
  const g = big.getContext('2d')
  g.fillStyle = '#2fa8e6'
  g.fillRect(0, 0, 512, 288)
  const pic = document.createElement('canvas')
  pic.width = 512
  pic.height = 288
  drawMural(pic.getContext('2d'), 512, 288, MURALS[index % MURALS.length].id)
  g.drawImage(pic, 0, 0)
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const s = c.getContext('2d')
  s.imageSmoothingEnabled = false
  // Mosaic: shrink to tiles, then blow back up.
  const t = document.createElement('canvas')
  t.width = 72
  t.height = 40
  t.getContext('2d').drawImage(big, 0, 0, 72, 40)
  s.drawImage(t, 0, 0, w, h)
  return c.toDataURL('image/png')
}

export function createPool(parent, solids, variant, { density = 16, upload = 1 / 60 } = {}) {
  const { x0, x1, z0, z1, depth } = POOL
  const W = x1 - x0
  const D = z1 - z0
  const floorY = -depth
  const tileTex = tileTexture()
  const dyn = new Group() // animated parts (not baked): lights

  // --- Sections ---
  const cells = []
  const addCell = (col, row, kind, center, normal) => cells.push({ i: cells.length, col, row, kind, center, normal, dirt: 1, dirt0: 1, clean: false })
  for (let r = 0; r < FLOOR_ROWS; r++)
    for (let c = 0; c < COLS; c++) addCell(c, r, 'floor', new Vector3(x0 + ((c + 0.5) * W) / COLS, floorY, z0 + ((r + 0.5) * D) / FLOOR_ROWS), new Vector3(0, 1, 0))
  for (let c = 0; c < COLS; c++) addCell(c, 5, 'north', new Vector3(x0 + ((c + 0.5) * W) / COLS, floorY / 2, z0), new Vector3(0, 0, 1))
  for (let c = 0; c < COLS; c++) addCell(c, 6, 'south', new Vector3(x0 + ((c + 0.5) * W) / COLS, floorY / 2, z1), new Vector3(0, 0, -1))
  for (let c = 0; c < SIDE_COLS; c++) addCell(c, 7, 'west', new Vector3(x0, floorY / 2, z0 + ((c + 0.5) * D) / SIDE_COLS), new Vector3(1, 0, 0))
  for (let c = 0; c < SIDE_COLS; c++) addCell(SIDE_COLS + c, 7, 'east', new Vector3(x1, floorY / 2, z0 + ((c + 0.5) * D) / SIDE_COLS), new Vector3(-1, 0, 0))
  const cellAt = new Map(cells.map((c) => [c.row * COLS + c.col, c]))
  // Region metres -> section index.
  function cellIndex(k, u, v) {
    let col
    let row
    if (k === 'floor') (col = Math.floor((u / W) * COLS)), (row = Math.floor((v / D) * FLOOR_ROWS))
    else if (k === 'north') (col = Math.floor((u / W) * COLS)), (row = 5)
    else if (k === 'south') (col = Math.floor((u / W) * COLS)), (row = 6)
    else if (k === 'west') (col = Math.floor((u / D) * SIDE_COLS)), (row = 7)
    else (col = SIDE_COLS + Math.floor((u / D) * SIDE_COLS)), (row = 7)
    return cellAt.get(row * COLS + col)?.i ?? -1
  }
  const grime = createGrime({ density, cells, cellIndex, upload })

  // --- Mural (floor mosaic) ---
  const mc = document.createElement('canvas')
  mc.width = 512
  mc.height = 288
  const mg = mc.getContext('2d', { willReadFrequently: true })
  const muralTex = new CanvasTexture(mc)
  muralTex.colorSpace = SRGBColorSpace
  muralTex.minFilter = LinearFilter
  muralTex.generateMipmaps = false
  let muralCells = []
  function setMural(index) {
    const m = MURALS[index % MURALS.length]
    drawMural(mg, mc.width, mc.height, m.id)
    muralTex.needsUpdate = true
    // Floor sections the picture covers (> 12 % of their area).
    const px = mg.getImageData(0, 0, mc.width, mc.height).data
    muralCells = []
    for (const c of cells) {
      if (c.kind !== 'floor') continue
      const cx0 = Math.floor((c.col / COLS) * mc.width)
      const cx1 = Math.floor(((c.col + 1) / COLS) * mc.width)
      const cy0 = Math.floor((c.row / FLOOR_ROWS) * mc.height)
      const cy1 = Math.floor(((c.row + 1) / FLOOR_ROWS) * mc.height)
      let on = 0
      let n = 0
      for (let y = cy0; y < cy1; y += 4)
        for (let x = cx0; x < cx1; x += 4) {
          n++
          if (px[(y * mc.width + x) * 4 + 3] > 128) on++
        }
      if (on / n > 0.12) muralCells.push(c)
    }
    return m
  }

  // --- Basin material (shared) ---
  const U = {
    ...grime.uniforms,
    uMural: { value: muralTex },
    uBox: { value: new Vector3(x0, z0, 0) },
    uSize: { value: new Vector3(W, D, depth) },
    uFloorY: { value: floorY },
    uWaterY: { value: POOL.water },
    uTime: { value: 0 },
    uHi: { value: new Vector3(-1, -1, 0) }, // highlighted section (col, row, strength)
    uAlgae: { value: new Color(variant.water).multiplyScalar(0.75) },
  }
  const basin = new MeshStandardMaterial({ map: tileTex, roughness: 0.45, metalness: 0 })
  basin.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U)
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;\nvarying vec3 vWNorm;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvWNorm = normalize(mat3(modelMatrix) * objectNormal);')
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vWPos;
varying vec3 vWNorm;
uniform sampler2D uGrime;
uniform sampler2D uMural;
uniform vec4 uRF; uniform vec4 uRN; uniform vec4 uRS; uniform vec4 uRW; uniform vec4 uRE;
uniform vec3 uBox;
uniform vec3 uSize;
uniform float uFloorY;
uniform float uWaterY;
uniform float uTime;
uniform vec3 uHi;
uniform vec3 uAlgae;
float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y);
}
float fbm2(vec2 p) { return vnoise(p) * 0.55 + vnoise(p * 2.1) * 0.3 + vnoise(p * 4.3) * 0.15; }
float caust(vec2 p) {
  float t = uTime * 0.8;
  float c = sin(p.x * 3.1 + t) + sin(p.y * 2.7 - t * 1.2) + sin((p.x + p.y) * 2.3 + t * 0.7) + sin(length(p - vec2(3.0, 1.0)) * 3.5 - t * 1.5);
  return pow(clamp(1.0 - abs(c) * 0.55, 0.0, 1.0), 4.0);
}
vec2 cellOf(vec3 p, vec3 n) {
  vec2 rel = (p.xz - uBox.xy) / uSize.xy;
  if (n.y > 0.5) return vec2(floor(clamp(rel.x, 0.0, 0.999) * 10.0), floor(clamp(rel.y, 0.0, 0.999) * 5.0));
  if (n.z > 0.5) return vec2(floor(clamp(rel.x, 0.0, 0.999) * 10.0), 5.0);
  if (n.z < -0.5) return vec2(floor(clamp(rel.x, 0.0, 0.999) * 10.0), 6.0);
  if (n.x > 0.5) return vec2(floor(clamp(rel.y, 0.0, 0.999) * 5.0), 7.0);
  return vec2(5.0 + floor(clamp(rel.y, 0.0, 0.999) * 5.0), 7.0);
}
vec2 grimeUV(vec3 p, vec3 n) {
  vec2 r = clamp(p.xz - uBox.xy, vec2(0.0), uSize.xy - 0.01);
  float v = clamp(p.y - uFloorY, 0.0, uSize.z - 0.01);
  if (n.y > 0.5) return uRF.xy + r * uRF.zw;
  if (n.z > 0.5) return uRN.xy + vec2(r.x, v) * uRN.zw;
  if (n.z < -0.5) return uRS.xy + vec2(r.x, v) * uRS.zw;
  if (n.x > 0.5) return uRW.xy + vec2(r.y, v) * uRW.zw;
  return uRE.xy + vec2(r.y, v) * uRE.zw;
}`,
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
vec3 wn = normalize(vWNorm);
vec2 cell = cellOf(vWPos, wn);
bool isFloor = wn.y > 0.5;
float groutM = step(0.5, sampledDiffuseColor.r);
vec2 np = abs(wn.y) > 0.5 ? vWPos.xz : (abs(wn.z) > 0.5 ? vWPos.xy : vWPos.zy);
// Mosaic mural on the floor (sampled per tile, grout kept).
if (isFloor && vWPos.y < uFloorY + 0.05) {
  vec2 tile = (floor(vWPos.xz * 4.0) + 0.5) / 4.0;
  vec4 mu = texture2D(uMural, vec2((tile.x - uBox.x) / uSize.x, (tile.y - uBox.y) / uSize.y));
  diffuseColor.rgb = mix(diffuseColor.rgb, mu.rgb * (0.9 + 0.1 * h21(floor(vWPos.xz * 4.0))), mu.a * (1.0 - groutM));
}
// Navy waterline tile band on the walls.
if (!isFloor && vWPos.y > -0.32 && vWPos.y < -0.06) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.012, 0.05, 0.22), 1.0 - groutM);
vec4 gr = texture2D(uGrime, grimeUV(vWPos, wn));
float algae = gr.r;
float tough = gr.g;
float wet = gr.b;
float spark = gr.a;
float nz = fbm2(np * 1.35);
float cover = smoothstep(nz - 0.09, nz + 0.09, algae * 1.15 - 0.05);
float streak = fbm2(np * vec2(0.6, 3.5) + 7.0);
vec3 algaeCol = uAlgae * (0.55 + 0.7 * fbm2(np * 3.0 + 3.0)) * (0.85 + 0.3 * streak);
// Thin hazy film where the algae is nearly gone, darker rims where it is thick.
diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * (uAlgae * 1.5 + 0.35), clamp(algae * 1.6, 0.0, 1.0) * 0.45);
diffuseColor.rgb = mix(diffuseColor.rgb, algaeCol, cover);
diffuseColor.rgb *= 1.0 - cover * (1.0 - cover) * 0.9;
// Tough grime: black mould stains, white calcium ring near the old waterline.
float calc = isFloor ? 0.0 : smoothstep(-0.66, -0.56, vWPos.y) * (1.0 - smoothstep(-0.14, -0.06, vWPos.y));
vec3 mould = vec3(0.035, 0.045, 0.03) * (0.6 + 0.8 * fbm2(np * 6.0 + 2.0));
vec3 lime = vec3(0.78, 0.76, 0.66) * (0.8 + 0.25 * fbm2(np * 9.0));
float tc = smoothstep(0.06, 0.3, tough + (fbm2(np * 5.0) - 0.5) * 0.22);
diffuseColor.rgb = mix(diffuseColor.rgb, mix(mould, lime, calc), tc);
float grimeAmt = max(cover, tc);
// Wet tiles: a little darker and glossy (see roughness below).
float wetC = wet * (1.0 - grimeAmt);
diffuseColor.rgb *= 1.0 - wetC * 0.14;
float under = step(vWPos.y, uWaterY);
float hiMask = (uHi.z > 0.0 && abs(cell.x - uHi.x) < 0.5 && abs(cell.y - uHi.y) < 0.5) ? 1.0 : 0.0;`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
roughnessFactor = mix(roughnessFactor, 0.92, grimeAmt);
roughnessFactor = mix(roughnessFactor, 0.06, wetC);`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
totalEmissiveRadiance += vec3(0.55, 0.95, 1.0) * caust(vWPos.xz * 0.9 + vWPos.y) * under * 0.22;
totalEmissiveRadiance += vec3(1.0, 0.95, 0.45) * hiMask * uHi.z * (0.22 + 0.16 * sin(uTime * 6.0)) * (0.35 + grimeAmt);
// Glitter on wet clean tiles + the glint sweep over a finished section.
vec2 gp = np * 30.0;
vec2 gcell = floor(gp);
float gd = length(fract(gp) - 0.5);
float glit = step(0.992, h21(gcell)) * smoothstep(0.35, 0.0, gd) * wetC * pow(0.5 + 0.5 * sin(uTime * 6.0 + h21(gcell + 3.0) * 40.0), 3.0);
totalEmissiveRadiance += vec3(1.0) * glit * 0.8;
float sweep = fract((np.x + np.y) * 0.28);
float band = smoothstep(0.1, 0.0, abs(sweep - (1.0 - spark))) * spark;
totalEmissiveRadiance += vec3(0.85, 1.0, 0.95) * band * 0.8;`,
      )
  }
  basin.customProgramCacheKey = () => 'pool-basin-v2'

  // Floor + walls (boxes whose inner faces line the hole) + steps.
  const floorGeo = new PlaneGeometry(W, D)
  floorGeo.rotateX(-Math.PI / 2)
  const uv = floorGeo.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * W, uv.getY(i) * D)
  add(parent, floorGeo, basin, (x0 + x1) / 2, floorY, (z0 + z1) / 2).receiveShadow = true
  const t = 0.5
  const walls = [
    [W + 2 * t, depth, t, (x0 + x1) / 2, floorY / 2, z0 - t / 2],
    [W + 2 * t, depth, t, (x0 + x1) / 2, floorY / 2, z1 + t / 2],
    [t, depth, D, x0 - t / 2, floorY / 2, (z0 + z1) / 2],
    [t, depth, D, x1 + t / 2, floorY / 2, (z0 + z1) / 2],
  ]
  for (const [w, h, d, x, y, z] of walls) add(parent, box(w, h, d, 1), basin, x, y, z).receiveShadow = true
  const rise = depth / (STEPS.n + 1)
  const sw = STEPS.z1 - STEPS.z0
  for (let i = 0; i < STEPS.n; i++) {
    const len = (STEPS.n - i) * STEPS.run
    const top = floorY + (i + 1) * rise
    const h = rise
    const s = add(parent, box(len, h, sw, 1), basin, x0 + len / 2, top - h / 2, STEPS.z0 + sw / 2)
    s.receiveShadow = true
    s.castShadow = true
    solids.push([len / 2, h / 2, sw / 2, x0 + len / 2, top - h / 2, STEPS.z0 + sw / 2, 0, 0])
  }
  // Coping ring (rounded bullnose look: a slab + a lip).
  const cop = mat('#c3ccd6', { roughness: 0.6 })
  const lip = mat('#dfe6ee', { roughness: 0.5 })
  const cw = 0.7
  for (const [w, d, x, z] of [
    [W + 2 * cw, cw, (x0 + x1) / 2, z0 - cw / 2],
    [W + 2 * cw, cw, (x0 + x1) / 2, z1 + cw / 2],
    [cw, D, x0 - cw / 2, (z0 + z1) / 2],
    [cw, D, x1 + cw / 2, (z0 + z1) / 2],
  ]) {
    const m = add(parent, box(w, 0.12, d, 1), cop, x, 0.06, z)
    m.receiveShadow = true
    m.castShadow = true
  }
  for (const [w, d, x, z] of [
    [W, 0.14, (x0 + x1) / 2, z0 - 0.04],
    [W, 0.14, (x0 + x1) / 2, z1 + 0.04],
    [0.14, D, x0 - 0.04, (z0 + z1) / 2],
    [0.14, D, x1 + 0.04, (z0 + z1) / 2],
  ])
    add(parent, box(w, 0.06, d), lip, x, 0.1, z)

  // --- Details ---
  const white = mat('#f2f6fa', { roughness: 0.35 })
  const dark = mat('#1d2633', { roughness: 0.8 })
  const chrome = mat('#dfe7ef', { metalness: 0.85, roughness: 0.22 })
  // Positions scale with the pool (the backyard pool, x -9..9 z 7..17, is the reference).
  const px = (k) => x0 + W * k
  const pz = (k) => z0 + D * k
  // Skimmer mouth in the south wall + its lid on the deck.
  const skx = px(0.69)
  add(parent, box(0.62, 0.26, 0.04), dark, skx, -0.2, z1 - 0.01)
  add(parent, box(0.7, 0.04, 0.06), white, skx, -0.05, z1 - 0.02)
  add(parent, cyl(0.26, 0.26, 0.03, 18), white, skx, 0.015, z1 + 1.05)
  // Return jets.
  const jetY = Math.max(-0.75, floorY * 0.55)
  for (const [x, z, side] of [[px(0.22), z1 - 0.03, 0], [px(0.56), z1 - 0.03, 0], [x1 - 0.03, pz(0.3), 1], [x1 - 0.03, pz(0.75), 1]]) {
    const rx = side ? 0 : Math.PI / 2
    const rz = side ? Math.PI / 2 : 0
    add(parent, cyl(0.07, 0.08, 0.06, 12), white, x, jetY, z, 0, rx, rz)
    add(parent, cyl(0.035, 0.035, 0.07, 10), dark, x, jetY, z, 0, rx, rz)
  }
  // Main drain grate.
  const gx = (x0 + x1) / 2
  const gz = (z0 + z1) / 2
  add(parent, box(0.66, 0.02, 0.66), white, gx, floorY + 0.01, gz)
  for (let i = -2; i <= 2; i++) add(parent, box(0.08, 0.025, 0.54), dark, gx + i * 0.11, floorY + 0.012, gz)
  // Ladder on the east wall: two chrome rails over the coping + three treads.
  const lz = pz(0.56)
  for (const s of POOL.ladder ? [-1, 1] : []) {
    const zz = lz + s * 0.3
    const curve = new CatmullRomCurve3([
      new Vector3(x1 - 0.2, floorY + 0.4, zz),
      new Vector3(x1 - 0.2, 0.45, zz),
      new Vector3(x1 + 0.05, 0.8, zz),
      new Vector3(x1 + 0.42, 0.62, zz),
      new Vector3(x1 + 0.48, 0.0, zz),
    ])
    add(parent, new TubeGeometry(curve, 24, 0.035, 8), chrome).castShadow = true
  }
  if (POOL.ladder) for (const yy of [-1.3, -0.85, -0.4]) if (yy > floorY + 0.25) add(parent, box(0.16, 0.04, 0.6), white, x1 - 0.15, yy, lz)
  // Diving board on the east deck, over the deep end.
  if (POOL.board) {
    const bz = z1 - 1.8
    add(parent, box(0.6, 0.5, 0.7), mat('#2b6fd6', { roughness: 0.5 }), x1 + 1.9, 0.25, bz).castShadow = true
    const board = add(parent, box(3.2, 0.08, 0.56), white, x1 + 0.4, 0.55, bz)
    board.castShadow = true
    add(parent, box(3.2, 0.02, 0.58), mat('#2fc6ff'), x1 + 0.4, 0.5, bz)
    solids.push([0.3, 0.25, 0.35, x1 + 1.9, 0.25, bz, 0, 0])
  }
  // Underwater lights (animated, not baked).
  const lightMats = []
  const lx = Math.min(3.5, W * 0.25)
  const ly = Math.max(-1.1, floorY * 0.55)
  const lcx = (x0 + x1) / 2
  for (const [x, z, ry] of [[lcx - lx, z0 + 0.03, 0], [lcx + lx, z0 + 0.03, 0], [lcx - lx, z1 - 0.03, Math.PI], [lcx + lx, z1 - 0.03, Math.PI]]) {
    add(dyn, cyl(0.24, 0.26, 0.05, 20), white, x, ly, z, ry, Math.PI / 2)
    const lm = new MeshStandardMaterial({ color: '#d8f6ff', emissive: '#7fe8ff', emissiveIntensity: 0.05, roughness: 0.1 })
    lightMats.push(lm)
    add(dyn, cyl(0.17, 0.17, 0.07, 20), lm, x, ly, z, ry, Math.PI / 2)
  }

  // Ground colliders around the hole + the basin floor.
  const big = 90
  solids.push([big, 0.5, (z0 + big) / 2, 0, -0.5, (z0 - big) / 2, 0, 0])
  solids.push([big, 0.5, (big - z1) / 2, 0, -0.5, (z1 + big) / 2, 0, 0])
  solids.push([(x0 + big) / 2, 0.5, D / 2, (x0 - big) / 2, -0.5, (z0 + z1) / 2, 0, 0])
  solids.push([(big - x1) / 2, 0.5, D / 2, (x1 + big) / 2, -0.5, (z0 + z1) / 2, 0, 0])
  solids.push([W / 2 + 1, 0.5, D / 2 + 1, (x0 + x1) / 2, floorY - 0.5, (z0 + z1) / 2, 0, 0])
  for (const [hx, hy, hz, x, y, z] of [
    [W / 2 + 1, depth / 2 + 0.6, 0.5, (x0 + x1) / 2, floorY / 2 - 0.5, z0 - 0.5],
    [W / 2 + 1, depth / 2 + 0.6, 0.5, (x0 + x1) / 2, floorY / 2 - 0.5, z1 + 0.5],
    [0.5, depth / 2 + 0.6, D / 2, x0 - 0.5, floorY / 2 - 0.5, (z0 + z1) / 2],
    [0.5, depth / 2 + 0.6, D / 2, x1 + 0.5, floorY / 2 - 0.5, (z0 + z1) / 2],
  ])
    solids.push([hx, hy, hz, x, y, z, 0, 0])

  // --- Water ---
  const WU = {
    uTime: U.uTime,
    uClean: { value: 0 }, // 0 murky -> 1 sparkling
    uMurky: { value: new Color(variant.water) },
    uClear: { value: new Color('#3fc6ff') },
    uAlpha: { value: 0.82 },
  }
  const water = new ShaderMaterial({
    uniforms: WU,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    vertexShader: /* glsl */ `
      varying vec3 vW;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform float uClean; uniform vec3 uMurky; uniform vec3 uClear; uniform float uAlpha;
      varying vec3 vW;
      float wave(vec2 p, float t) {
        float c = sin(p.x * 2.2 + t) + sin(p.y * 2.6 - t * 1.3) + sin((p.x - p.y) * 1.7 + t * 0.6) + sin(length(p - vec2(-4.0, 2.0)) * 2.8 - t * 1.7);
        return c;
      }
      void main() {
        vec2 p = vW.xz;
        float t = uTime;
        float w = wave(p * 1.1, t * 1.2);
        float rib = pow(clamp(1.0 - abs(w) * 0.42, 0.0, 1.0), 6.0);
        float rib2 = pow(clamp(1.0 - abs(wave(p * 2.3 + 5.0, t * 1.6)) * 0.5, 0.0, 1.0), 8.0);
        vec3 base = mix(uMurky, uClear, uClean);
        vec3 deep = base * 0.62;
        vec3 col = mix(deep, base * 1.15, 0.5 + 0.5 * sin(p.x * 0.35 + p.y * 0.2 + t * 0.2));
        col += vec3(0.85, 1.0, 0.95) * (rib * 0.32 + rib2 * 0.22) * mix(0.75, 1.15, uClean);
        vec3 V = normalize(cameraPosition - vW);
        float fres = pow(1.0 - clamp(V.y, 0.0, 1.0), 3.0);
        col = mix(col, vec3(0.85, 0.93, 1.0), fres * 0.45);
        float glint = pow(rib2, 3.0) * smoothstep(0.85, 1.0, sin(p.x * 9.0 + t * 3.0) * sin(p.y * 7.0 - t * 2.0));
        col += glint * 1.4;
        gl_FragColor = vec4(col, mix(uAlpha, 0.55, uClean) + fres * 0.15);
        #include <colorspace_fragment>
      }`,
  })
  const wg = new PlaneGeometry(W, D, 1, 1)
  wg.rotateX(-Math.PI / 2)
  const waterMesh = add(parent, wg, water, (x0 + x1) / 2, POOL.water, (z0 + z1) / 2)
  waterMesh.renderOrder = 2

  // --- Raycast against the basin -> { cell, point, normal, dist } ---
  const hit = { cell: null, point: new Vector3(), normal: new Vector3(), dist: 0 }
  const tmp = new Vector3()
  function test(o, d, t, kind, nx, ny, nz) {
    if (t <= 0.01 || t >= hit.dist) return
    tmp.copy(d).multiplyScalar(t).add(o)
    const eps = 0.02
    if (kind === 'y') {
      if (tmp.x < x0 - eps || tmp.x > x1 + eps || tmp.z < z0 - eps || tmp.z > z1 + eps) return
    } else if (kind === 'z') {
      if (tmp.x < x0 - eps || tmp.x > x1 + eps || tmp.y < floorY - eps || tmp.y > 0.05) return
    } else if (tmp.z < z0 - eps || tmp.z > z1 + eps || tmp.y < floorY - eps || tmp.y > 0.05) return
    hit.dist = t
    hit.point.copy(tmp)
    hit.normal.set(nx, ny, nz)
  }
  // Ray vs an axis-aligned box (slab method): records the entry face if it is the nearest hit.
  const bMin = [0, 0, 0]
  const bMax = [0, 0, 0]
  function stepBox(o, d, ax0, ax1, ay0, ay1, az0, az1) {
    bMin[0] = ax0, bMin[1] = ay0, bMin[2] = az0
    bMax[0] = ax1, bMax[1] = ay1, bMax[2] = az1
    let tNear = -Infinity
    let tFar = Infinity
    let axis = -1
    let sign = 1
    for (let a = 0; a < 3; a++) {
      const oa = a === 0 ? o.x : a === 1 ? o.y : o.z
      const da = a === 0 ? d.x : a === 1 ? d.y : d.z
      if (Math.abs(da) < 1e-8) {
        if (oa < bMin[a] || oa > bMax[a]) return
        continue
      }
      let t1 = (bMin[a] - oa) / da
      let t2 = (bMax[a] - oa) / da
      if (t1 > t2) [t1, t2] = [t2, t1]
      if (t1 > tNear) (tNear = t1), (axis = a), (sign = da > 0 ? -1 : 1)
      if (t2 < tFar) tFar = t2
      if (tNear > tFar) return
    }
    if (axis < 0 || tNear <= 0.01 || tNear >= hit.dist) return
    hit.dist = tNear
    hit.point.copy(d).multiplyScalar(tNear).add(o)
    hit.normal.set(axis === 0 ? sign : 0, axis === 1 ? sign : 0, axis === 2 ? sign : 0)
  }
  function raycast(o, d, maxDist) {
    hit.dist = maxDist
    hit.cell = null
    if (Math.abs(d.y) > 1e-5) {
      test(o, d, (floorY - o.y) / d.y, 'y', 0, 1, 0)
    }
    // Steps: each one a solid slab (top, riser and side face). Its faces show the grime of
    // the floor / west wall / north wall they hide, so a hit maps to that region.
    for (let i = 0; i < STEPS.n; i++) stepBox(o, d, x0, x0 + (STEPS.n - i) * STEPS.run, floorY + i * rise, floorY + (i + 1) * rise, STEPS.z0, STEPS.z1)
    if (Math.abs(d.z) > 1e-5) {
      test(o, d, (z0 - o.z) / d.z, 'z', 0, 0, 1)
      test(o, d, (z1 - o.z) / d.z, 'z', 0, 0, -1)
    }
    if (Math.abs(d.x) > 1e-5) {
      test(o, d, (x0 - o.x) / d.x, 'x', 1, 0, 0)
      test(o, d, (x1 - o.x) / d.x, 'x', -1, 0, 0)
    }
    if (hit.dist >= maxDist) return null
    hit.cell = cellFor(hit.point, hit.normal)
    return hit
  }
  function cellFor(p, n) {
    const rx = Math.min(0.999, Math.max(0, (p.x - x0) / W))
    const rz = Math.min(0.999, Math.max(0, (p.z - z0) / D))
    let col
    let row
    if (n.y > 0.5) {
      col = Math.floor(rx * COLS)
      row = Math.floor(rz * FLOOR_ROWS)
    } else if (n.z > 0.5) {
      col = Math.floor(rx * COLS)
      row = 5
    } else if (n.z < -0.5) {
      col = Math.floor(rx * COLS)
      row = 6
    } else if (n.x > 0.5) {
      col = Math.floor(rz * SIDE_COLS)
      row = 7
    } else {
      col = SIDE_COLS + Math.floor(rz * SIDE_COLS)
      row = 7
    }
    return cellAt.get(row * COLS + col) || null
  }

  const inside = (x, z, m = 0) => x > x0 - m && x < x1 + m && z > z0 - m && z < z1 + m
  let lightsK = 0
  let lightsTarget = 0
  return {
    cells,
    grime,
    U,
    WU,
    waterMesh,
    dyn,
    floorY,
    raycast,
    inside,
    setMural,
    get muralCells() {
      return muralCells
    },
    setWater(y) {
      U.uWaterY.value = y > floorY + 0.03 ? y : -99
      waterMesh.position.y = y
      waterMesh.visible = y > floorY + 0.03
    },
    setLights(on) {
      lightsTarget = on ? 1 : 0
    },
    highlight(cell, k = 1) {
      if (!cell) U.uHi.value.set(-1, -1, 0)
      else U.uHi.value.set(cell.col, cell.row, k)
    },
    // New job: fresh grime + mural for this location.
    reset({ grime: g = 1, stains = 8, seed = 1, mural = 0, ...more } = {}) {
      setMural(mural)
      grime.reset({ grime: g, stains, seed, ...more })
      WU.uClean.value = 0
      lightsK = lightsTarget = 0
      for (const m of lightMats) m.emissiveIntensity = 0.05
    },
    update(dt, t) {
      U.uTime.value = t
      grime.update(dt)
      if (Math.abs(lightsK - lightsTarget) > 0.001) {
        lightsK += (lightsTarget - lightsK) * Math.min(1, dt * 2)
        for (const m of lightMats) m.emissiveIntensity = 0.05 + lightsK * 2.6
      }
    },
  }
}

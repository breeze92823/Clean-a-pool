// Small building blocks for the lobby's procedural models: cached materials,
// boxes with metre-scaled UVs (so one tiling material fits any size and many
// boxes can be merged by bake()), canvas sign textures that repaint once the
// Fredoka font arrives, and a few shape helpers.
import { BoxGeometry, CanvasTexture, Color, CylinderGeometry, Group, Mesh, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace } from 'three'
import { fontReady } from '../propkit.js'

export const TAU = Math.PI * 2
export const FONT = 'Fredoka, "Arial Black", sans-serif'

// --- Materials ----------------------------------------------------------------
const mats = new Map()
// Cached MeshStandardMaterial per colour + options, so bake() merges same-looking parts.
export function mat(color, opts = {}) {
  const key = color + JSON.stringify(opts)
  let m = mats.get(key)
  if (!m) {
    m = new MeshStandardMaterial({ color, roughness: 0.7, metalness: 0, ...opts })
    m.userData.base = color
    mats.set(key, m)
  }
  return m
}

// Repaints every cached material first made in a colour of `map` (base colour -> new colour);
// colours left out go back to their own. Baked meshes share these materials, so this is cheap.
export function recolorMats(map) {
  for (const m of mats.values()) {
    const base = m.userData.base
    if (typeof base !== 'string') continue
    const want = map[base] || base
    if (want === (m.userData.shown || base)) continue
    m.color.set(want)
    m.userData.shown = want
  }
}

// --- Geometry -------------------------------------------------------------------
const geos = new Map()
const cachedGeo = (key, make) => geos.get(key) || geos.set(key, make()).get(key)

// Box whose UVs are in metres / tile (tile = 0 keeps the 0..1 face UVs).
export function box(w, h, d, tileU = 0, tileV = tileU) {
  const key = `b${w}|${h}|${d}|${tileU}|${tileV}`
  return cachedGeo(key, () => {
    const g = new BoxGeometry(w, h, d)
    if (tileU) {
      const uv = g.attributes.uv
      // Face order: +x, -x, +y, -y, +z, -z; 4 vertices each.
      const sizes = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]]
      for (let f = 0; f < 6; f++) {
        for (let v = 0; v < 4; v++) {
          const i = f * 4 + v
          uv.setXY(i, (uv.getX(i) * sizes[f][0]) / tileU, (uv.getY(i) * sizes[f][1]) / tileV)
        }
      }
    }
    return g
  })
}
export function cyl(rt, rb, h, seg = 16, open = false) {
  return cachedGeo(`c${rt}|${rb}|${h}|${seg}|${open}`, () => new CylinderGeometry(rt, rb, h, seg, 1, open))
}

// Adds a mesh to `parent` (no shadows by default: static props are baked later).
export function add(parent, geo, material, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) {
  const m = new Mesh(geo, material)
  m.position.set(x, y, z)
  m.rotation.set(rx, ry, rz)
  parent.add(m)
  return m
}

// Freezes a static subtree: no per-frame matrix recomputation.
export function freeze(root) {
  root.updateMatrixWorld(true)
  root.traverse((o) => {
    o.matrixAutoUpdate = false
  })
  return root
}

export function shadows(root, cast = true, receive = true) {
  root.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = cast
      o.receiveShadow = receive
    }
  })
  return root
}

// --- Canvas textures ---------------------------------------------------------------
// draw(ctx, w, h) paints the canvas; it runs now and again once Fredoka has loaded.
// Returns the texture, with .repaint() to redraw on demand (leaderboards, timers).
export function canvasTexture(w, h, draw, { repeat = false } = {}) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')
  const tex = new CanvasTexture(c)
  tex.colorSpace = SRGBColorSpace
  tex.anisotropy = 4
  if (repeat) tex.wrapS = tex.wrapT = RepeatWrapping
  tex.repaint = () => {
    ctx.clearRect(0, 0, w, h)
    draw(ctx, w, h)
    tex.needsUpdate = true
  }
  tex.repaint()
  fontReady.then(() => tex.repaint())
  return tex
}

// Outlined bold text centred at (x, y); `fill` may be a gradient.
export function outlined(ctx, text, x, y, px, fill = '#fff', stroke = '#0d1b3d', width = px * 0.16, weight = 700) {
  ctx.font = `${weight} ${px}px ${FONT}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  if (stroke) {
    ctx.lineWidth = width
    ctx.strokeStyle = stroke
    ctx.strokeText(text, x, y)
  }
  ctx.fillStyle = fill
  ctx.fillText(text, x, y)
}

// Shrinks `px` until `text` fits `maxW`.
export function fitPx(ctx, text, px, maxW, weight = 700) {
  ctx.font = `${weight} ${px}px ${FONT}`
  const w = ctx.measureText(text).width
  return w > maxW ? Math.floor((px * maxW) / w) : px
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

// Rainbow fill for "FREE REWARD"-style headings.
export function rainbow(ctx, x0, x1) {
  const g = ctx.createLinearGradient(x0, 0, x1, 0)
  ;['#ff5b5b', '#ffb13b', '#ffe94a', '#5ff07a', '#4ad7ff', '#9a7bff', '#ff6ad5'].forEach((c, i, a) => g.addColorStop(i / (a.length - 1), c))
  return g
}

// Vertical stripes canvas (awnings, counters).
export function stripes(a, b, n = 8, w = 128, h = 64) {
  return canvasTexture(w, h, (ctx) => {
    const sw = w / n
    for (let i = 0; i < n; i++) {
      ctx.fillStyle = i % 2 ? b : a
      ctx.fillRect(i * sw, 0, sw + 1, h)
    }
    const g = ctx.createLinearGradient(0, 0, 0, h)
    g.addColorStop(0, 'rgba(255,255,255,0.15)')
    g.addColorStop(1, 'rgba(0,0,0,0.12)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, w, h)
  })
}

export const color = (c) => new Color(c)

// Seeded random helpers.
export function rng(seed) {
  let a = seed >>> 0
  const r = () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  r.range = (lo, hi) => lo + r() * (hi - lo)
  r.pick = (arr) => arr[Math.floor(r() * arr.length)]
  return r
}

export const group = (x = 0, y = 0, z = 0, ry = 0) => {
  const g = new Group()
  g.position.set(x, y, z)
  g.rotation.y = ry
  return g
}

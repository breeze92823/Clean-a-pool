// The city block around the plaza: asphalt streets with markings and
// crosswalks, sidewalks, the herringbone plaza, and rows of snowy brick
// buildings with shop fronts, awnings, chimneys and water tanks. All of it is
// baked to one mesh per material (~20 draw calls for the whole skyline).
import { Group, Mesh, MeshStandardMaterial, PlaneGeometry, RepeatWrapping, Vector2 } from 'three'
import { bake } from '../bake.js'
import { fbm, heightToNormal, mulberry32 } from '../textures.js'
import { solidBox } from '../propkit.js'
import { BOUNDS, DEPOT, PLAZA, ROAD } from './data.js'
import { add, box, canvasTexture, cyl, freeze, mat, rng, roundRect, stripes } from './kit.js'

const SNOW = () => mat('#f3f7ff', { roughness: 0.95 })

// --- Textures --------------------------------------------------------------------
function paintAsphalt(size = 256) {
  const n = fbm(size, 16, 4, 77)
  const c = document.createElement('canvas')
  c.width = c.height = size
  const ctx = c.getContext('2d')
  const img = ctx.createImageData(size, size)
  for (let i = 0; i < size * size; i++) {
    const v = 58 + n[i] * 40
    img.data[i * 4] = v
    img.data[i * 4 + 1] = v + 2
    img.data[i * 4 + 2] = v + 8
    img.data[i * 4 + 3] = 255
  }
  ctx.putImageData(img, 0, 0)
  return c
}

// Herringbone pavers (the plaza): 512 px = 4 m.
function paintHerringbone(size = 512) {
  const c = document.createElement('canvas')
  c.width = c.height = size
  const ctx = c.getContext('2d')
  const rand = mulberry32(31)
  ctx.fillStyle = '#6f747c'
  ctx.fillRect(0, 0, size, size)
  const u = size / 4 // brick = 2u x 1u; the herringbone lattice repeats every 4u
  const height = new Float32Array(size * size)
  const tones = ['#a7abb2', '#9da1a9', '#b2b5bb', '#989ca4', '#a3a7ae']
  // Pairs (horizontal + vertical brick) on the lattice (u, u) x (4u, 0).
  for (let k = -8; k < 8; k++) {
    for (let m = -3; m < 3; m++) {
      const x = k * u + m * 4 * u
      const y = k * u
      for (const [bx, by, w, h] of [
        [x, y, 2 * u, u],
        [x, y + u, u, 2 * u],
      ]) {
        ctx.fillStyle = tones[Math.floor(rand() * tones.length)]
        for (const ox of [-size, 0, size]) for (const oy of [-size, 0, size]) ctx.fillRect(bx + ox + 3, by + oy + 3, w - 6, h - 6)
      }
    }
  }
  // Speckle.
  const img = ctx.getImageData(0, 0, size, size)
  const n = fbm(size, 64, 2, 32)
  for (let i = 0; i < size * size; i++) {
    const k = 0.9 + n[i] * 0.2
    img.data[i * 4] *= k
    img.data[i * 4 + 1] *= k
    img.data[i * 4 + 2] *= k
    height[i] = img.data[i * 4] > 120 ? 1 : 0
  }
  ctx.putImageData(img, 0, 0)
  return { color: c, normal: heightToNormal(height, size, 1.2) }
}

// Brick facade tile: one window bay, 4 m wide x 3.5 m storey. Returns colour + lit (emissive).
function paintBrick(wall, mortar, frame, glass, seed) {
  const W = 128
  const H = 112
  const rand = mulberry32(seed)
  const mk = () => {
    const c = document.createElement('canvas')
    c.width = W
    c.height = H
    return c
  }
  const color = mk()
  const lit = mk()
  const ctx = color.getContext('2d')
  ctx.fillStyle = mortar
  ctx.fillRect(0, 0, W, H)
  const bh = 7
  for (let y = 0, r = 0; y < H; y += bh, r++) {
    for (let x = r % 2 ? -8 : 0; x < W; x += 16) {
      const k = 0.88 + rand() * 0.2
      ctx.fillStyle = wall
      ctx.globalAlpha = 1
      ctx.fillRect(x + 1, y + 1, 14, bh - 2)
      ctx.fillStyle = k > 1 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.1)'
      ctx.fillRect(x + 1, y + 1, 14, bh - 2)
    }
  }
  // Window.
  const wx = 34
  const wy = 22
  const ww = 60
  const wh = 66
  ctx.fillStyle = 'rgba(0,0,0,0.35)'
  ctx.fillRect(wx - 4, wy - 4, ww + 8, wh + 10)
  ctx.fillStyle = frame
  ctx.fillRect(wx - 3, wy - 3, ww + 6, wh + 6)
  const g = ctx.createLinearGradient(0, wy, 0, wy + wh)
  g.addColorStop(0, '#d6ecff')
  g.addColorStop(0.3, glass)
  g.addColorStop(1, glass)
  ctx.fillStyle = g
  ctx.fillRect(wx, wy, ww, wh)
  ctx.fillStyle = frame
  ctx.fillRect(wx + ww / 2 - 2, wy, 4, wh)
  ctx.fillRect(wx, wy + wh * 0.4, ww, 4)
  ctx.fillStyle = '#e9e4da' // sill
  ctx.fillRect(wx - 6, wy + wh + 3, ww + 12, 6)
  ctx.fillStyle = '#d8d2c6' // lintel
  ctx.fillRect(wx - 4, wy - 10, ww + 8, 6)
  const l = lit.getContext('2d')
  l.fillStyle = '#000'
  l.fillRect(0, 0, W, H)
  if (rand() < 0.5) {
    l.fillStyle = '#ffd99a'
    l.fillRect(wx, wy, ww, wh)
  }
  return { color, lit }
}

function texFrom(canvas, srgb = true) {
  return canvasTexture(canvas.width, canvas.height, (ctx) => ctx.drawImage(canvas, 0, 0), { repeat: true })
}

// Shop front tile: 4 m wide x 4 m tall (ground floor).
const shopTex = () =>
  canvasTexture(128, 128, (ctx) => {
    ctx.fillStyle = '#2a3242'
    ctx.fillRect(0, 0, 128, 128)
    const g = ctx.createLinearGradient(0, 30, 0, 128)
    g.addColorStop(0, '#9fd2ff')
    g.addColorStop(1, '#3b6c9e')
    ctx.fillStyle = g
    ctx.fillRect(8, 36, 112, 88)
    ctx.fillStyle = '#ffe7b0'
    ctx.globalAlpha = 0.35
    ctx.fillRect(14, 80, 100, 40)
    ctx.globalAlpha = 1
    ctx.fillStyle = '#2a3242'
    ctx.fillRect(62, 36, 4, 88)
    ctx.fillStyle = '#f5efe0'
    ctx.fillRect(0, 0, 128, 26) // sign band
    ctx.fillStyle = '#c94b3c'
    roundRect(ctx, 20, 5, 88, 16, 4)
    ctx.fill()
  }, { repeat: true })

// --- Buildings -----------------------------------------------------------------------
const STYLES = [
  { wall: '#a8473c', mortar: '#cdb9a8', frame: '#f4efe6', glass: '#3c6a9e' }, // red brick
  { wall: '#c2724a', mortar: '#dccab6', frame: '#ffffff', glass: '#45709f' }, // orange brick
  { wall: '#8b939f', mortar: '#b9bfc8', frame: '#f6f6f6', glass: '#355d8c' }, // grey
  { wall: '#d9c9a5', mortar: '#ece2cc', frame: '#ffffff', glass: '#4a77a6' }, // cream
  { wall: '#7f9a8a', mortar: '#b9c9bd', frame: '#f4f4f4', glass: '#3a6491' }, // sage
  { wall: '#7d8fa8', mortar: '#b5c1d2', frame: '#ffffff', glass: '#2f5684' }, // slate blue
]
const AWNINGS = [
  ['#e0473f', '#ffffff'],
  ['#2b8fe0', '#ffffff'],
  ['#27a86b', '#ffffff'],
  ['#f2b632', '#ffffff'],
  ['#e05c9a', '#ffffff'],
]

function buildingMaterials() {
  return STYLES.map((s, i) => {
    const p = paintBrick(s.wall, s.mortar, s.frame, s.glass, 100 + i)
    const map = texFrom(p.color)
    const emissiveMap = texFrom(p.lit)
    return new MeshStandardMaterial({ map, emissiveMap, emissive: '#000000', roughness: 0.9 })
  })
}

// One building at (x, z) with its front facing `face` (radians, 0 = +Z).
function building(root, mats, x, z, w, d, floors, face, r, detail) {
  const g = new Group()
  g.position.set(x, 0, z)
  g.rotation.y = face
  root.add(g)
  const style = Math.floor(r() * mats.length)
  const H = 4 + floors * 3.5
  // Upper floors: facade tile 4 m x 3.5 m, offset up by the 4 m shop floor.
  const upper = add(g, box(w, H - 4, d, 4, 3.5), mats[style], 0, 4 + (H - 4) / 2, 0)
  upper.userData.facade = true
  // Ground floor: shop fronts.
  add(g, box(w - 0.2, 4, d - 0.2, 4, 4), detail.shop, 0, 2, 0)
  // Cornice + snowy roof.
  add(g, box(w + 0.5, 0.5, d + 0.5), mat('#e9e4da'), 0, H + 0.1, 0)
  add(g, box(w + 0.3, 0.5, d + 0.3), SNOW(), 0, H + 0.55, 0)
  // Awnings along the front (local +Z), one per 4 m bay, some missing.
  if (detail.full) {
    const bays = Math.floor(w / 4)
    const aw = AWNINGS[Math.floor(r() * AWNINGS.length)]
    const awMat = detail.awning(aw)
    for (let b = 0; b < bays; b++) {
      if (r() < 0.25) continue
      const ax = -w / 2 + 2 + b * 4 + (w - bays * 4) / 2
      const a = add(g, box(3.6, 0.12, 1.6), awMat, ax, 3.6, d / 2 + 0.7)
      a.rotation.x = 0.4
    }
    // Roof clutter.
    if (r() < 0.55) {
      const tx = (r() - 0.5) * (w - 4)
      const tz = (r() - 0.5) * (d - 4)
      add(g, cyl(1.3, 1.3, 2.4, 10), mat('#6b4a32'), tx, H + 2.4, tz)
      add(g, cyl(0.3, 1.45, 0.9, 10), mat('#4f3626'), tx, H + 4.05, tz)
      add(g, cyl(1.5, 1.5, 0.3, 10), SNOW(), tx, H + 3.7, tz)
      for (const [lx, lz] of [[-0.9, -0.9], [0.9, -0.9], [-0.9, 0.9], [0.9, 0.9]]) add(g, box(0.15, 1.2, 0.15), mat('#3b3b3b'), tx + lx, H + 0.9, tz + lz)
    }
    if (r() < 0.7) {
      const cx = (r() - 0.5) * (w - 2)
      add(g, box(0.9, 2.2, 0.9), mat('#8c3b30'), cx, H + 1.4, -d / 2 + 1.2)
      add(g, box(1.05, 0.3, 1.05), SNOW(), cx, H + 2.6, -d / 2 + 1.2)
    }
  }
  return g
}

// A row of buildings along a line, front facing the plaza.
function row(root, mats, detail, seed, from, to, depthAt, face, floorsRange, full = true) {
  const r = rng(seed)
  const dir = [to[0] - from[0], to[1] - from[1]]
  const len = Math.hypot(dir[0], dir[1])
  const ux = dir[0] / len
  const uz = dir[1] / len
  let s = 0
  while (s < len - 6) {
    const w = Math.min(len - s, 4 * Math.floor(r.range(3, 6)))
    const d = r.range(12, 18)
    const cx = from[0] + ux * (s + w / 2)
    const cz = from[1] + uz * (s + w / 2)
    // Push back by half the depth (away from the plaza, against the facing).
    const ox = -Math.sin(face) * (d / 2 + depthAt)
    const oz = -Math.cos(face) * (d / 2 + depthAt)
    const floors = Math.floor(r.range(floorsRange[0], floorsRange[1]))
    building(root, mats, cx + ox, cz + oz, w - 0.6, d, floors, face, r, { ...detail, full })
    s += w
  }
}

// --- Streets ---------------------------------------------------------------------------
function streets(root) {
  const asphalt = texFrom(paintAsphalt())
  asphalt.repeat.set(60, 60)
  const roadMat = new MeshStandardMaterial({ map: asphalt, roughness: 0.92 })
  const ground = new Mesh(new PlaneGeometry(480, 480), roadMat)
  ground.rotation.x = -Math.PI / 2
  ground.position.y = -0.15
  ground.receiveShadow = true
  root.add(ground)

  // Plaza (herringbone) slab, its top at y = 0.
  const hb = paintHerringbone()
  const hbMap = texFrom(hb.color)
  const hbNormal = texFrom(hb.normal)
  const w = PLAZA.maxX - PLAZA.minX
  const d = PLAZA.maxZ - PLAZA.minZ
  hbMap.repeat.set(w / 1.6, d / 1.6)
  hbNormal.repeat.set(w / 1.6, d / 1.6)
  hbNormal.colorSpace = ''
  const plaza = new Mesh(new PlaneGeometry(w, d), new MeshStandardMaterial({ map: hbMap, normalMap: hbNormal, normalScale: new Vector2(0.5, 0.5), roughness: 0.85 }))
  plaza.rotation.x = -Math.PI / 2
  plaza.position.set((PLAZA.minX + PLAZA.maxX) / 2, 0.001, (PLAZA.minZ + PLAZA.maxZ) / 2)
  plaza.receiveShadow = true
  plaza.name = 'plazaFloor' // tinted per district (district.js)
  root.add(plaza)

  const deco = new Group()
  const curb = mat('#c9ccd2')
  const side = mat('#a9adb5', { roughness: 0.9 })
  // Plaza curb (the plaza sits 0.15 above the road).
  const cx = (PLAZA.minX + PLAZA.maxX) / 2
  const cz = (PLAZA.minZ + PLAZA.maxZ) / 2
  add(deco, box(w + 0.6, 0.15, d + 0.6), curb, cx, -0.075, cz)
  // Road markings: dashed centre lines + crosswalks on each side.
  const paint = mat('#f2f2ee', { roughness: 0.6 })
  const yellow = mat('#f2c230', { roughness: 0.6 })
  const ringX = PLAZA.maxX + ROAD.width / 2 + 0.3
  const ringZs = PLAZA.maxZ + ROAD.width / 2 + 0.3
  for (let z = -120; z < 120; z += 6) {
    add(deco, box(0.25, 0.02, 3), paint, ringX, -0.14, z)
    add(deco, box(0.25, 0.02, 3), paint, -ringX, -0.14, z)
  }
  for (let x = -120; x < 120; x += 6) add(deco, box(3, 0.02, 0.25), paint, x, -0.14, ringZs)
  for (let i = 0; i < 7; i++) {
    add(deco, box(ROAD.width - 2, 0.02, 0.8), paint, ringX, -0.14, 10 + i * 1.6)
    add(deco, box(ROAD.width - 2, 0.02, 0.8), paint, -ringX, -0.14, 10 + i * 1.6)
    add(deco, box(0.8, 0.02, ROAD.width - 2), paint, -5 + i * 1.6, -0.14, ringZs)
  }
  // Edge lines.
  for (const s of [-1, 1]) {
    add(deco, box(0.2, 0.02, 240), yellow, s * (PLAZA.maxX + 1), -0.14, 0)
    add(deco, box(0.2, 0.02, 240), yellow, s * (PLAZA.maxX + ROAD.width - 0.4), -0.14, 0)
  }
  // Sidewalks in front of the building rows.
  const sw = ROAD.sidewalk
  const outerX = PLAZA.maxX + ROAD.width + sw / 2
  add(deco, box(sw, 0.15, 260), side, outerX, -0.075, 0)
  add(deco, box(sw, 0.15, 260), side, -outerX, -0.075, 0)
  add(deco, box(260, 0.15, sw), side, 0, -0.075, PLAZA.maxZ + ROAD.width + sw / 2)
  add(deco, box(260, 0.15, sw), side, 0, -0.075, DEPOT.back - ROAD.width - sw / 2)
  root.add(bake(freeze(deco)))
  return { outerX: outerX + sw / 2, outerZ: PLAZA.maxZ + ROAD.width + sw, backZ: DEPOT.back - ROAD.width - sw }
}

export function buildCity(scene) {
  const root = new Group()
  root.name = 'city'
  scene.add(root)
  const edges = streets(root)

  const mats = buildingMaterials()
  const awnCache = new Map()
  const detail = {
    shop: new MeshStandardMaterial({ map: shopTex(), roughness: 0.6 }),
    awning: (c) => awnCache.get(c[0]) || awnCache.set(c[0], new MeshStandardMaterial({ map: stripes(c[0], c[1], 8), roughness: 0.8 })).get(c[0]),
  }

  const blocks = new Group()
  const { outerX, outerZ, backZ } = edges
  // Front rows facing the plaza.
  row(blocks, mats, detail, 11, [outerX, -110], [outerX, 110], 0, -Math.PI / 2, [3, 7])
  row(blocks, mats, detail, 12, [-outerX, 110], [-outerX, -110], 0, Math.PI / 2, [3, 7])
  row(blocks, mats, detail, 13, [-outerX + 1, outerZ], [outerX - 1, outerZ], 0, Math.PI, [3, 6])
  row(blocks, mats, detail, 14, [outerX - 1, backZ], [-outerX + 1, backZ], 0, 0, [4, 9])
  // Taller skyline behind, plain (no awnings / clutter).
  row(blocks, mats, detail, 21, [outerX + 30, -130], [outerX + 30, 130], 0, -Math.PI / 2, [6, 12], false)
  row(blocks, mats, detail, 22, [-outerX - 30, 130], [-outerX - 30, -130], 0, Math.PI / 2, [6, 12], false)
  row(blocks, mats, detail, 23, [-outerX - 20, outerZ + 30], [outerX + 20, outerZ + 30], 0, Math.PI, [6, 11], false)
  row(blocks, mats, detail, 24, [outerX + 20, backZ - 30], [-outerX - 20, backZ - 30], 0, 0, [7, 13], false)
  freeze(blocks)
  const baked = bake(blocks, true)
  baked.traverse((o) => {
    if (o.isMesh) o.receiveShadow = true
  })
  root.add(baked)

  // Invisible walls round the walkable area.
  const b = BOUNDS
  solidBox(0.5, 4, (b.maxZ - b.minZ) / 2 + 2, b.minX - 0.5, 4, (b.minZ + b.maxZ) / 2)
  solidBox(0.5, 4, (b.maxZ - b.minZ) / 2 + 2, b.maxX + 0.5, 4, (b.minZ + b.maxZ) / 2)
  solidBox((b.maxX - b.minX) / 2 + 2, 4, 0.5, 0, 4, b.maxZ + 0.5)
  solidBox((b.maxX - b.minX) / 2 + 2, 4, 0.5, 0, 4, b.minZ - 0.5)
  // Ground: plaza slab (top 0) and the road around it (top -0.15).
  solidBox((PLAZA.maxX - PLAZA.minX) / 2, 0.5, (PLAZA.maxZ - PLAZA.minZ) / 2, (PLAZA.minX + PLAZA.maxX) / 2, -0.5, (PLAZA.minZ + PLAZA.maxZ) / 2)
  solidBox(200, 0.5, 200, 0, -0.65, 0)

  return {
    // Lit windows glow at night (0..1).
    setNight(t) {
      for (const m of mats) {
        m.emissive.setScalar(t * 1.4)
      }
    },
  }
}

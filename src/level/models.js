// Procedural models for the pool level: the crew's box truck (walk-in cargo
// bay full of gear), the two-storey house with porches, lattice fences with
// garlands, trees, snowmen, patio sets, the pump shed with its drain valve,
// the wheelie bin, the bucket, rental pedestals and every kind of floating
// trash. Static parts are added to a group that index.js bakes per material.
// Solid boxes are pushed to `solids` ([hx, hy, hz, x, y, z, yaw, pitch], level-local).
import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Euler,
  ExtrudeGeometry,
  Group,
  IcosahedronGeometry,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  RepeatWrapping,
  Shape,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
  Vector3,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { add, box, canvasTexture, cyl, FONT, mat, outlined, rng } from '../lobby/kit.js'
import { BIN, BUCKET, FRONT_FENCE_Z, GATE, HOUSE, POOL, SHED, TRUCK, YARD } from './data.js'

const R = rng(7)
const TAU = Math.PI * 2

// --- Textures (canvas, tiling) -------------------------------------------------------------
function tex(w, h, draw, rep = true) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d'), w, h)
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  t.anisotropy = 4
  if (rep) t.wrapS = t.wrapT = RepeatWrapping
  return t
}
const noiseDots = (g, w, h, n, col, rmax = 2) => {
  for (let i = 0; i < n; i++) {
    g.fillStyle = col(i)
    g.beginPath()
    g.arc(R() * w, R() * h, 0.5 + R() * rmax, 0, TAU)
    g.fill()
  }
}
let T = null
function textures() {
  if (T) return T
  T = {
    snow: tex(256, 256, (g, w, h) => {
      g.fillStyle = '#e9f1fb'
      g.fillRect(0, 0, w, h)
      for (let i = 0; i < 40; i++) {
        const r = g.createRadialGradient(R() * w, R() * h, 0, R() * w, R() * h, 30 + R() * 50)
        r.addColorStop(0, 'rgba(190,210,235,0.22)')
        r.addColorStop(1, 'rgba(190,210,235,0)')
        g.fillStyle = r
        g.fillRect(0, 0, w, h)
      }
      noiseDots(g, w, h, 500, () => (R() < 0.5 ? 'rgba(255,255,255,0.9)' : 'rgba(170,195,225,0.35)'), 1.2)
    }),
    siding: tex(256, 256, (g, w, h) => {
      for (let i = 0; i < 8; i++) {
        const y = (i * h) / 8
        const l = 168 + R() * 18
        g.fillStyle = `rgb(${l - 14},${l - 4},${l + 12})`
        g.fillRect(0, y, w, h / 8)
        g.fillStyle = 'rgba(40,60,90,0.35)'
        g.fillRect(0, y + h / 8 - 3, w, 3)
        g.fillStyle = 'rgba(255,255,255,0.25)'
        g.fillRect(0, y, w, 2)
        for (let k = 0; k < 6; k++) {
          g.fillStyle = 'rgba(80,100,140,0.12)'
          g.fillRect(R() * w, y + 4 + R() * 20, 30 + R() * 60, 1.5)
        }
      }
    }),
    planks: tex(256, 256, (g, w, h) => {
      for (let i = 0; i < 6; i++) {
        const x = (i * w) / 6
        const l = 176 + R() * 20
        g.fillStyle = `rgb(${l},${l - 28},${l - 70})`
        g.fillRect(x, 0, w / 6, h)
        for (let k = 0; k < 14; k++) {
          g.strokeStyle = `rgba(120,80,40,${0.1 + R() * 0.15})`
          g.beginPath()
          const xx = x + R() * (w / 6)
          g.moveTo(xx, 0)
          g.bezierCurveTo(xx + 6, h * 0.3, xx - 6, h * 0.6, xx + 3, h)
          g.stroke()
        }
        g.fillStyle = 'rgba(70,45,20,0.45)'
        g.fillRect(x, 0, 2, h)
      }
    }),
    lattice: tex(128, 128, (g, w, h) => {
      g.clearRect(0, 0, w, h)
      g.strokeStyle = '#d8c39a'
      g.lineWidth = 9
      for (let i = -2; i < 4; i++) {
        g.beginPath()
        g.moveTo(i * 64, 0)
        g.lineTo(i * 64 + 128, 128)
        g.stroke()
        g.beginPath()
        g.moveTo(i * 64 + 128, 0)
        g.lineTo(i * 64, 128)
        g.stroke()
      }
      g.strokeStyle = 'rgba(120,90,50,0.5)'
      g.lineWidth = 2
      for (let i = -2; i < 4; i++) {
        g.beginPath()
        g.moveTo(i * 64 + 4, 0)
        g.lineTo(i * 64 + 132, 128)
        g.stroke()
      }
    }),
    concrete: tex(256, 256, (g, w, h) => {
      g.fillStyle = '#b9c3cf'
      g.fillRect(0, 0, w, h)
      noiseDots(g, w, h, 900, () => `rgba(${R() < 0.5 ? '90,100,115' : '235,240,248'},0.18)`, 1.4)
      g.strokeStyle = 'rgba(70,80,95,0.55)'
      g.lineWidth = 3
      g.strokeRect(1, 1, w - 2, h - 2)
    }),
    plate: tex(128, 128, (g, w, h) => {
      g.fillStyle = '#8d98a6'
      g.fillRect(0, 0, w, h)
      for (let y = 0; y < 8; y++)
        for (let x = 0; x < 8; x++) {
          const cx = x * 16 + (y % 2) * 8 + 4
          const cy = y * 16 + 8
          g.save()
          g.translate(cx, cy)
          g.rotate(((x + y) % 2 ? 1 : -1) * 0.7)
          g.fillStyle = '#b7c1cd'
          g.fillRect(-6, -1.6, 12, 3.2)
          g.fillStyle = 'rgba(40,50,60,0.4)'
          g.fillRect(-6, 1.6, 12, 1.2)
          g.restore()
        }
    }),
    brick: tex(256, 256, (g, w, h) => {
      g.fillStyle = '#5b6470'
      g.fillRect(0, 0, w, h)
      for (let r = 0; r < 8; r++)
        for (let c = -1; c < 5; c++) {
          const l = 105 + R() * 30
          g.fillStyle = `rgb(${l},${l + 6},${l + 18})`
          g.fillRect(c * 64 + (r % 2) * 32 + 3, r * 32 + 3, 58, 26)
        }
    }),
    peg: tex(128, 128, (g, w, h) => {
      g.fillStyle = '#4e6273'
      g.fillRect(0, 0, w, h)
      g.fillStyle = '#26323d'
      for (let y = 8; y < h; y += 16) for (let x = 8; x < w; x += 16) g.fillRect(x - 2, y - 2, 4, 4)
    }),
  }
  return T
}
const tiled = (t, ru, rv) => {
  const c = t.clone()
  c.repeat.set(ru, rv)
  c.needsUpdate = true
  return c
}

// --- Shared materials -------------------------------------------------------------------------
const M = {
  white: mat('#f4f7fb'),
  trim: mat('#ffffff', { roughness: 0.5 }),
  dark: mat('#1f2a38'),
  glass: mat('#2a3f5c', { roughness: 0.15, metalness: 0.3 }),
  roof: mat('#4b5563'),
  snowCap: mat('#f8fbff', { roughness: 0.9 }),
  wood: mat('#8a5a32'),
  woodDark: mat('#5d3b20'),
  leaf: mat('#3f8f4a', { flatShading: true }),
  leafDark: mat('#2f7a3f', { flatShading: true }),
  pine: mat('#2d7a45', { flatShading: true }),
  red: mat('#d8333a'),
  gold: mat('#ffc634', { metalness: 0.4, roughness: 0.35 }),
  metal: mat('#9aa6b4', { metalness: 0.6, roughness: 0.35 }),
  blackMetal: mat('#1c2430', { metalness: 0.4, roughness: 0.5 }),
  rubber: mat('#14181f', { roughness: 0.9 }),
  blue: mat('#2b6fd6'),
  teal: mat('#1f9fa6'),
  orange: mat('#f08a24'),
  yellow: mat('#ffd23f'),
  green: mat('#3fbf6a'),
  carrot: mat('#ff8a2a'),
  lamp: new MeshBasicMaterial({ color: '#fff3c4' }),
}

// --- Helpers ------------------------------------------------------------------------------------
export const solid = (solids, hx, hy, hz, x, y, z, yaw = 0, pitch = 0) => solids.push([hx, hy, hz, x, y, z, yaw, pitch])
// The shed roof's snow has its own material so non-winter locations can hide it after baking.
export const SHED_SNOW = mat('#f8fbff', { roughness: 0.91 })
// Gable roof prism: ridge along X, `w` wide (x), `d` deep (z), `h` tall.
function gable(w, d, h) {
  const s = new Shape()
  s.moveTo(-d / 2, 0)
  s.lineTo(d / 2, 0)
  s.lineTo(0, h)
  s.closePath()
  const g = new ExtrudeGeometry(s, { depth: w, bevelEnabled: false })
  g.rotateY(Math.PI / 2)
  g.translate(-w / 2, 0, 0)
  return g
}
// Roof as two slabs (with thickness) + snow on top.
export function roof(parent, w, d, h, x, y, z, roofMat = M.roof, snow = true, gableMat = mat('#dfe6ee'), snowMat = M.snowCap) {
  const slope = Math.atan2(h, d / 2)
  const len = Math.hypot(h, d / 2) + 0.35
  for (const s of [-1, 1]) {
    const m = add(parent, box(w + 0.6, 0.22, len), roofMat, x, y + h / 2, z + (s * d) / 4, 0, s * slope)
    m.castShadow = true
    if (snow) add(parent, box(w + 0.4, 0.2, len * 0.82), snowMat, x, y + h / 2 + 0.2 * Math.cos(slope), z + (s * d) / 4 - s * 0.12, 0, s * slope)
  }
  add(parent, gable(w - 0.05, d - 0.1, h - 0.1), gableMat, x, y, z)
}
export function windowAt(parent, x, y, z, ry, w = 1.4, h = 1.6) {
  const g = new Group()
  g.position.set(x, y, z)
  g.rotation.y = ry
  add(g, box(w + 0.24, h + 0.24, 0.12), M.trim, 0, 0, 0.02)
  add(g, box(w, h, 0.14), M.glass, 0, 0, 0.04)
  add(g, box(0.08, h, 0.16), M.trim, 0, 0, 0.05)
  add(g, box(w, 0.08, 0.16), M.trim, 0, 0, 0.05)
  add(g, box(w + 0.4, 0.1, 0.25), M.trim, 0, -h / 2 - 0.12, 0.1)
  parent.add(g)
  return g
}

// --- Ground: snow everywhere but the pool hole; concrete patios + walks --------------------------
// The snow around the hole depends on the pool shape (POOL is live), so it is built with each
// pool type's own kit (index.js) via buildSnow, not by buildGround.
// One shared ground material for every pool kit: each location swaps its map (scenery.js setGround).
let snowMat = null
export function groundMaterial() {
  return snowMat || (snowMat = new MeshStandardMaterial({ map: tiled(textures().snow, 1, 1), roughness: 0.95 }))
}
export function buildSnow(parent) {
  const snow = groundMaterial()
  const rects = [
    [-90, 90, -90, POOL.z0],
    [-90, 90, POOL.z1, 90],
    [-90, POOL.x0, POOL.z0, POOL.z1],
    [POOL.x1, 90, POOL.z0, POOL.z1],
  ]
  for (const [x0, x1, z0, z1] of rects) {
    const g = new PlaneGeometry(x1 - x0, z1 - z0)
    g.rotateX(-Math.PI / 2)
    const uv = g.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * (x1 - x0)) / 9, (uv.getY(i) * (z1 - z0)) / 9)
    const m = add(parent, g, snow, (x0 + x1) / 2, 0, (z0 + z1) / 2)
    m.receiveShadow = true
  }
}
export function buildGround(parent) {
  const t = textures()
  const con = (w, d, x, z, r = 2.4) => {
    const m = new MeshStandardMaterial({ map: tiled(t.concrete, w / r, d / r), roughness: 0.8 })
    const p = add(parent, box(w, 0.06, d), m, x, 0.03, z)
    p.receiveShadow = true
  }
  con(3.4, FRONT_FENCE_Z - HOUSE.z0 + 9.5, 0, (FRONT_FENCE_Z + HOUSE.z0 - 2) / 2 - 2.8) // front walk
  con(4, 9, 0, FRONT_FENCE_Z - 4.5) // driveway to the street
  con(20, 4.4, -1, HOUSE.z1 + 2.2) // back porch slab
  con(5, 20, 14.5, -7) // side path to the backyard
  // Street.
  const road = add(parent, box(160, 0.04, 14), mat('#3b4452', { roughness: 0.9 }), 0, 0.01, TRUCK.z - 2)
  road.receiveShadow = true
  for (let x = -70; x < 70; x += 6) add(parent, box(3, 0.05, 0.25), mat('#f4e27a'), x, 0.02, TRUCK.z - 6)
  add(parent, box(160, 0.18, 0.5), mat('#c9d2dd'), 0, 0.09, TRUCK.z + 5.2) // curb
}

// --- Truck -------------------------------------------------------------------------------------------
// The cargo bay floor is at y = 1, its doorway faces +Z. Spawn is inside.
export const TRUCK_PAINT = new MeshStandardMaterial({ color: '#f2f5f9', roughness: 0.7 })
export function buildTruck(parent, solids) {
  const t = textures()
  const g = new Group()
  const z0 = TRUCK.z - 3.6 // front wall of the cargo bay
  const z1 = TRUCK.z + 3.1 // back opening
  const W = 3.4
  const H = 2.9
  const zc = (z0 + z1) / 2
  const L = z1 - z0
  // Chassis + wheels.
  add(g, box(W - 0.4, 0.5, L + 3.6), M.blackMetal, 0, 0.55, zc - 1.6)
  for (const z of [z0 - 2.1, z1 - 1.2, z1 - 2.6]) for (const s of [-1, 1]) {
    const wheel = add(g, cyl(0.55, 0.55, 0.45, 18), M.rubber, s * 1.45, 0.55, z, 0, 0, Math.PI / 2)
    wheel.castShadow = true
    add(g, cyl(0.28, 0.28, 0.47, 10), M.metal, s * 1.45, 0.55, z, 0, 0, Math.PI / 2)
  }
  // Cargo box: floor (diamond plate inside), walls, roof.
  const floorMat = new MeshStandardMaterial({ map: tiled(t.plate, 3, 6), roughness: 0.5, metalness: 0.5 })
  add(g, box(W - 0.2, 0.12, L), floorMat, 0, 1, zc)
  // Its own material: the cargo box's paint is a cosmetic (TRUCK_PAINT.color.set).
  const outer = TRUCK_PAINT
  const inner = mat('#dfe5ec')
  for (const s of [-1, 1]) {
    add(g, box(0.1, H, L), outer, s * (W / 2), 1 + H / 2, zc).castShadow = true
    add(g, box(0.04, H - 0.1, L - 0.1), inner, s * (W / 2 - 0.07), 1 + H / 2, zc)
    // Livery: blue stripe + wave + text panel.
    add(g, box(0.02, 0.45, L - 0.4), mat('#2b6fd6'), s * (W / 2 + 0.06), 1.5, zc)
    add(g, box(0.02, 0.14, L - 0.4), mat('#5fd3ff'), s * (W / 2 + 0.06), 1.84, zc)
    const sign = canvasTexture(512, 160, (c, w, h) => {
      outlined(c, 'SPLASH CREW', w / 2, h * 0.42, 78, '#2b6fd6', '#ffffff', 10)
      outlined(c, 'pool care  ·  since forever', w / 2, h * 0.8, 34, '#1f9fa6', '#ffffff', 6)
    })
    const sm = new Mesh(new PlaneGeometry(4.2, 1.3), new MeshBasicMaterial({ map: sign, transparent: true }))
    sm.position.set(s * (W / 2 + 0.08), 2.75, zc)
    sm.rotation.y = s * (Math.PI / 2)
    g.add(sm)
  }
  add(g, box(W, 0.12, L), outer, 0, 1 + H, zc).castShadow = true
  add(g, box(W, H, 0.1), outer, 0, 1 + H / 2, z0)
  // Rear frame + swung-open doors + rear bumper with lights.
  for (const s of [-1, 1]) {
    add(g, box(0.18, H, 0.18), mat('#c8d0da'), s * (W / 2 - 0.05), 1 + H / 2, z1)
    const door = new Group()
    door.position.set(s * (W / 2), 1 + H / 2, z1 + 0.05)
    door.rotation.y = s * 1.95
    add(door, box(0.06, H - 0.1, W / 2), outer, 0, 0, W / 4)
    add(door, box(0.08, 0.3, W / 2 - 0.3), mat('#2b6fd6'), 0, -0.6, W / 4)
    add(door, box(0.1, 0.06, 0.4), M.metal, s * 0.05, 0, W / 2 - 0.2)
    g.add(door)
    add(g, box(0.4, 0.22, 0.08), new MeshBasicMaterial({ color: '#ff3b3b' }), s * 1.3, 0.75, z1 + 0.25)
  }
  add(g, box(W, 0.22, 0.4), mat('#c8d0da'), 0, 1 + H, z1)
  add(g, box(W - 0.4, 0.18, 0.3), M.blackMetal, 0, 0.62, z1 + 0.2)
  // Yellow safety edge + ramp to the ground.
  add(g, box(W - 0.3, 0.13, 0.2), M.yellow, 0, 1.02, z1 - 0.1)
  const rampLen = 3.8
  const pitch = Math.atan2(1, rampLen)
  const ramp = add(g, box(2.6, 0.1, Math.hypot(1, rampLen)), floorMat, 0, 0.5, z1 + rampLen / 2, 0, pitch)
  ramp.receiveShadow = true
  for (const s of [-1, 1]) add(g, box(0.1, 0.12, Math.hypot(1, rampLen)), M.yellow, s * 1.25, 0.56, z1 + rampLen / 2, 0, pitch)
  // Cab.
  const cabZ = z0 - 1.5
  const cab = mat('#2b6fd6')
  add(g, box(W - 0.1, 1.9, 2.6), cab, 0, 1.85, cabZ).castShadow = true
  add(g, box(W - 0.1, 0.9, 1.0), cab, 0, 1.3, cabZ - 1.6)
  add(g, box(W - 0.3, 0.9, 0.06), M.glass, 0, 2.3, cabZ - 1.31)
  for (const s of [-1, 1]) {
    add(g, box(0.06, 0.8, 1.4), M.glass, s * (W / 2 - 0.02), 2.3, cabZ)
    add(g, box(0.1, 0.3, 0.3), new MeshBasicMaterial({ color: '#fff7d6' }), s * 1.2, 1.35, cabZ - 2.12)
    add(g, box(0.12, 0.35, 0.12), M.blackMetal, s * (W / 2 + 0.15), 2.4, cabZ - 0.9)
  }
  add(g, box(W - 0.5, 0.35, 0.1), M.metal, 0, 1.0, cabZ - 2.12)
  // --- Interior gear ---
  const shelfMat = mat('#8fa0b2', { metalness: 0.5, roughness: 0.4 })
  const tealShelf = mat('#2bb3b8')
  const yz = W / 2 - 0.42
  for (const s of [-1, 1]) {
    // Shelving unit along each wall (posts + 3 boards).
    for (const z of [z0 + 0.3, z0 + 2.3, z0 + 4.3]) for (const dz of [0, 1.8]) add(g, box(0.05, 2.5, 0.05), shelfMat, s * (W / 2 - 0.15), 2.25, z + dz)
    for (const y of [1.5, 2.3, 3.1]) add(g, box(0.5, 0.05, 5.8), s < 0 ? shelfMat : tealShelf, s * yz, y, z0 + 3.2)
  }
  // Shelf contents: bins, bottles, sponges, brushes, rolls.
  const binCols = ['#e8573f', '#3fbf6a', '#ffd23f', '#2bb3b8']
  for (let i = 0; i < 6; i++) {
    const s = i % 2 ? 1 : -1
    const z = z0 + 0.8 + Math.floor(i / 2) * 1.9
    add(g, box(0.46, 0.34, 0.8), mat(binCols[i % 4]), s * yz, 1.7, z)
    add(g, box(0.3, 0.06, 0.12), M.yellow, s * (yz - 0.24), 1.75, z)
  }
  for (let i = 0; i < 9; i++) {
    const s = i % 2 ? -1 : 1
    const z = z0 + 0.6 + i * 0.6
    const b = add(g, cyl(0.11, 0.12, 0.42, 10), M.white, s * yz, 2.55, z)
    add(g, cyl(0.115, 0.115, 0.12, 10), M.teal, s * yz, 2.5, z)
    add(g, cyl(0.05, 0.05, 0.08, 8), M.teal, s * yz, 2.8, z)
    b.castShadow = false
  }
  for (let i = 0; i < 4; i++) {
    add(g, box(0.36, 0.12, 0.24), M.yellow, -yz, 3.2, z0 + 1 + i * 1.2)
    add(g, box(0.36, 0.04, 0.24), M.green, -yz, 3.14, z0 + 1 + i * 1.2)
    add(g, box(0.3, 0.12, 0.46), mat('#a8d8b0'), yz, 3.2, z0 + 1 + i * 1.3)
    add(g, box(0.3, 0.1, 0.46), M.white, yz, 3.1, z0 + 1 + i * 1.3)
  }
  for (let i = 0; i < 2; i++) {
    const r = add(g, cyl(0.22, 0.22, 0.5, 14), M.teal, yz, 1.36, z0 + 4.4 + i * 0.6, 0, 0, Math.PI / 2)
    add(g, cyl(0.1, 0.1, 0.52, 10), mat('#f06a4a'), yz, 1.36, z0 + 4.4 + i * 0.6, 0, 0, Math.PI / 2)
    r.castShadow = false
  }
  // Pegboard + first-aid box on the front wall, workbench with a pressure washer.
  const peg = new MeshStandardMaterial({ map: tiled(t.peg, 2, 1.4) })
  add(g, box(2.2, 1.5, 0.04), peg, 0, 2.6, z0 + 0.08)
  add(g, box(0.5, 0.5, 0.12), M.white, 0.75, 2.9, z0 + 0.12)
  add(g, box(0.28, 0.08, 0.14), M.green, 0.75, 2.9, z0 + 0.2)
  add(g, box(0.08, 0.28, 0.14), M.green, 0.75, 2.9, z0 + 0.2)
  add(g, box(0.7, 0.85, 0.08), mat('#1f9fa6'), -0.55, 2.4, z0 + 0.12)
  add(g, box(1.4, 0.06, 0.7), mat('#e6c48a'), 0, 1.85, z0 + 0.55)
  for (const s of [-1, 1]) add(g, box(0.05, 0.85, 0.05), shelfMat, s * 0.65, 1.43, z0 + 0.55)
  add(g, box(0.5, 0.3, 0.3), M.blue, -0.2, 2.03, z0 + 0.55)
  add(g, cyl(0.03, 0.03, 0.7, 6), M.blackMetal, 0.2, 2.1, z0 + 0.55, 0, 0, Math.PI / 2 - 0.2)
  // Ceiling strip light.
  add(g, box(1.6, 0.05, 0.2), M.lamp, 0, 1 + H - 0.08, zc)
  // Trash can + broom + spare net near the door.
  add(g, cyl(0.4, 0.34, 0.9, 14), mat('#26303d'), -1.0, 1.5, z1 - 0.8).castShadow = true
  add(g, cyl(0.42, 0.42, 0.06, 14), mat('#1b232e'), -1.0, 1.96, z1 - 0.8)
  const broom = add(g, cyl(0.025, 0.025, 2.2, 6), M.white, 1.05, 2.1, z1 - 1.2, 0, 0.15, 0.12)
  broom.castShadow = false
  add(g, box(0.6, 0.12, 0.18), mat('#a8d8b0'), 1.15, 1.12, z1 - 1.1)
  parent.add(g)
  // Colliders: floor, walls (inner faces leave room past the shelves), ramp, cab.
  solid(solids, W / 2, 0.5, L / 2, 0, 0.5, zc)
  for (const s of [-1, 1]) solid(solids, 0.35, 1.6, L / 2, s * (W / 2 - 0.25), 2.6, zc)
  solid(solids, W / 2, 0.2, 0.4, 0, 1.2, z0 + 0.2) // workbench edge
  solid(solids, W / 2, 0.3, L / 2, 0, 1 + H + 0.3, zc)
  solid(solids, W / 2, 2, 0.3, 0, 2, z0)
  solid(solids, 1.3, 0.05, Math.hypot(1, rampLen) / 2, 0, 0.47, z1 + rampLen / 2, 0, pitch)
  solid(solids, W / 2, 1.5, 2, 0, 1.5, cabZ - 0.6)
  return { doorZ: z1, rampEnd: z1 + rampLen }
}

// --- House ---------------------------------------------------------------------------------------
export function buildHouse(parent, solids) {
  const t = textures()
  const { x0, x1, z0, z1 } = HOUSE
  const W = x1 - x0
  const D = z1 - z0
  const H = 6.6
  const xc = (x0 + x1) / 2
  const zc = (z0 + z1) / 2
  const siding = new MeshStandardMaterial({ map: tiled(t.siding, W / 3, H / 3), roughness: 0.8 })
  const sideMat = new MeshStandardMaterial({ map: tiled(t.siding, D / 3, H / 3), roughness: 0.8 })
  const g = new Group()
  for (const z of [z0, z1]) add(g, box(W, H, 0.3), siding, xc, H / 2, z).castShadow = true
  for (const x of [x0, x1]) add(g, box(0.3, H, D), sideMat, x, H / 2, zc).castShadow = true
  add(g, box(W, 0.4, 0.5), mat('#9aa7b6'), xc, 0.2, z0) // foundation
  add(g, box(W, 0.4, 0.5), mat('#9aa7b6'), xc, 0.2, z1)
  for (const y of [3.3]) for (const z of [z0, z1]) add(g, box(W + 0.1, 0.15, 0.4), M.trim, xc, y, z)
  // Corner boards.
  for (const x of [x0, x1]) for (const z of [z0, z1]) add(g, box(0.4, H, 0.4), M.trim, x, H / 2, z)
  roof(g, W + 0.6, D + 1.2, 3.4, xc, H, zc)
  // Dormers on the front slope.
  for (const x of [-4.5, 4.5]) {
    add(g, box(2.4, 1.8, 1.8), siding, x, H + 1.1, z0 + 1.6)
    roof(g, 2.6, 2.4, 1.0, x, H + 2, z0 + 1.6)
    windowAt(g, x, H + 1.1, z0 + 0.68, Math.PI, 1.3, 1.1)
  }
  add(g, box(1.1, 2.4, 1.1), mat('#7b5848'), 6.5, H + 2.4, zc + 1) // chimney
  add(g, box(1.3, 0.3, 1.3), M.snowCap, 6.5, H + 3.65, zc + 1)
  // Windows (both floors, front and back) + side windows.
  for (const x of [-8, -4.5, 4.5, 8]) {
    windowAt(g, x, 1.9, z0 - 0.16, Math.PI)
    windowAt(g, x, 4.9, z0 - 0.16, Math.PI)
    windowAt(g, x, 4.9, z1 + 0.16, 0)
    if (Math.abs(x) > 5) windowAt(g, x, 1.9, z1 + 0.16, 0)
  }
  for (const z of [z0 + 3, z1 - 3]) for (const [x, r] of [[x0 - 0.16, -Math.PI / 2], [x1 + 0.16, Math.PI / 2]]) windowAt(g, x, 4.9, z, r, 1.2, 1.4)
  // Front door + porch with roof, posts, railings, steps.
  const door = (z, dir) => {
    add(g, box(1.5, 2.5, 0.12), M.trim, 0, 1.25, z + dir * 0.17)
    add(g, box(1.2, 2.3, 0.14), mat('#dfe6ee'), 0, 1.15, z + dir * 0.2)
    add(g, cyl(0.06, 0.06, 0.06, 8), M.gold, 0.45, 1.15, z + dir * 0.3, 0, Math.PI / 2)
    for (const y of [0.6, 1.6]) add(g, box(0.9, 0.7, 0.04), mat('#c9d2dd'), 0, y, z + dir * 0.28)
  }
  door(z0, -1)
  door(z1, 1)
  const porch = (z, dir, len) => {
    const pz = z + (dir * len) / 2
    add(g, box(16, 0.3, len), mat('#c9d2dd'), 0, 0.15, pz).receiveShadow = true
    add(g, box(16.6, 0.2, len + 0.6), M.roof, 0, 3.25, pz + dir * 0.2, 0, dir * 0.06).castShadow = true
    add(g, box(16.2, 0.18, len + 0.3), M.snowCap, 0, 3.42, pz + dir * 0.2, 0, dir * 0.06)
    for (const x of [-7.7, -2.4, 2.4, 7.7]) add(g, box(0.25, 3, 0.25), M.trim, x, 1.6, z + dir * (len - 0.2))
    // Railings (gap in the middle for the stairs).
    for (const [a, b] of [[-7.7, -2.4], [2.4, 7.7]]) {
      const cx = (a + b) / 2
      const lw = b - a
      add(g, box(lw, 0.1, 0.12), M.trim, cx, 1.15, z + dir * (len - 0.2))
      add(g, box(lw, 0.08, 0.1), M.trim, cx, 0.45, z + dir * (len - 0.2))
      for (let x = a + 0.2; x < b; x += 0.28) add(g, box(0.05, 0.7, 0.05), M.trim, x, 0.8, z + dir * (len - 0.2))
    }
  }
  porch(z0, -1, 2.4)
  porch(z1, 1, 3)
  // Wreaths + garlands on the house.
  for (const x of [-1.6, 0, 1.6]) wreath(g, x, 4.0, z0 - 0.4, Math.PI)
  garland(g, [-7.7, 3.05, z0 - 2.3], [7.7, 3.05, z0 - 2.3], 14)
  garland(g, [-7.7, 3.05, z1 + 2.85], [7.7, 3.05, z1 + 2.85], 14)
  // Bushes along both faces.
  for (const x of [-9.5, -5.8, 5.8, 9.5]) bush(g, x, z0 - 1.2, 1.1)
  for (const x of [9.6, -9.8]) bush(g, x, z1 + 1.3, 1)
  parent.add(g)
  solid(solids, W / 2 + 0.2, H / 2, D / 2 + 0.2, xc, H / 2, zc)
  // Porch railings block, the stair gap stays open.
  for (const [z, dir, len] of [[z0, -1, 2.4], [z1, 1, 3]]) for (const cx of [-5.05, 5.05]) solid(solids, 2.65, 0.6, 0.15, cx, 0.6, z + dir * (len - 0.2))
}

// --- Decorations -----------------------------------------------------------------------------------
export function wreath(parent, x, y, z, ry = 0, r = 0.42) {
  const g = new Group()
  g.position.set(x, y, z)
  g.rotation.y = ry
  add(g, new TorusGeometry(r, r * 0.3, 6, 14), M.pine, 0, 0, 0)
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU
    add(g, new SphereGeometry(r * 0.12, 6, 4), M.red, Math.cos(a) * r, Math.sin(a) * r, r * 0.2)
  }
  add(g, box(r * 0.7, r * 0.4, r * 0.15), M.red, 0, -r * 0.9, r * 0.2)
  parent.add(g)
}
// A drooping pine garland with red bows and coloured bulbs between two points.
export function garland(parent, a, b, segs = 10, sag = 0.45) {
  const A = new Vector3(...a)
  const B = new Vector3(...b)
  const bulbCols = [mat('#ff4d4d', { emissive: '#ff2a2a', emissiveIntensity: 0.9 }), mat('#ffd84a', { emissive: '#ffc020', emissiveIntensity: 0.9 }), mat('#4dd8ff', { emissive: '#28b8ff', emissiveIntensity: 0.9 }), mat('#7dff8a', { emissive: '#3fe060', emissiveIntensity: 0.9 })]
  for (let i = 0; i <= segs; i++) {
    const k = i / segs
    const p = new Vector3().lerpVectors(A, B, k)
    p.y -= Math.sin(k * Math.PI) * sag
    add(parent, new IcosahedronGeometry(0.2, 0), M.pine, p.x, p.y, p.z, k * 3, k * 2)
    if (i % 2 === 1) add(parent, new SphereGeometry(0.055, 6, 4), bulbCols[i % 4], p.x, p.y - 0.18, p.z)
    if (i % 5 === 0 && i > 0 && i < segs) {
      add(parent, box(0.36, 0.2, 0.08), M.red, p.x, p.y + 0.05, p.z)
      add(parent, box(0.08, 0.34, 0.06), M.red, p.x, p.y - 0.15, p.z)
    }
  }
}
export function bush(parent, x, z, s = 1) {
  for (let i = 0; i < 3; i++) {
    const m = add(parent, new IcosahedronGeometry(0.75 * s * (0.8 + R() * 0.4), 0), i % 2 ? M.leaf : M.leafDark, x + (R() - 0.5) * s * 1.2, 0.55 * s, z + (R() - 0.5) * s * 0.6, R() * 3, R() * 3)
    m.castShadow = true
  }
  add(parent, new IcosahedronGeometry(0.45 * s, 0), M.snowCap, x, 1.05 * s, z, 0.3)
}
export function tree(parent, solids, x, z, s = 1) {
  const trunk = add(parent, cyl(0.22 * s, 0.32 * s, 4 * s, 7), M.woodDark, x, 2 * s, z)
  trunk.castShadow = true
  add(parent, cyl(0.1 * s, 0.14 * s, 1.8 * s, 6), M.woodDark, x + 0.7 * s, 3.6 * s, z, 0, 0, -0.7)
  for (let i = 0; i < 5; i++) {
    const r = (1.3 + R() * 0.7) * s
    const f = add(parent, new IcosahedronGeometry(r, 0), i % 2 ? M.leaf : M.leafDark, x + (R() - 0.5) * 2.6 * s, (4.6 + R() * 1.8) * s, z + (R() - 0.5) * 2.6 * s, R() * 3, R() * 3)
    f.castShadow = true
  }
  solid(solids, 0.35 * s, 2, 0.35 * s, x, 2, z)
}
export function xmasTree(parent, solids, x, z, s = 1) {
  add(parent, cyl(0.55 * s, 0.45 * s, 0.7 * s, 10), mat('#2b3540'), x, 0.35 * s, z)
  const layers = [[1.5, 1.6, 1.3], [1.2, 1.4, 2.2], [0.9, 1.2, 3.0], [0.55, 1.0, 3.7]]
  const baubleCols = [M.red, M.gold, mat('#4dd8ff', { emissive: '#1890c0', emissiveIntensity: 0.5 }), mat('#ffffff', { emissive: '#ffffff', emissiveIntensity: 0.4 })]
  for (const [r, h, y] of layers) {
    const c = add(parent, new ConeGeometry(r * s, h * s, 9), M.pine, x, y * s, z)
    c.castShadow = true
    add(parent, new ConeGeometry(r * 0.75 * s, h * 0.35 * s, 9), M.snowCap, x, (y + h * 0.28) * s, z, 0.3)
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + y
      add(parent, new SphereGeometry(0.1 * s, 6, 4), baubleCols[i % 4], x + Math.cos(a) * r * 0.85 * s, (y - h * 0.38) * s, z + Math.sin(a) * r * 0.85 * s)
    }
  }
  add(parent, new IcosahedronGeometry(0.28 * s, 0), mat('#ffd84a', { emissive: '#ffb000', emissiveIntensity: 1.2 }), x, 4.4 * s, z)
  for (let i = 0; i < 3; i++) {
    const gx = x + (i - 1) * 0.7 * s
    add(parent, box(0.45, 0.4, 0.45), [M.red, M.teal, M.green][i], gx, 0.2, z + 1 * s)
    add(parent, box(0.47, 0.42, 0.1), M.gold, gx, 0.2, z + 1 * s)
  }
  solid(solids, 0.9 * s, 2, 0.9 * s, x, 2, z)
}
export function snowman(parent, solids, x, z, ry = 0) {
  const g = new Group()
  g.position.set(x, 0, z)
  g.rotation.y = ry
  const snow = mat('#ffffff', { roughness: 0.95, flatShading: true })
  add(g, new IcosahedronGeometry(0.75, 1), snow, 0, 0.7, 0).castShadow = true
  add(g, new IcosahedronGeometry(0.55, 1), snow, 0, 1.75, 0).castShadow = true
  add(g, new IcosahedronGeometry(0.4, 1), snow, 0, 2.55, 0).castShadow = true
  add(g, cyl(0.07, 0.01, 0.4, 6), M.carrot, 0, 2.55, 0.5, 0, Math.PI / 2)
  for (const s of [-1, 1]) add(g, new SphereGeometry(0.05, 6, 4), M.dark, s * 0.14, 2.68, 0.35)
  for (const y of [1.6, 1.85, 2.0]) add(g, new SphereGeometry(0.06, 6, 4), M.dark, 0, y, 0.52 - (y - 1.6) * 0.15)
  add(g, new TorusGeometry(0.42, 0.1, 6, 12), M.red, 0, 2.2, 0, 0, Math.PI / 2)
  add(g, box(0.16, 0.5, 0.06), M.red, 0.25, 1.95, 0.42, 0, 0, 0.2)
  add(g, new ConeGeometry(0.38, 0.6, 10), M.red, 0, 3.05, 0, 0, 0, 0.2)
  add(g, new SphereGeometry(0.1, 6, 4), M.white, 0.12, 3.36, 0)
  add(g, cyl(0.42, 0.42, 0.1, 12), M.white, 0, 2.82, 0)
  for (const s of [-1, 1]) add(g, cyl(0.03, 0.03, 1, 5), M.woodDark, s * 0.75, 1.9, 0, 0, 0, s * 1)
  parent.add(g)
  solid(solids, 0.7, 1.4, 0.7, x, 1.4, z)
}
export function patioSet(parent, solids, x, z) {
  const blk = M.blackMetal
  add(parent, cyl(0.7, 0.7, 0.06, 16), blk, x, 0.95, z).castShadow = true
  add(parent, cyl(0.05, 0.05, 0.95, 6), blk, x, 0.48, z)
  add(parent, cyl(0.4, 0.4, 0.04, 10), blk, x, 0.02, z)
  // Umbrella.
  add(parent, cyl(0.04, 0.04, 2.6, 6), M.metal, x, 2.2, z)
  const um = add(parent, new ConeGeometry(2, 0.8, 10, 1, true), mat('#e8e4d4', { side: DoubleSide }), x, 3.3, z)
  um.castShadow = true
  add(parent, new ConeGeometry(1.4, 0.2, 10), M.snowCap, x, 3.68, z)
  for (const a of [0.4, 2.0, 3.6, 5.2]) {
    const cx = x + Math.cos(a) * 1.1
    const cz = z + Math.sin(a) * 1.1
    add(parent, box(0.55, 0.06, 0.55), blk, cx, 0.55, cz, -a)
    add(parent, box(0.55, 0.7, 0.06), blk, cx + Math.cos(a) * 0.27, 0.9, cz + Math.sin(a) * 0.27, -a + Math.PI / 2)
    for (const s of [-1, 1]) add(parent, box(0.04, 0.55, 0.04), blk, cx + Math.sin(a) * s * 0.22, 0.27, cz - Math.cos(a) * s * 0.22)
  }
  solid(solids, 1.4, 0.6, 1.4, x, 0.6, z)
}
export function planter(parent, solids, x, z, w = 2.6) {
  add(parent, box(w, 0.8, 1.2), mat('#aeb8c4'), x, 0.4, z).castShadow = true
  bush(parent, x - w / 4, z, 0.9)
  bush(parent, x + w / 4, z, 0.9)
  solid(solids, w / 2, 0.6, 0.6, x, 0.6, z)
}

// --- Fences: planks + lattice top, posts with caps, garlands and wreaths ------------------------------
export function buildFences(parent, solids, segments) {
  const t = textures()
  const latticeMat = new MeshStandardMaterial({ map: tiled(t.lattice, 1, 1), transparent: true, alphaTest: 0.4, side: DoubleSide, roughness: 0.8 })
  const H = 1.8
  for (const [ax, az, bx, bz] of segments) {
    const len = Math.hypot(bx - ax, bz - az)
    const yaw = Math.atan2(bx - ax, bz - az) - Math.PI / 2
    const mx = (ax + bx) / 2
    const mz = (az + bz) / 2
    const plank = new MeshStandardMaterial({ map: tiled(t.planks, len / 2.2, 1), roughness: 0.85 })
    const m = add(parent, box(len, H, 0.14), plank, mx, H / 2, mz, yaw)
    m.castShadow = true
    m.receiveShadow = true
    const lat = latticeMat.clone()
    lat.map = tiled(t.lattice, len / 1.1, 0.75)
    add(parent, new PlaneGeometry(len, 0.85), lat, mx, H + 0.45, mz, yaw)
    add(parent, box(len, 0.1, 0.18), mat('#c9a978'), mx, H + 0.9, mz, yaw)
    const n = Math.max(1, Math.round(len / 4))
    const dx = (bx - ax) / n
    const dz = (bz - az) / n
    for (let i = 0; i <= n; i++) {
      const px = ax + dx * i
      const pz = az + dz * i
      add(parent, box(0.36, H + 1.1, 0.36), mat('#c9a978'), px, (H + 1.1) / 2, pz, yaw).castShadow = true
      add(parent, box(0.46, 0.14, 0.46), mat('#b8966a'), px, H + 1.15, pz, yaw)
      add(parent, box(0.4, 0.12, 0.4), M.snowCap, px, H + 1.27, pz, yaw)
      if (i < n) {
        garland(parent, [px, H + 0.75, pz], [px + dx, H + 0.75, pz + dz], 7, 0.35)
        const nx = Math.cos(yaw) * 0
        wreath(parent, px + dx / 2 + nx, H - 0.3, pz + dz / 2, yaw, 0.3)
      }
    }
    solid(solids, len / 2, 1.8, 0.25, mx, 1.8, mz, yaw)
  }
}

// --- Pump shed with the drain valve ---------------------------------------------------------------------
export function buildShed(parent, solids) {
  const t = textures()
  const { x, z, w, d } = SHED
  const H = 3
  const g = new Group()
  const outer = new MeshStandardMaterial({ map: tiled(t.siding, 2, 1.4), roughness: 0.8 })
  const brick = new MeshStandardMaterial({ map: tiled(t.brick, 2, 1.3), roughness: 0.9 })
  const door = 2.4
  // Back (+X) wall, side walls, front wall split by the doorway (door faces -X).
  add(g, box(0.25, H, d), outer, x + w / 2, H / 2, z).castShadow = true
  add(g, box(0.05, H, d - 0.3), brick, x + w / 2 - 0.15, H / 2, z)
  for (const s of [-1, 1]) {
    add(g, box(w, H, 0.25), outer, x, H / 2, z + (s * d) / 2).castShadow = true
    add(g, box(w - 0.3, H, 0.05), brick, x, H / 2, z + s * (d / 2 - 0.15))
    const segLen = (d - door) / 2
    add(g, box(0.25, H, segLen), outer, x - w / 2, H / 2, z + s * (door / 2 + segLen / 2))
    solid(solids, w / 2, H / 2, 0.2, x, H / 2, z + (s * d) / 2)
    solid(solids, 0.2, H / 2, segLen / 2, x - w / 2, H / 2, z + s * (door / 2 + segLen / 2))
  }
  add(g, box(0.25, 0.6, door), outer, x - w / 2, H - 0.3, z)
  solid(solids, 0.2, H / 2, d / 2, x + w / 2, H / 2, z)
  add(g, box(w, 0.06, d), mat('#5e6672'), x, 0.03, z)
  roof(g, d + 0.4, w + 0.6, 1.6, x, H, z, M.roof, true, mat('#dfe6ee'), SHED_SNOW)
  // The ridge runs along Z here: rotate the roof group made above.
  const roofParts = g.children.slice(-5)
  const pivot = new Group()
  pivot.position.set(x, 0, z)
  for (const p of roofParts) {
    g.remove(p)
    p.position.x -= x
    p.position.z -= z
    pivot.add(p)
  }
  pivot.rotation.y = Math.PI / 2
  g.add(pivot)
  // Swung-open door and a lamp (the winter scenery hangs a wreath over the door).
  const dr = add(g, box(0.08, 2.3, door / 2), mat('#dfe6ee'), x - w / 2 - 0.5, 1.15, z - door / 2 - 0.4, 1.1)
  dr.castShadow = true
  add(g, box(0.5, 0.08, 0.3), M.lamp, x, H - 0.1, z)
  // Pipes: two thick pipes rising from the floor to the valve manifold, one into the back wall.
  const pipe = mat('#7f8c9c', { metalness: 0.5, roughness: 0.35 })
  for (const dz of [-0.9, 0.9]) {
    add(g, cyl(0.22, 0.22, H, 14), pipe, x + 1.3, H / 2, z + dz)
    add(g, cyl(0.3, 0.3, 0.12, 14), pipe, x + 1.3, 0.1, z + dz)
  }
  add(g, cyl(0.2, 0.2, 2.1, 14), pipe, x + 1.3, 1.25, z, 0, Math.PI / 2, Math.PI / 2)
  add(g, cyl(0.12, 0.12, 4.6, 10), mat('#2f5a40'), x + 2.2, 2.2, z, 0, 0, 0)
  add(g, box(0.9, 0.45, 0.55), mat('#b8332e'), x + 1.6, 0.25, z + 1.7) // toolbox
  add(g, box(0.4, 0.06, 0.12), M.blackMetal, x + 1.6, 0.52, z + 1.7)
  parent.add(g)
  solid(solids, 0.5, 1.5, 1.4, x + 1.4, 1.5, z)
  // Valve wheel (separate, it spins).
  const valve = new Group()
  valve.position.set(x + 0.95, 1.25, z)
  valve.rotation.y = -Math.PI / 2
  const red = mat('#e23b3b', { metalness: 0.3, roughness: 0.4 })
  add(valve, new TorusGeometry(0.42, 0.06, 8, 18), red, 0, 0, 0)
  for (let i = 0; i < 4; i++) add(valve, box(0.84, 0.06, 0.06), red, 0, 0, 0, 0, 0, (i * Math.PI) / 4)
  add(valve, cyl(0.1, 0.1, 0.2, 10), M.metal, 0, 0, 0, 0, Math.PI / 2)
  add(valve, cyl(0.08, 0.08, 0.35, 8), pipe, 0, 0, 0.2, 0, Math.PI / 2)
  return { valve, door: { x: x - w / 2 - 1.2, z } }
}

// --- Rental pedestals ----------------------------------------------------------------------------------------
export function pedestal(parent, solids, x, z, color) {
  const g = new Group()
  g.position.set(x, 0, z)
  add(g, cyl(1.3, 1.45, 0.5, 20), M.white, 0, 0.25, 0).castShadow = true
  add(g, cyl(1.18, 1.25, 0.2, 20), mat(color, { emissive: color, emissiveIntensity: 0.6 }), 0, 0.55, 0)
  add(g, cyl(1.0, 1.1, 0.12, 20), mat('#1c2a44'), 0, 0.67, 0)
  parent.add(g)
  solid(solids, 1.1, 0.5, 1.1, x, 0.5, z)
}
export function gadgetModel(id) {
  const g = new Group()
  if (id === 'gun') {
    add(g, box(0.9, 0.3, 0.28), M.blue, 0, 0, 0)
    add(g, cyl(0.18, 0.18, 0.5, 12), mat('#7dd8ff', { transparent: true, opacity: 0.7 }), -0.1, 0.3, 0)
    add(g, cyl(0.06, 0.08, 0.6, 10), M.metal, 0.7, 0.02, 0, 0, 0, Math.PI / 2)
    add(g, box(0.18, 0.4, 0.16), M.dark, -0.25, -0.3, 0, 0, 0, 0.2)
    add(g, box(0.2, 0.08, 0.3), M.yellow, 0.25, 0.18, 0)
  } else if (id === 'bot') {
    add(g, cyl(0.6, 0.7, 0.3, 16), mat('#6d4bd6'), 0, 0, 0)
    add(g, cyl(0.62, 0.62, 0.06, 16), mat('#e2d6ff', { emissive: '#b494ff', emissiveIntensity: 0.8 }), 0, 0.1, 0)
    add(g, new SphereGeometry(0.35, 12, 8, 0, TAU, 0, Math.PI / 2), mat('#9be7ff', { transparent: true, opacity: 0.6 }), 0, 0.15, 0)
    add(g, box(0.4, 0.1, 0.5), M.dark, 0.6, -0.05, 0)
  } else {
    add(g, new TorusGeometry(0.55, 0.06, 6, 20), M.green, 0, 0.3, 0, 0, Math.PI / 2)
    add(g, new ConeGeometry(0.55, 0.8, 16, 1, true), mat('#3fbf6a', { wireframe: true }), 0, -0.1, 0, 0, 0, Math.PI)
    add(g, cyl(0.04, 0.04, 1.4, 6), M.metal, 0.9, 0.5, 0, 0, 0, 1.0)
  }
  g.traverse((o) => o.isMesh && (o.castShadow = true))
  return g
}

// --- Bin, bucket ------------------------------------------------------------------------------------------------
export function makeBin() {
  const g = new Group()
  const body = mat('#1d2b45')
  add(g, box(1.0, 1.35, 1.0), body, 0, 0.75, 0).castShadow = true
  add(g, box(1.06, 0.08, 1.06), mat('#16223a'), 0, 1.45, 0)
  for (const s of [-1, 1]) add(g, cyl(0.2, 0.2, 0.1, 12), M.rubber, s * 0.45, 0.2, -0.5, 0, 0, Math.PI / 2)
  add(g, box(0.9, 0.06, 0.06), M.dark, 0, 1.4, -0.58)
  const lid = new Group()
  lid.position.set(0, 1.5, -0.52)
  add(lid, box(1.12, 0.1, 1.1), mat('#e9c03a'), 0, 0, 0.53).castShadow = true
  add(lid, box(0.6, 0.06, 0.2), mat('#c9a020'), 0, 0.07, 0.95)
  g.add(lid)
  g.userData.lid = lid
  return g
}
export function makeBucket() {
  const g = new Group()
  const steel = mat('#7d8896', { metalness: 0.5, roughness: 0.35 })
  add(g, new CylinderGeometry(0.42, 0.32, 0.75, 18, 1, true), new MeshStandardMaterial({ color: '#7d8896', metalness: 0.5, roughness: 0.35, side: DoubleSide }), 0, 0.38, 0).castShadow = true
  add(g, cyl(0.32, 0.32, 0.03, 18), steel, 0, 0.02, 0)
  add(g, new TorusGeometry(0.42, 0.025, 6, 20), steel, 0, 0.75, 0, 0, Math.PI / 2)
  // Own material per bucket: its colour shows how dirty the rinse water is.
  const water = add(g, new CylinderGeometry(0.39, 0.39, 0.02, 18), new MeshStandardMaterial({ color: '#6fd6ff', emissive: '#1d8fbf', emissiveIntensity: 0.25, roughness: 0.1 }), 0, 0.6, 0)
  const handle = add(g, new TorusGeometry(0.42, 0.018, 4, 16, Math.PI), M.metal, 0, 0.75, 0)
  add(g, cyl(0.04, 0.04, 0.22, 8), M.dark, 0, 1.17, 0, 0, 0, Math.PI / 2)
  g.userData.water = water
  g.userData.handle = handle
  return g
}

// --- Yard layout --------------------------------------------------------------------------------------------------
// Fences: front (gate gap), sides, back. The same lines in every location (nav blockers too);
// each location's scenery draws them in its own style.
export const FENCE_SEGS = [
  [YARD.x0, FRONT_FENCE_Z, GATE.x - GATE.half, FRONT_FENCE_Z],
  [GATE.x + GATE.half, FRONT_FENCE_Z, YARD.x1, FRONT_FENCE_Z],
  [YARD.x0, FRONT_FENCE_Z, YARD.x0, YARD.z1],
  [YARD.x1, FRONT_FENCE_Z, YARD.x1, YARD.z1],
  [YARD.x0, YARD.z1, YARD.x1, YARD.z1],
]
// The snowy Backyard Pool's yard (lattice fences, christmas decor, back-porch furniture).
export function buildYard(parent, solids) {
  const fz = FRONT_FENCE_Z
  const fences = FENCE_SEGS
  buildFences(parent, solids, fences)
  wreath(parent, SHED.x - SHED.w / 2 - 0.15, 2.75, SHED.z, -Math.PI / 2, 0.3)
  // Gate posts with lattice panels.
  for (const s of [-1, 1]) {
    const x = GATE.x + s * (GATE.half + 0.3)
    add(parent, box(0.6, 3.4, 0.6), mat('#d8c39a'), x, 1.7, fz).castShadow = true
    add(parent, box(0.75, 0.2, 0.75), mat('#c9a978'), x, 3.45, fz)
    add(parent, box(0.6, 0.18, 0.6), M.snowCap, x, 3.62, fz)
  }
  // Trees, bushes, christmas trees, snowmen, patio, planters, props.
  for (const [x, z, s] of [[-19, -19, 1.1], [19, -20, 1], [-20, 27, 1.2], [21, 2, 1], [-21, -6, 0.95], [6, -20.5, 0.8]]) tree(parent, solids, x, z, s)
  for (const [x, z] of [[7, 28.5], [12.5, 28.5], [-14, 28.5], [-21.5, 16]]) xmasTree(parent, solids, x, z, 1)
  for (const [x, z, r] of [[9.8, 27.5, 0], [-11, 27.5, 0.3], [21, 12, -1.2], [-5, -21, 2.6]]) snowman(parent, solids, x, z, r + Math.PI)
  for (const [x, z] of [[-5, 24.5], [3.5, 24.5]]) patioSet(parent, solids, x, z)
  for (const [x, z] of [[-14, 23], [14.5, 23.5], [-0.8, 28.5]]) planter(parent, solids, x, z)
  for (const [x, z] of [[-17, -15], [16, -14], [-22, 21], [22.5, -16], [-9, 30], [3, 30]]) bush(parent, x, z, 1.2)
  // Lantern + sled with a sack + hydrant near the rentals.
  add(parent, box(0.5, 0.08, 0.5), mat('#8a6a3a'), -15.5, 0.04, 15.2)
  add(parent, cyl(0.22, 0.25, 0.7, 6, true), mat('#fff1c0', { emissive: '#ffc860', emissiveIntensity: 1.2, transparent: true, opacity: 0.85 }), -15.5, 0.45, 15.2)
  add(parent, new ConeGeometry(0.35, 0.3, 6), mat('#6a4a2a'), -15.5, 0.95, 15.2)
  const sled = new Group()
  sled.position.set(-15.5, 0, 3)
  sled.rotation.y = 0.4
  add(sled, box(0.7, 0.08, 1.5), mat('#c99a5a'), 0, 0.45, 0)
  for (const s of [-1, 1]) {
    add(sled, box(0.06, 0.06, 1.8), M.red, s * 0.32, 0.12, 0)
    add(sled, box(0.06, 0.4, 0.06), M.red, s * 0.32, 0.3, 0.5)
    add(sled, box(0.06, 0.4, 0.06), M.red, s * 0.32, 0.3, -0.5)
  }
  add(sled, new IcosahedronGeometry(0.45, 1), mat('#5f8f4a', { flatShading: true }), 0, 0.85, 0.1)
  parent.add(sled)
  add(parent, cyl(0.28, 0.32, 0.9, 10), M.red, -16, 0.45, 9.2).castShadow = true
  add(parent, new SphereGeometry(0.3, 10, 6, 0, TAU, 0, Math.PI / 2), M.red, -16, 0.9, 9.2)
  add(parent, new SphereGeometry(0.26, 10, 6, 0, TAU, 0, Math.PI / 2), M.snowCap, -16, 1.0, 9.2)
  // Back-porch furniture: chairs, a table with trophies, a doormat.
  for (const x of [-4.2, 3.4, 4.4]) {
    add(parent, box(0.6, 0.06, 0.6), M.blackMetal, x, 0.75, HOUSE.z1 + 1.2)
    add(parent, box(0.6, 0.9, 0.06), M.blackMetal, x, 1.2, HOUSE.z1 + 0.92)
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(parent, box(0.04, 0.75, 0.04), M.blackMetal, x + sx * 0.26, 0.38, HOUSE.z1 + 1.2 + sz * 0.26)
  }
  add(parent, box(2.4, 0.08, 0.9), mat('#e6eef7'), 6.6, 1.0, HOUSE.z1 + 1.1)
  for (const sx of [-1, 1]) add(parent, box(0.05, 1, 0.8), M.metal, 6.6 + sx * 1.1, 0.5, HOUSE.z1 + 1.1)
  add(parent, cyl(0.12, 0.16, 0.4, 8), M.gold, 6.0, 1.25, HOUSE.z1 + 1.1)
  add(parent, new SphereGeometry(0.14, 8, 6), M.gold, 6.0, 1.52, HOUSE.z1 + 1.1)
  add(parent, box(0.5, 0.4, 0.3), M.red, 6.9, 1.24, HOUSE.z1 + 1.1)
  add(parent, box(0.45, 0.25, 0.35), M.teal, 7.5, 1.17, HOUSE.z1 + 1.1)
  solid(solids, 1.2, 0.6, 0.45, 6.6, 0.6, HOUSE.z1 + 1.1)
  return fences
}

// --- Trash models: one merged, vertex-coloured geometry per kind ---------------------------------------------------
const _m = new Matrix4()
const _q = new Quaternion()
const _e = new Vector3()
const _s = new Vector3()
const _eu = new Euler()
function part(list, geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  let g = geo.index ? geo.toNonIndexed() : geo.clone()
  for (const n of Object.keys(g.attributes)) if (n !== 'position' && n !== 'normal') g.deleteAttribute(n)
  const c = new Color(color)
  const col = new Float32Array(g.attributes.position.count * 3)
  for (let i = 0; i < col.length; i += 3) {
    col[i] = c.r
    col[i + 1] = c.g
    col[i + 2] = c.b
  }
  g.setAttribute('color', new BufferAttribute(col, 3))
  _m.compose(_e.set(x, y, z), _q.setFromEuler(_eu.set(rx, ry, rz)), _s.set(sx, sy, sz))
  g.applyMatrix4(_m)
  list.push(g)
}
function merge(list) {
  const g = mergeGeometries(list)
  g.computeBoundingSphere()
  return g
}
export function trashGeometry(id) {
  const L = []
  if (id === 'cup') {
    // Red party cup lying on its side, white inside rim.
    part(L, new CylinderGeometry(0.2, 0.14, 0.42, 10, 1, true), '#d92b35', 0, 0, 0, 0, 0, Math.PI / 2)
    part(L, new CylinderGeometry(0.195, 0.135, 0.41, 10, 1, true), '#f4f4f4', 0, 0, 0, Math.PI, 0, Math.PI / 2, -1, 1, 1)
    part(L, new CylinderGeometry(0.14, 0.14, 0.01, 10), '#b81f2a', -0.21, 0, 0, 0, 0, Math.PI / 2)
    part(L, new TorusGeometry(0.2, 0.015, 4, 12), '#ffffff', 0.21, 0, 0, 0, Math.PI / 2, 0)
  } else if (id === 'wrapper') {
    part(L, new CylinderGeometry(0.09, 0.09, 0.3, 8), '#e6b84a', 0, 0, 0, 0, 0, Math.PI / 2)
    part(L, new ConeGeometry(0.12, 0.18, 6), '#d9a43a', 0.24, 0, 0, 0, 0, Math.PI / 2)
    part(L, new ConeGeometry(0.12, 0.18, 6), '#d9a43a', -0.24, 0, 0, 0, 0, -Math.PI / 2)
    part(L, new CylinderGeometry(0.092, 0.092, 0.08, 8), '#d83a3a', 0, 0, 0, 0, 0, Math.PI / 2)
  } else if (id === 'branch') {
    part(L, new CylinderGeometry(0.025, 0.035, 0.9, 5), '#6b4425', 0, 0, 0, 0, 0, Math.PI / 2)
    for (let i = 0; i < 9; i++) {
      const x = -0.4 + i * 0.1
      part(L, new ConeGeometry(0.04, 0.32, 4), '#2f7a3f', x, 0.02, 0.1, Math.PI / 2 + 0.5, 0, 0.3)
      part(L, new ConeGeometry(0.04, 0.32, 4), '#3f8f4a', x, 0.02, -0.1, -Math.PI / 2 - 0.5, 0, -0.3)
    }
    for (let i = 0; i < 3; i++) part(L, new SphereGeometry(0.045, 5, 4), '#d8333a', -0.2 + i * 0.18, 0.06, 0.04)
  } else if (id === 'gift') {
    part(L, box(0.34, 0.24, 0.34), '#1f9fa6')
    part(L, box(0.36, 0.25, 0.07), '#ffd23f')
    part(L, box(0.07, 0.25, 0.36), '#ffd23f')
    part(L, new TorusGeometry(0.06, 0.02, 4, 8), '#ffd23f', 0.05, 0.15, 0, 0, 0.6, 0)
    part(L, new TorusGeometry(0.06, 0.02, 4, 8), '#ffd23f', -0.05, 0.15, 0, 0, -0.6, 0)
  } else if (id === 'bauble') {
    part(L, new IcosahedronGeometry(0.2, 1), '#c4233a')
    part(L, new CylinderGeometry(0.06, 0.06, 0.08, 8), '#e8c04a', 0, 0.21, 0)
    part(L, new TorusGeometry(0.035, 0.01, 4, 8), '#e8c04a', 0, 0.27, 0)
  } else if (id === 'duck') {
    part(L, new SphereGeometry(0.18, 10, 8), '#ffd23f', 0, 0, 0, 0, 0, 0, 1.25, 0.85, 1)
    part(L, new SphereGeometry(0.12, 10, 8), '#ffd23f', 0.14, 0.15, 0)
    part(L, new ConeGeometry(0.05, 0.12, 6), '#ff8a2a', 0.28, 0.14, 0, 0, 0, -Math.PI / 2)
    for (const s of [-1, 1]) part(L, new SphereGeometry(0.02, 5, 4), '#1a1a1a', 0.22, 0.19, s * 0.07)
    part(L, new ConeGeometry(0.1, 0.12, 4), '#d8333a', 0.14, 0.28, 0)
  } else if (id === 'bottle') {
    part(L, new CylinderGeometry(0.1, 0.1, 0.38, 10), '#7fd6a8', 0, 0, 0, 0, 0, Math.PI / 2)
    part(L, new CylinderGeometry(0.04, 0.1, 0.12, 10), '#7fd6a8', 0.25, 0, 0, 0, 0, -Math.PI / 2)
    part(L, new CylinderGeometry(0.045, 0.045, 0.06, 8), '#2b6fd6', 0.34, 0, 0, 0, 0, Math.PI / 2)
    part(L, new CylinderGeometry(0.102, 0.102, 0.14, 10), '#ffffff', -0.02, 0, 0, 0, 0, Math.PI / 2)
  } else if (id === 'cane') {
    for (let i = 0; i < 6; i++) part(L, new CylinderGeometry(0.04, 0.04, 0.09, 6), i % 2 ? '#ffffff' : '#e02b3a', -0.25 + i * 0.09, 0, 0, 0, 0, Math.PI / 2)
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI
      part(L, new CylinderGeometry(0.04, 0.04, 0.09, 6), i % 2 ? '#e02b3a' : '#ffffff', 0.28 + Math.sin(a) * 0.1, 0, -0.1 + Math.cos(a) * 0.1, Math.PI / 2, 0, 0, 1, 1, 1)
    }
  } else if (id === 'sack') {
    part(L, new IcosahedronGeometry(0.55, 1), '#b8243a', 0, 0, 0, 0, 0, 0, 1.1, 0.8, 1)
    part(L, new ConeGeometry(0.22, 0.4, 7), '#9a1d30', 0, 0.55, 0)
    part(L, new TorusGeometry(0.12, 0.04, 4, 10), '#e8c04a', 0, 0.42, 0, Math.PI / 2)
    part(L, new IcosahedronGeometry(0.2, 0), '#e6c48a', 0.3, 0.45, 0.1)
    part(L, new IcosahedronGeometry(0.16, 0), '#1f9fa6', -0.25, 0.42, -0.1)
  } else trashGeometry2(L, id)
  return merge(L)
}
// Location-themed trash (scenery.js picks the mix per location; ids must stay in TRASH_COLORS).
const H = Math.PI / 2
function trashGeometry2(L, id) {
  if (id === 'mitten') {
    part(L, box(0.28, 0.07, 0.34), '#d8333a')
    part(L, box(0.1, 0.07, 0.16), '#d8333a', 0.17, 0, -0.02, 0, 0.5, 0)
    part(L, box(0.3, 0.09, 0.1), '#ffffff', 0, 0, 0.19)
  } else if (id === 'ice') {
    part(L, new IcosahedronGeometry(0.22, 0), '#cfeeff', 0, 0, 0, 0, 0, 0, 1.3, 0.6, 1)
    part(L, new IcosahedronGeometry(0.12, 0), '#eef9ff', 0.18, 0.04, 0.06, 0, 0, 0, 1, 0.6, 1)
  } else if (id === 'boat') {
    part(L, box(0.5, 0.12, 0.2), '#e8362e')
    part(L, box(0.18, 0.12, 0.15), '#ffffff', -0.08, 0.12, 0)
    part(L, new CylinderGeometry(0.012, 0.012, 0.34, 5), '#8a5a32', 0.08, 0.22, 0)
    part(L, box(0.02, 0.22, 0.16), '#ffd23f', 0.12, 0.26, 0, 0, H, 0)
  } else if (id === 'ball') {
    const cols = ['#ff4a4a', '#ffffff', '#4fb6ff', '#ffd23f', '#5ad06a', '#ffffff']
    for (let k = 0; k < 6; k++) part(L, new SphereGeometry(0.22, 3, 8, (k * Math.PI) / 3, Math.PI / 3), cols[k], 0, 0.06, 0)
  } else if (id === 'juice') {
    part(L, box(0.26, 0.1, 0.16), '#ff9b3d')
    part(L, box(0.06, 0.104, 0.164), '#ffffff', -0.1, 0, 0)
    part(L, new CylinderGeometry(0.01, 0.01, 0.16, 4), '#ff5a8a', 0.16, 0.06, 0, 0, 0, -1.1)
  } else if (id === 'flipflop') {
    part(L, box(0.14, 0.04, 0.36), '#3fb6e0')
    part(L, box(0.13, 0.02, 0.34), '#ffd23f', 0, 0.03, 0)
    for (const s of [-1, 1]) part(L, box(0.02, 0.06, 0.14), '#ff5a8a', s * 0.04, 0.06, -0.05, 0, s * 0.45, 0)
  } else if (id === 'ring') {
    part(L, new TorusGeometry(0.42, 0.15, 8, 18), '#ff7ab8', 0, 0, 0, H)
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2
      part(L, new TorusGeometry(0.152, 0.03, 4, 10), '#ffffff', Math.cos(a) * 0.42, 0, Math.sin(a) * 0.42, 0, -a, 0)
    }
  } else if (id === 'frond') {
    part(L, new CylinderGeometry(0.015, 0.025, 0.9, 4), '#8a7a32', 0, 0, 0, 0, 0, H)
    for (let i = 0; i < 8; i++) for (const s of [-1, 1]) part(L, box(0.06, 0.015, 0.26), i % 2 ? '#3aa64a' : '#2e8c3e', -0.36 + i * 0.1, 0.01, s * 0.12, 0, s * 0.5, 0)
  } else if (id === 'coconut') {
    part(L, new SphereGeometry(0.16, 8, 6), '#6a4424')
    for (let i = 0; i < 3; i++) part(L, new SphereGeometry(0.025, 4, 3), '#2a1a0a', Math.cos(i * 2.1) * 0.05, 0.15, Math.sin(i * 2.1) * 0.05)
  } else if (id === 'towel') {
    part(L, box(0.5, 0.05, 0.36), '#1f9fa6', 0, 0, 0, 0, 0, 0.12)
    part(L, box(0.3, 0.05, 0.36), '#1f9fa6', 0.3, 0.06, 0, 0, 0, -0.5)
    for (const z of [-0.1, 0.1]) part(L, box(0.5, 0.054, 0.04), '#ffffff', 0, 0.002, z, 0, 0, 0.12)
  } else if (id === 'lilo') {
    for (let i = 0; i < 4; i++) part(L, new CylinderGeometry(0.11, 0.11, 1.1, 8), i % 2 ? '#ffffff' : '#3d8cff', 0, 0, -0.27 + i * 0.18, 0, 0, H)
    part(L, new CylinderGeometry(0.13, 0.13, 0.62, 8), '#ffd23f', -0.6, 0.04, 0, H, 0, 0)
  } else if (id === 'can') {
    part(L, new CylinderGeometry(0.07, 0.07, 0.24, 10), '#e8362e', 0, 0, 0, 0, 0, H)
    part(L, new CylinderGeometry(0.071, 0.071, 0.06, 10), '#ffffff', 0.02, 0, 0, 0, 0, H)
    part(L, new CylinderGeometry(0.06, 0.06, 0.01, 10), '#c8ced8', 0.125, 0, 0, 0, 0, H)
  } else if (id === 'pizza') {
    part(L, box(0.46, 0.06, 0.46), '#c9a06a')
    part(L, box(0.46, 0.02, 0.46), '#b8905a', 0.02, 0.06, 0.02, 0, 0.12, 0)
    part(L, new CylinderGeometry(0.11, 0.11, 0.01, 10), '#d8333a', 0.02, 0.075, 0.02)
  } else if (id === 'shades') {
    for (const s of [-1, 1]) part(L, new CylinderGeometry(0.07, 0.07, 0.02, 10), '#1a1a22', s * 0.09, 0, 0)
    part(L, box(0.06, 0.02, 0.02), '#ff5a8a', 0, 0, 0)
    for (const s of [-1, 1]) part(L, box(0.015, 0.015, 0.22), '#ff5a8a', s * 0.16, 0, 0.11)
  } else if (id === 'kickboard') {
    part(L, box(0.44, 0.06, 0.34), '#2b6fd6')
    part(L, new CylinderGeometry(0.17, 0.17, 0.06, 12, 1, false, 0, Math.PI), '#2b6fd6', 0.22, 0, 0)
    part(L, box(0.3, 0.062, 0.06), '#ffd23f', -0.04, 0, 0)
  } else if (id === 'goggles') {
    for (const s of [-1, 1]) {
      part(L, new TorusGeometry(0.05, 0.015, 4, 10), '#1f9fa6', s * 0.07, 0, 0, H)
      part(L, new CylinderGeometry(0.045, 0.045, 0.01, 10), '#7dd8ff', s * 0.07, 0, 0)
    }
    part(L, new TorusGeometry(0.15, 0.01, 3, 14), '#1a1a22', 0, 0, 0.06, H, 0, 0)
  } else if (id === 'cap') {
    part(L, new SphereGeometry(0.15, 10, 5, 0, Math.PI * 2, 0, H), '#e8362e', 0, -0.03, 0)
    part(L, new TorusGeometry(0.15, 0.015, 4, 14), '#ffffff', 0, -0.03, 0, H)
  } else if (id === 'noodle') {
    part(L, new CylinderGeometry(0.08, 0.08, 1.1, 8), '#7dff8a', 0, 0, 0, 0, 0, H)
  } else if (id === 'twig') {
    part(L, new CylinderGeometry(0.02, 0.035, 0.8, 5), '#3a2a1a', 0, 0, 0, 0, 0, H)
    part(L, new CylinderGeometry(0.012, 0.02, 0.3, 4), '#3a2a1a', 0.1, 0, 0.1, 0, 0.8, H)
    part(L, new CylinderGeometry(0.012, 0.02, 0.25, 4), '#3a2a1a', -0.15, 0, -0.08, 0, -0.7, H)
  } else if (id === 'leaf' || id === 'leafAut') {
    const cols = id === 'leaf' ? ['#4a3520', '#3a2a1a', '#5a4a2a'] : ['#d9531e', '#e8892a', '#c23a1c', '#e8b62a']
    for (let i = 0; i < 4; i++) part(L, new IcosahedronGeometry(0.13, 0), cols[i % cols.length], (i - 1.5) * 0.12, 0, (i % 2) * 0.1 - 0.05, 0, i, 0, 1.4, 0.15, 0.9)
  } else if (id === 'pumpkin') {
    part(L, new SphereGeometry(0.17, 10, 7), '#f08a24', 0, 0, 0, 0, 0, 0, 1, 0.75, 1)
    part(L, new CylinderGeometry(0.02, 0.03, 0.08, 5), '#4a6a2a', 0, 0.15, 0)
  } else if (id === 'candle') {
    part(L, new CylinderGeometry(0.05, 0.05, 0.26, 8), '#f4ecd8', 0, 0, 0, 0, 0, H)
    part(L, new CylinderGeometry(0.06, 0.06, 0.03, 8), '#d8c8a8', -0.12, 0, 0, 0, 0, H)
  } else if (id === 'boot') {
    part(L, box(0.36, 0.08, 0.14), '#3a2a1a')
    part(L, box(0.14, 0.14, 0.13), '#5a3a22', -0.1, 0.09, 0, 0, 0, 0.3)
    part(L, box(0.24, 0.12, 0.14), '#5a3a22', -0.25, 0.14, 0, 0, 0, H)
  } else if (id === 'crate') {
    part(L, box(0.6, 0.36, 0.44), '#9a6a3a')
    for (const y of [-0.1, 0.1]) part(L, box(0.62, 0.06, 0.46), '#6a4424', 0, y, 0)
  } else if (id === 'acorn') {
    part(L, new SphereGeometry(0.07, 8, 6), '#a8742a', 0, 0, 0, 0, 0, 0, 0.9, 1.2, 0.9)
    part(L, new SphereGeometry(0.075, 8, 4, 0, Math.PI * 2, 0, H), '#5a3a1a', 0, 0.03, 0)
    part(L, new CylinderGeometry(0.01, 0.01, 0.05, 4), '#5a3a1a', 0, 0.1, 0)
  } else if (id === 'apple') {
    part(L, new SphereGeometry(0.11, 10, 8), '#d8333a')
    part(L, new CylinderGeometry(0.01, 0.01, 0.07, 4), '#5a3a1a', 0, 0.12, 0)
    part(L, box(0.06, 0.01, 0.03), '#3f8f4a', 0.04, 0.13, 0, 0, 0, 0.3)
  } else if (id === 'hay') {
    part(L, new CylinderGeometry(0.28, 0.28, 0.6, 12), '#e2c25a', 0, 0, 0, 0, 0, H)
    for (const x of [-0.15, 0.15]) part(L, new CylinderGeometry(0.285, 0.285, 0.03, 12), '#8a5a32', x, 0, 0, 0, 0, H)
  }
}
// Glow colour per trash kind (collection sparkle).
export const TRASH_COLORS = {
  cup: '#d92b35', wrapper: '#e6b84a', branch: '#3f8f4a', gift: '#1f9fa6', bauble: '#c4233a', duck: '#ffd23f', bottle: '#7fd6a8', cane: '#e02b3a', sack: '#b8243a',
  mitten: '#d8333a', ice: '#cfeeff', boat: '#e8362e', ball: '#4fb6ff', juice: '#ff9b3d', flipflop: '#3fb6e0', ring: '#ff7ab8', frond: '#3aa64a', coconut: '#8a5a32',
  towel: '#1f9fa6', lilo: '#3d8cff', can: '#e8362e', pizza: '#c9a06a', shades: '#ff5a8a', kickboard: '#2b6fd6', goggles: '#1f9fa6', cap: '#e8362e', noodle: '#7dff8a',
  twig: '#6a4a2a', leaf: '#8a6a3a', leafAut: '#e8892a', pumpkin: '#f08a24', candle: '#fff3c4', boot: '#8a5a32', crate: '#9a6a3a', acorn: '#a8742a', apple: '#d8333a', hay: '#e2c25a',
}
export { textures, tex, tiled, M as MATS }

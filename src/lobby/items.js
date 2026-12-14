// Procedural models of the shop items (tools, pets) plus a thumbnail renderer
// that draws them into PNG data-URLs for the HUD, so the 2D icons match the 3D
// pedestals exactly. Every model is about 1 m across, centred on its origin.
import {
  AmbientLight,
  CylinderGeometry,
  Mesh,
  Box3,
  DirectionalLight,
  Group,
  PerspectiveCamera,
  Scene,
  SphereGeometry,
  TorusGeometry,
  Vector3,
  WebGLRenderTarget,
} from 'three'
import { bake } from '../bake.js'
import { add, box, cyl, mat } from './kit.js'

const gold = () => mat('#ffc22e', { metalness: 0.85, roughness: 0.28, emissive: '#5a3a00', emissiveIntensity: 0.25 })
const chrome = () => mat('#dfe6ee', { metalness: 0.9, roughness: 0.2 })
const sphere = (r, w = 16, h = 12) => new SphereGeometry(r, w, h)

// Telescopic pole with a square green net.
function net() {
  const g = new Group()
  const pole = mat('#cfd6df', { metalness: 0.7, roughness: 0.3 })
  add(g, cyl(0.035, 0.035, 0.7, 8), pole, -0.32, 0.32, 0, 0, 0, 0.75)
  add(g, cyl(0.045, 0.045, 0.45, 8), mat('#7b8794', { metalness: 0.6, roughness: 0.3 }), 0.05, -0.02, 0, 0, 0, 0.75)
  const head = new Group()
  head.position.set(0.32, -0.3, 0)
  head.rotation.set(0.35, 0, 0.2)
  const green = mat('#35c24f', { roughness: 0.5 })
  for (const [x, z, w, d] of [[0, -0.22, 0.5, 0.05], [0, 0.22, 0.5, 0.05], [-0.23, 0, 0.05, 0.45], [0.23, 0, 0.05, 0.45]]) add(head, box(w, 0.06, d), green, x, 0, z)
  const mesh = mat('#5fe07a', { transparent: true, opacity: 0.75, roughness: 0.8 })
  add(head, box(0.42, 0.22, 0.4), mesh, 0, -0.13, 0)
  for (let i = -2; i <= 2; i++) add(head, box(0.01, 0.23, 0.41), green, i * 0.08, -0.13, 0)
  g.add(head)
  return g
}

function sponge() {
  const g = new Group()
  const y = mat('#ffc531', { roughness: 0.95 })
  const s = add(g, box(0.7, 0.32, 0.46), y, 0, 0, 0)
  s.rotation.set(0.2, 0.4, 0.1)
  const hole = mat('#e39a12', { roughness: 1 })
  for (const [x, yy, z, r] of [[-0.18, 0.165, -0.05, 0.06], [0.1, 0.165, 0.08, 0.05], [0.2, 0.165, -0.12, 0.04], [-0.05, 0.165, 0.14, 0.035]]) {
    const h = new Mesh(new CylinderGeometry(r, r, 0.02, 10), hole)
    h.position.set(x, yy, z)
    s.add(h)
  }
  const top = add(g, box(0.7, 0.06, 0.46), mat('#3fb54f', { roughness: 0.9 }), 0, 0, 0)
  top.position.set(0, -0.17, 0)
  top.rotation.copy(s.rotation)
  return g
}

function cyclone() {
  const g = new Group()
  const blue = mat('#2f62d8', { roughness: 0.35 })
  const white = mat('#f2f5fa', { roughness: 0.4 })
  add(g, box(0.62, 0.3, 0.26), blue, 0, 0.05, 0)
  add(g, cyl(0.16, 0.16, 0.5, 18), white, -0.05, -0.3, 0, 0, 0, 0)
  add(g, cyl(0.17, 0.17, 0.05, 18), blue, -0.05, -0.04, 0)
  add(g, cyl(0.09, 0.12, 0.42, 14), mat('#1e3f8f', { roughness: 0.4 }), 0.5, 0.08, 0, 0, 0, Math.PI / 2)
  add(g, cyl(0.13, 0.13, 0.08, 14), mat('#5fd3ff', { emissive: '#1a8fb8', emissiveIntensity: 0.5 }), 0.72, 0.08, 0, 0, 0, Math.PI / 2)
  add(g, box(0.14, 0.34, 0.14), mat('#1b2b55'), -0.22, -0.18, 0, 0, 0, 0.2)
  add(g, box(0.3, 0.08, 0.2), mat('#1b2b55'), 0.05, 0.24, 0)
  return g
}

function watergun() {
  const g = golden()
  g.traverse((o) => {
    if (o.isMesh && o.material.metalness > 0.5) o.material = mat('#2a5fd8', { roughness: 0.35 })
  })
  return g
}

function starter() {
  const g = new Group()
  const teal = mat('#21b7d9', { roughness: 0.45 })
  const dark = mat('#13708a')
  add(g, box(1.0, 0.42, 0.6), teal, 0, -0.1, 0)
  add(g, box(1.02, 0.06, 0.62), dark, 0, 0.1, 0)
  const lid = add(g, box(1.0, 0.1, 0.6), teal, 0, 0.36, -0.28, 0, -1.1)
  lid.position.set(0, 0.32, -0.36)
  add(g, box(0.5, 0.06, 0.06), dark, 0, 0.62, -0.42)
  // Gems + sponges spilling out.
  const gem = mat('#30e070', { roughness: 0.15, metalness: 0.1, emissive: '#0b5a26', emissiveIntensity: 0.5 })
  for (const [x, z, s] of [[-0.3, 0.05, 0.13], [-0.12, -0.08, 0.15], [0.05, 0.08, 0.12], [-0.22, 0.18, 0.1]]) {
    const m = add(g, new SphereGeometry(s, 6, 4), gem, x, 0.2, z)
    m.rotation.set(x * 7, z * 9, 0.4)
  }
  add(g, box(0.3, 0.16, 0.22), mat('#ffd84a', { roughness: 0.9 }), 0.25, 0.2, 0.04, 0.3)
  add(g, box(0.3, 0.04, 0.22), mat('#3aa84f'), 0.25, 0.3, 0.04, 0.3)
  return g
}

function magnet() {
  const g = new Group()
  const red = mat('#e8362e', { roughness: 0.4 })
  const horse = add(g, new TorusGeometry(0.3, 0.12, 10, 24, Math.PI), red, -0.15, 0, 0, 0, 0, Math.PI / 2)
  horse.rotation.z = Math.PI / 2
  add(g, box(0.24, 0.24, 0.24), red, -0.15 + 0.12, 0.3, 0).position.set(-0.03, 0.3, 0)
  for (const s of [-1, 1]) {
    add(g, box(0.25, 0.24, 0.24), red, 0.02, s * 0.3, 0)
    add(g, box(0.14, 0.25, 0.25), chrome(), 0.21, s * 0.3, 0)
  }
  // Handle + gauge.
  add(g, cyl(0.06, 0.06, 0.6, 10), mat('#2a5fd0'), -0.62, 0, 0, 0, 0, Math.PI / 2)
  const gauge = add(g, cyl(0.16, 0.16, 0.08, 18), chrome(), -0.52, 0.18, 0, 0, Math.PI / 2)
  add(g, cyl(0.12, 0.12, 0.09, 18), mat('#ffffff'), -0.52, 0.18, 0.005, 0, Math.PI / 2)
  gauge.rotation.x = Math.PI / 2
  add(g, box(0.18, 0.04, 0.05), mat('#ffb22b'), -0.95, 0, 0)
  g.rotation.z = 0.5
  return g
}

function minigun() {
  const g = new Group()
  const teal = mat('#46d3c0', { roughness: 0.35 })
  const blue = mat('#2a86d8', { roughness: 0.4 })
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2
    add(g, cyl(0.06, 0.06, 0.8, 10), chrome(), 0.45, Math.cos(a) * 0.14, Math.sin(a) * 0.14, 0, 0, Math.PI / 2)
  }
  add(g, cyl(0.24, 0.24, 0.12, 16), blue, 0.08, 0, 0, 0, 0, Math.PI / 2)
  add(g, cyl(0.22, 0.22, 0.12, 16), blue, 0.7, 0, 0, 0, 0, Math.PI / 2)
  add(g, box(0.55, 0.4, 0.4), teal, -0.25, 0, 0)
  add(g, cyl(0.2, 0.2, 0.55, 16), mat('#a9ecff', { transparent: true, opacity: 0.75, roughness: 0.1 }), -0.25, 0.38, 0, 0, 0, Math.PI / 2)
  add(g, cyl(0.21, 0.21, 0.06, 16), blue, -0.25, 0.38, 0.0, 0, 0, Math.PI / 2).position.x = -0.52
  add(g, box(0.14, 0.38, 0.16), mat('#264e9c'), -0.36, -0.32, 0, 0, 0, 0.2)
  add(g, box(0.12, 0.12, 0.5), blue, -0.05, 0.24, 0)
  return g
}

function golden() {
  const g = new Group()
  add(g, box(0.75, 0.24, 0.2), gold(), 0, 0, 0)
  add(g, cyl(0.07, 0.09, 0.5, 12), gold(), 0.58, 0.04, 0, 0, 0, Math.PI / 2)
  add(g, cyl(0.1, 0.1, 0.08, 12), mat('#ff7a2b'), 0.84, 0.04, 0, 0, 0, Math.PI / 2)
  add(g, box(0.18, 0.42, 0.18), gold(), -0.22, -0.28, 0, 0, 0, 0.25)
  add(g, cyl(0.18, 0.18, 0.4, 16), mat('#fff7e0', { roughness: 0.2, metalness: 0.2 }), -0.05, 0.3, 0)
  add(g, cyl(0.2, 0.2, 0.06, 16), gold(), -0.05, 0.52, 0)
  add(g, box(0.05, 0.16, 0.12), gold(), 0.02, -0.18, 0)
  return g
}

function brush(xl = false) {
  const g = new Group()
  add(g, cyl(0.03, 0.03, 1.2, 8), mat('#cfd6df', { metalness: 0.6, roughness: 0.3 }), 0, 0.15, 0, 0, 0, 0.55)
  const head = new Group()
  head.position.set(0.32, -0.38, 0)
  head.rotation.z = 0.0
  const w = xl ? 0.95 : 0.6
  add(head, box(w, 0.1, 0.18), mat('#35b85a', { roughness: 0.5 }), 0, 0, 0)
  add(head, box(w * 0.92, 0.1, 0.16), mat('#f2d08a', { roughness: 1 }), 0, -0.09, 0)
  g.add(head)
  return g
}

// Steam Lance (franchise tool): a copper boiler gun with a long glowing nozzle.
function steamLance() {
  const g = new Group()
  const copper = mat('#d9783a', { roughness: 0.35, metalness: 0.6 })
  add(g, cyl(0.22, 0.22, 0.6, 16), copper, -0.1, 0.05, 0, 0, 0, Math.PI / 2)
  add(g, cyl(0.24, 0.24, 0.05, 16), chrome(), -0.4, 0.05, 0, 0, 0, Math.PI / 2)
  add(g, cyl(0.24, 0.24, 0.05, 16), chrome(), 0.2, 0.05, 0, 0, 0, Math.PI / 2)
  add(g, cyl(0.05, 0.07, 0.75, 12), chrome(), 0.58, 0.05, 0, 0, 0, Math.PI / 2)
  add(g, cyl(0.08, 0.08, 0.08, 12), mat('#ffb36b', { emissive: '#ff6a1f', emissiveIntensity: 1.4 }), 0.97, 0.05, 0, 0, 0, Math.PI / 2)
  add(g, box(0.16, 0.42, 0.16), mat('#5a3a2a'), -0.25, -0.3, 0, 0, 0, 0.25)
  add(g, cyl(0.06, 0.06, 0.2, 10), chrome(), -0.1, 0.32, 0)
  return g
}
// Ultrasonic Brush (franchise tool): a chrome pole with a glowing violet emitter head.
function ultrasonic() {
  const g = new Group()
  add(g, cyl(0.035, 0.035, 1.2, 8), chrome(), 0, 0.15, 0, 0, 0, 0.55)
  const head = new Group()
  head.position.set(0.32, -0.38, 0)
  add(head, box(1.0, 0.12, 0.2), mat('#3a2a6a', { roughness: 0.4 }), 0, 0, 0)
  add(head, box(0.92, 0.06, 0.16), mat('#c9a8ff', { emissive: '#8f5fff', emissiveIntensity: 1.2 }), 0, -0.09, 0)
  for (let i = -1; i <= 1; i++) add(head, cyl(0.05, 0.05, 0.08, 10), mat('#e6d8ff', { emissive: '#b07dff', emissiveIntensity: 1 }), i * 0.32, 0.09, 0)
  g.add(head)
  return g
}

// --- Robots ("pets") -------------------------------------------------------------------
// Skimmer Ray: a white hover skimmer on two pontoons with a brush bar and a camera mast.
function skimmer() {
  const g = new Group()
  const white = mat('#f4f7fb', { roughness: 0.35 })
  const blue = mat('#2a6fd8', { roughness: 0.4 })
  for (const z of [-0.26, 0.26]) {
    const p = add(g, cyl(0.13, 0.13, 0.9, 14), white, 0, 0, z, 0, 0, Math.PI / 2)
    p.scale.set(1, 1, 0.85)
    add(g, box(0.82, 0.04, 0.05), blue, 0, 0.1, z + (z > 0 ? 0.08 : -0.08))
  }
  add(g, box(0.7, 0.1, 0.5), white, 0, 0.12, 0)
  add(g, box(0.06, 0.08, 0.62), mat('#121a2a'), 0.42, -0.06, 0)
  for (let i = 0; i < 6; i++) add(g, box(0.02, 0.08, 0.04), mat('#5fd3ff'), 0.45, -0.1, -0.25 + i * 0.1)
  add(g, cyl(0.03, 0.03, 0.3, 8), mat('#121a2a'), -0.05, 0.3, 0)
  const cam = add(g, new SphereGeometry(0.11, 14, 10), mat('#2fd3c4', { roughness: 0.2, metalness: 0.2 }), -0.05, 0.48, 0)
  cam.scale.set(1, 1, 1.15)
  add(g, cyl(0.06, 0.06, 0.03, 12), mat('#0b2030'), 0.04, 0.48, 0, 0, 0, Math.PI / 2)
  return g
}

// Tread Tinker: an orange tracked bot with a screen face and a green scoop.
function tread() {
  const g = new Group()
  const orange = mat('#ff8a1e', { roughness: 0.45 })
  const dark = mat('#1d2230', { roughness: 0.8 })
  for (const z of [-0.25, 0.25]) {
    add(g, box(0.62, 0.18, 0.14), dark, 0, -0.1, z)
    for (const x of [-0.24, 0, 0.24]) add(g, cyl(0.07, 0.07, 0.15, 10), mat('#4a4f5e'), x, -0.1, z, 0, Math.PI / 2, 0).rotation.set(Math.PI / 2, 0, 0)
  }
  add(g, box(0.5, 0.36, 0.42), orange, -0.02, 0.17, 0)
  add(g, box(0.03, 0.22, 0.32), mat('#0f1420'), 0.235, 0.2, 0)
  for (const z of [-0.07, 0.07]) add(g, box(0.01, 0.04, 0.06), mat('#7dff9e', { emissive: '#3fff7a', emissiveIntensity: 1 }), 0.25, 0.24, z)
  add(g, box(0.01, 0.02, 0.12), mat('#7dff9e', { emissive: '#3fff7a', emissiveIntensity: 1 }), 0.25, 0.15, 0)
  const scoop = add(g, box(0.3, 0.04, 0.4), mat('#1fae8a', { roughness: 0.4 }), 0.38, -0.12, 0)
  scoop.rotation.z = -0.25
  for (const z of [-0.16, 0.16]) add(g, box(0.22, 0.05, 0.04), orange, 0.27, 0.0, z, 0, 0, -0.5)
  add(g, cyl(0.06, 0.06, 0.1, 10), mat('#ffd23f'), -0.05, 0.4, 0)
  return g
}

// Bubble Bit: a little space-suited robot with a black visor and roller skates.
function bubble() {
  const g = new Group()
  const suit = mat('#7fb4e8', { roughness: 0.45 })
  const teal = mat('#2fc4d8', { roughness: 0.3 })
  const head = add(g, new SphereGeometry(0.24, 18, 14), teal, 0, 0.42, 0)
  head.scale.set(1, 0.95, 1)
  const visor = add(g, new SphereGeometry(0.2, 18, 14), mat('#0b0f18', { roughness: 0.15, metalness: 0.3 }), 0.13, 0.41, 0)
  visor.scale.set(0.7, 0.85, 0.95)
  for (const z of [-0.06, 0.06]) add(g, new SphereGeometry(0.03, 8, 6), mat('#ffffff', { emissive: '#ffffff', emissiveIntensity: 0.6 }), 0.27, 0.45, z)
  add(g, cyl(0.07, 0.07, 0.06, 12), mat('#e8362e'), 0, 0.42, -0.25, 0, 0, 0).rotation.set(Math.PI / 2, 0, 0)
  add(g, box(0.26, 0.26, 0.24), suit, 0, 0.1, 0)
  add(g, cyl(0.05, 0.05, 0.02, 10), teal, 0.13, 0.12, 0, 0, 0, Math.PI / 2)
  for (const z of [-0.17, 0.17]) add(g, box(0.07, 0.2, 0.07), suit, 0, 0.1, z, 0, 0, 0)
  for (const z of [-0.07, 0.07]) {
    add(g, box(0.08, 0.16, 0.08), mat('#e9eef5'), 0, -0.1, z)
    add(g, box(0.16, 0.05, 0.08), mat('#2a2f3a'), 0.02, -0.2, z)
    for (const x of [-0.04, 0.08]) add(g, cyl(0.025, 0.025, 0.06, 8), mat('#c77dff', { emissive: '#7a2fd0', emissiveIntensity: 0.6 }), x, -0.24, z, 0, 0, 0).rotation.set(Math.PI / 2, 0, 0)
  }
  return g
}

// --- Scrubbers (pool level slot 4) + the robot floor cleaner ----------------------------------
// Long-handle pole brush: a telescopic pole with a wide blue head and stiff bristles.
function poleBrush() {
  const g = new Group()
  add(g, cyl(0.03, 0.03, 1.4, 8), mat('#cfd6df', { metalness: 0.6, roughness: 0.3 }), -0.05, 0.25, 0, 0, 0, 0.7)
  add(g, cyl(0.042, 0.042, 0.3, 8), mat('#2a86d8'), -0.38, 0.52, 0, 0, 0, 0.7)
  const head = new Group()
  head.position.set(0.42, -0.3, 0)
  add(head, box(0.78, 0.09, 0.2), mat('#2a86d8', { roughness: 0.45 }), 0, 0, 0)
  for (let i = 0; i < 9; i++) add(head, box(0.05, 0.14, 0.16), mat('#f4f4f4', { roughness: 0.9 }), -0.34 + i * 0.085, -0.11, 0)
  g.add(head)
  return g
}
// Scraper: a chunky orange grip and a wide steel blade.
function scraper() {
  const g = new Group()
  add(g, cyl(0.06, 0.07, 0.6, 12), mat('#ff8a2b', { roughness: 0.45 }), -0.22, 0.12, 0, 0, 0, 0.9)
  add(g, cyl(0.075, 0.075, 0.08, 12), mat('#1d2230'), 0.04, -0.06, 0, 0, 0, 0.9)
  add(g, box(0.16, 0.2, 0.08), mat('#1d2230'), 0.12, -0.12, 0, 0, 0, 0.9)
  const blade = add(g, box(0.1, 0.03, 0.7), chrome(), 0.24, -0.24, 0, 0, 0, 0.5)
  blade.scale.x = 2.4
  add(g, box(0.02, 0.012, 0.7), mat('#ffffff', { metalness: 1, roughness: 0.05 }), 0.36, -0.32, 0, 0, 0, 0.5)
  return g
}
// Power scrubber: a red motor housing with a handle on top and a spinning disc pad below.
function powerScrubber() {
  const g = new Group()
  const red = mat('#e0384f', { roughness: 0.4 })
  add(g, cyl(0.38, 0.4, 0.08, 24), mat('#1d2230', { roughness: 0.8 }), 0, -0.26, 0)
  add(g, cyl(0.36, 0.36, 0.06, 24), mat('#3fd0a0', { roughness: 0.9 }), 0, -0.32, 0)
  add(g, cyl(0.24, 0.3, 0.26, 20), red, 0, -0.08, 0)
  add(g, cyl(0.12, 0.12, 0.14, 14), mat('#f4f7fb'), 0, 0.1, 0)
  for (let i = 0; i < 8; i++) add(g, box(0.02, 0.2, 0.04), mat('#1d2230'), Math.cos((i / 8) * Math.PI * 2) * 0.27, -0.08, Math.sin((i / 8) * Math.PI * 2) * 0.27, -(i / 8) * Math.PI * 2)
  add(g, cyl(0.04, 0.04, 0.6, 10), chrome(), 0.12, 0.38, 0, 0, 0, -0.5)
  add(g, box(0.5, 0.07, 0.08), mat('#1d2230'), 0.28, 0.66, 0)
  add(g, box(0.06, 0.06, 0.06), mat('#7dff9e', { emissive: '#3fff7a', emissiveIntensity: 1 }), 0.18, 0.0, 0.25)
  return g
}
// Foam cannon: a fat purple foam tank on a lance with a wide fan nozzle.
function foamCannon() {
  const g = new Group()
  const purple = mat('#8f5fe0', { roughness: 0.35 })
  add(g, box(0.5, 0.18, 0.18), purple, 0, 0, 0)
  add(g, cyl(0.16, 0.16, 0.36, 18), mat('#f2f5fa', { transparent: true, opacity: 0.85, roughness: 0.2 }), -0.04, 0.28, 0)
  add(g, new SphereGeometry(0.15, 14, 10), mat('#ffffff', { roughness: 0.6 }), -0.04, 0.38, 0)
  add(g, cyl(0.17, 0.17, 0.05, 18), purple, -0.04, 0.47, 0)
  add(g, cyl(0.04, 0.05, 0.5, 10), chrome(), 0.48, 0.02, 0, 0, 0, Math.PI / 2)
  add(g, cyl(0.14, 0.06, 0.18, 14), mat('#ffd23f'), 0.8, 0.02, 0, 0, 0, Math.PI / 2)
  add(g, box(0.14, 0.34, 0.14), mat('#2a2f3a'), -0.16, -0.22, 0, 0, 0, 0.25)
  for (const [x, y, z, r] of [[0.95, 0.1, 0.05, 0.07], [1.02, -0.02, -0.06, 0.06], [0.92, -0.08, 0.08, 0.05]]) add(g, new SphereGeometry(r, 10, 8), mat('#ffffff', { roughness: 0.4 }), x, y, z)
  return g
}
// Auto robot cleaner: a low teal crawler with a brush roller, treads and a blinking eye.
function roboCleaner() {
  const g = new Group()
  const teal = mat('#2fc4a0', { roughness: 0.35 })
  const dark = mat('#1d2230', { roughness: 0.8 })
  for (const z of [-0.32, 0.32]) add(g, box(0.78, 0.18, 0.12), dark, 0, -0.08, z)
  add(g, box(0.7, 0.24, 0.56), teal, 0, 0.06, 0)
  add(g, box(0.5, 0.06, 0.4), mat('#f4f7fb', { roughness: 0.3 }), -0.04, 0.21, 0)
  add(g, cyl(0.08, 0.08, 0.6, 12), mat('#ffd23f', { roughness: 0.9 }), 0.42, -0.1, 0, 0, Math.PI / 2, 0)
  add(g, box(0.04, 0.1, 0.3), mat('#0f1420'), 0.36, 0.08, 0)
  for (const z of [-0.07, 0.07]) add(g, box(0.01, 0.04, 0.05), mat('#7dff9e', { emissive: '#3fff7a', emissiveIntensity: 1 }), 0.385, 0.1, z)
  add(g, cyl(0.015, 0.015, 0.22, 6), dark, -0.22, 0.32, 0.15)
  add(g, new SphereGeometry(0.04, 8, 6), mat('#ff5a4e', { emissive: '#ff2a1e', emissiveIntensity: 0.8 }), -0.22, 0.44, 0.15)
  return g
}

const BUILDERS = { poleBrush, scraper, powerScrubber, foamCannon, roboCleaner, net, sponge, starter, magnet, minigun, golden, watergun, cyclone, brush: () => brush(false), brushXL: () => brush(true), steamLance, ultrasonic, skimmer, tread, bubble }

// baked: merged to one mesh per material (for models that only move as a whole).
export function itemModel(id, { baked = false, shadows = true } = {}) {
  let g = (BUILDERS[id] || net)()
  // Centre on the origin so it spins in place.
  const c = new Box3().setFromObject(g).getCenter(new Vector3())
  const wrap = new Group()
  g.position.sub(c)
  wrap.add(g)
  g = wrap
  if (baked) g = bake(g, shadows)
  g.traverse((o) => {
    if (o.isMesh) o.castShadow = shadows
  })
  return g
}

// --- Thumbnails -------------------------------------------------------------------------
// Renders each model once into a transparent PNG (data URL) with the main renderer.
const thumbs = new Map()
export function thumbnail(renderer, id, env = null, size = 160, build = itemModel) {
  if (thumbs.has(id)) return thumbs.get(id)
  const scene = new Scene()
  scene.environment = env
  scene.environmentIntensity = 0.8
  scene.add(new AmbientLight('#ffffff', 1.6))
  const key = new DirectionalLight('#ffffff', 2.6)
  key.position.set(2, 3, 4)
  const rim = new DirectionalLight('#9fd8ff', 1.2)
  rim.position.set(-3, 1, -2)
  scene.add(key, rim)
  const model = build(id)
  model.rotation.y = -0.5
  model.rotation.x = 0.15
  scene.add(model)
  const bb = new Box3().setFromObject(model)
  const c = bb.getCenter(new Vector3())
  const r = bb.getSize(new Vector3()).length() * 0.5
  const cam = new PerspectiveCamera(30, 1, 0.01, 50)
  const dist = r / Math.sin((15 * Math.PI) / 180)
  cam.position.set(c.x, c.y + r * 0.2, c.z + dist)
  cam.lookAt(c)

  const rt = new WebGLRenderTarget(size, size)
  const prevTarget = renderer.getRenderTarget()
  const prevClear = renderer.getClearAlpha()
  renderer.setRenderTarget(rt)
  renderer.setClearColor(0x000000, 0)
  renderer.clear()
  renderer.render(scene, cam)
  const px = new Uint8Array(size * size * 4)
  renderer.readRenderTargetPixels(rt, 0, 0, size, size, px)
  renderer.setRenderTarget(prevTarget)
  renderer.setClearAlpha(prevClear)
  rt.dispose()

  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')
  const img = ctx.createImageData(size, size)
  // Flip rows (GL origin is bottom-left) and convert linear -> sRGB.
  const lut = new Uint8Array(256)
  for (let i = 0; i < 256; i++) {
    const v = i / 255
    lut[i] = Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055))
  }
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const s = ((size - 1 - y) * size + x) * 4
      const d = (y * size + x) * 4
      img.data[d] = lut[px[s]]
      img.data[d + 1] = lut[px[s + 1]]
      img.data[d + 2] = lut[px[s + 2]]
      img.data[d + 3] = px[s + 3]
    }
  }
  ctx.putImageData(img, 0, 0)
  const url = canvas.toDataURL('image/png')
  thumbs.set(id, url)
  return url
}


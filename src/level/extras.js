// Things hidden in a dirty pool: treasures and critters buried under the grime
// (they pop out once the grime over them is scrubbed away), sunken leaves on
// the floor (one instanced draw; the brush flicks them away), and the garden
// standpipe where a dirty bucket is refilled.
import {
  CircleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  SphereGeometry,
  TorusGeometry,
} from 'three'
import { add, box, cyl, mat } from '../lobby/kit.js'
import { POOL, STEPS, TAP, TREASURES } from './data.js'

// --- Treasure / critter models (about 0.3 m across, centred on the origin) ---
const sphere = (r, d = 1) => new IcosahedronGeometry(r, d)
const BUILD = {
  duck() {
    const g = new Group()
    const y = mat('#ffd23f', { roughness: 0.4 })
    add(g, sphere(0.14, 2), y, 0, 0, 0).scale.set(1.25, 0.85, 1)
    add(g, sphere(0.085, 2), y, 0.1, 0.13, 0)
    add(g, new ConeGeometry(0.035, 0.08, 10), mat('#ff8a2e'), 0.2, 0.12, 0, 0, 0, -Math.PI / 2)
    for (const s of [-1, 1]) add(g, sphere(0.014, 1), mat('#0d1b3d'), 0.16, 0.16, s * 0.045)
    return g
  },
  key() {
    const g = new Group()
    const b = mat('#c9a13a', { metalness: 0.7, roughness: 0.3 })
    add(g, new TorusGeometry(0.06, 0.018, 8, 18), b, -0.14, 0, 0)
    add(g, cyl(0.016, 0.016, 0.26, 8), b, 0.02, 0, 0, 0, 0, Math.PI / 2)
    add(g, box(0.02, 0.05, 0.02), b, 0.12, -0.03, 0)
    add(g, box(0.02, 0.035, 0.02), b, 0.08, -0.025, 0)
    return g
  },
  boat() {
    const g = new Group()
    add(g, box(0.3, 0.07, 0.12), mat('#e23b3b'), 0, 0, 0)
    add(g, box(0.26, 0.02, 0.1), mat('#ffffff'), 0, 0.045, 0)
    add(g, cyl(0.008, 0.008, 0.22, 6), mat('#8a5a32'), 0, 0.15, 0)
    const sail = new Group()
    add(sail, new ConeGeometry(0.08, 0.18, 3), mat('#f4f7fb', { side: DoubleSide }), 0, 0, 0)
    sail.position.set(0.045, 0.15, 0)
    sail.scale.set(0.9, 1, 0.15)
    g.add(sail)
    return g
  },
  shades() {
    const g = new Group()
    const f = mat('#14181f', { roughness: 0.3 })
    const lens = mat('#2a3f5c', { metalness: 0.4, roughness: 0.1 })
    for (const s of [-1, 1]) {
      add(g, new TorusGeometry(0.06, 0.012, 6, 16), f, s * 0.075, 0, 0)
      add(g, new CircleGeometry(0.058, 16), lens, s * 0.075, 0, 0.001)
      add(g, box(0.012, 0.012, 0.16), f, s * 0.13, 0.01, -0.08)
    }
    add(g, box(0.04, 0.012, 0.012), f, 0, 0.02, 0)
    return g
  },
  bauble() {
    const g = new Group()
    add(g, sphere(0.12, 2), mat('#e8b52f', { metalness: 0.75, roughness: 0.2 }), 0, 0, 0)
    add(g, cyl(0.035, 0.035, 0.04, 10), mat('#c9d2dd', { metalness: 0.7 }), 0, 0.13, 0)
    add(g, new TorusGeometry(0.02, 0.006, 6, 12), mat('#c9d2dd', { metalness: 0.7 }), 0, 0.16, 0)
    return g
  },
  coin() {
    const g = new Group()
    const gold = mat('#e8b52f', { metalness: 0.85, roughness: 0.25 })
    add(g, cyl(0.12, 0.12, 0.025, 24), gold, 0, 0, 0, 0, Math.PI / 2)
    add(g, new TorusGeometry(0.105, 0.01, 6, 24), mat('#b8851e', { metalness: 0.8 }), 0, 0, 0.014)
    add(g, box(0.05, 0.08, 0.01), mat('#b8851e', { metalness: 0.8 }), 0, 0, 0.014)
    return g
  },
  watch() {
    const g = new Group()
    const s = mat('#c8d0da', { metalness: 0.85, roughness: 0.2 })
    add(g, new TorusGeometry(0.075, 0.018, 8, 20), s, 0, 0, 0)
    add(g, new CircleGeometry(0.07, 20), mat('#f4f7fb'), 0, 0, 0.004)
    add(g, box(0.006, 0.05, 0.004), mat('#0d1b3d'), 0, 0.02, 0.008)
    add(g, box(0.035, 0.006, 0.004), mat('#0d1b3d'), 0.015, 0, 0.008)
    for (const k of [-1, 1]) add(g, box(0.06, 0.1, 0.012), mat('#5d3b20'), 0, k * 0.13, -0.004)
    return g
  },
  pearl() {
    const g = new Group()
    const shell = mat('#f0c9d6', { roughness: 0.5, side: DoubleSide })
    const bottom = add(g, new SphereGeometry(0.13, 18, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), shell, 0, 0.02, 0)
    bottom.scale.y = 0.45
    const top = add(g, new SphereGeometry(0.13, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2), shell, 0, 0.04, -0.06, 0, -0.7)
    top.scale.y = 0.45
    add(g, sphere(0.05, 2), mat('#fdfbff', { roughness: 0.1, metalness: 0.2, emissive: '#3a3a4a' }), 0, 0.05, 0.02)
    return g
  },
  ring() {
    const g = new Group()
    add(g, new TorusGeometry(0.08, 0.016, 10, 24), mat('#ffd23f', { metalness: 0.9, roughness: 0.15 }), 0, 0, 0)
    add(g, new IcosahedronGeometry(0.04, 0), mat('#e8fbff', { metalness: 0.2, roughness: 0.02, emissive: '#5fb8ff', emissiveIntensity: 0.4 }), 0, 0.1, 0)
    return g
  },
  frog() {
    const g = new Group()
    const green = mat('#4fbf5a', { roughness: 0.6 })
    add(g, sphere(0.12, 2), green, 0, 0, 0).scale.set(1.2, 0.7, 1)
    add(g, sphere(0.08, 2), green, 0.1, 0.06, 0).scale.set(1, 0.8, 1.2)
    for (const s of [-1, 1]) {
      add(g, sphere(0.035, 1), mat('#ffffff'), 0.14, 0.12, s * 0.05)
      add(g, sphere(0.018, 1), mat('#0d1b3d'), 0.165, 0.125, s * 0.05)
      add(g, sphere(0.05, 1), green, -0.08, -0.04, s * 0.1).scale.set(1.4, 0.6, 0.8)
    }
    add(g, box(0.06, 0.02, 0.1), mat('#ff6b8a'), 0.17, 0.02, 0) // cheeky tongue-ish mouth
    return g
  },
  snail() {
    const g = new Group()
    add(g, new TorusGeometry(0.06, 0.04, 10, 18), mat('#c9772e', { roughness: 0.5 }), 0, 0.06, 0)
    add(g, sphere(0.035, 1), mat('#e89a4a'), 0, 0.06, 0.03)
    const body = add(g, new CylinderGeometry(0.035, 0.04, 0.24, 10), mat('#b8c48a', { roughness: 0.6 }), 0.02, -0.01, 0, 0, 0, Math.PI / 2)
    body.scale.set(1, 1, 0.7)
    for (const s of [-1, 1]) add(g, cyl(0.006, 0.006, 0.07, 6), mat('#b8c48a'), 0.13, 0.04, s * 0.02, 0, 0, -0.4)
    return g
  },
}
export function treasureModel(id) {
  const g = (BUILD[id] || BUILD.duck)()
  const wrap = new Group()
  wrap.add(g)
  return wrap
}

// --- Hidden treasures + critters ---------------------------------------------
export function createTreasures(parent) {
  const list = []
  const pick = (rand) => {
    const total = TREASURES.reduce((s, t) => s + t.weight, 0)
    let r = rand() * total
    for (const t of TREASURES) if ((r -= t.weight) <= 0) return t
    return TREASURES[0]
  }
  function reset(count, rand) {
    for (const it of list) parent.remove(it.model)
    list.length = 0
    const { x0, x1, z0, z1, depth } = POOL
    for (let i = 0; i < count; i++) {
      const def = pick(rand)
      // On the open floor (clear of the steps) with some spacing.
      let x = 0
      let z = 0
      const sx = Math.min(3.2, STEPS.n * STEPS.run + 0.4) // clear of the steps (small pools have short ones)
      const gap = Math.min(2.5, (x1 - x0) / 3)
      for (let tries = 0; tries < 20; tries++) {
        x = x0 + sx + rand() * Math.max(0.2, x1 - x0 - sx - 1)
        z = z0 + 0.8 + rand() * Math.max(0.2, z1 - z0 - 1.6)
        if (list.every((o) => Math.hypot(o.x - x, o.z - z) > gap)) break
      }
      const model = treasureModel(def.id)
      model.visible = false
      model.position.set(x, -depth + 0.08, z)
      model.rotation.y = rand() * Math.PI * 2
      parent.add(model)
      list.push({ def, x, z, u: x - x0, v: z - z0, model, state: 'hidden', t: 0, hint: rand() * 3 })
    }
  }
  return { list, reset }
}

// --- Sunken leaves (one InstancedMesh) ---------------------------------------
function leafGeometry() {
  const g = new PlaneGeometry(0.26, 0.16, 2, 1)
  // Pinch the ends into a leaf and lay it flat with a slight curl.
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)
    const y = p.getY(i)
    const k = 1 - Math.abs(x) / 0.13
    p.setY(i, y * Math.max(0.05, k))
    p.setZ(i, Math.abs(y) * 0.25)
  }
  g.rotateX(-Math.PI / 2)
  g.computeVertexNormals()
  return g
}
const LEAF_COLS = ['#8a5a26', '#a8692a', '#6b4a22', '#9a7a2a', '#5d6a2a', '#b8742e']
export function createLeaves(parent, max = 140) {
  const m = new MeshStandardMaterial({ roughness: 0.85, side: DoubleSide })
  const mesh = new InstancedMesh(leafGeometry(), m, max)
  mesh.frustumCulled = false
  mesh.count = 0
  parent.add(mesh)
  const leaves = []
  const o = new Object3D()
  const hide = new Matrix4().makeScale(0, 0, 0)
  // tint = optional list of leaf colours (autumn / spooky pools).
  let lastTint = null
  const tmpCol = new Color()
  function reset(n, rand, tint = null) {
    lastTint = tint
    const cols = tint?.length ? tint : LEAF_COLS
    leaves.length = 0
    const { x0, x1, z0, z1, depth } = POOL
    n = Math.min(max, n)
    // Leaves gather in clumps (corners + a few random drifts).
    const clumps = []
    for (let i = 0; i < 7; i++) clumps.push([x0 + 0.6 + rand() * (x1 - x0 - 1.2), z0 + 0.6 + rand() * (z1 - z0 - 1.2)])
    clumps.push([x1 - 0.7, z0 + 0.7], [x1 - 0.7, z1 - 0.7], [Math.min(x1 - 0.7, x0 + 3.4), z1 - 0.7])
    for (let i = 0; i < n; i++) {
      const c = clumps[i % clumps.length]
      const a = rand() * Math.PI * 2
      const r = Math.sqrt(rand()) * 1.1
      const x = Math.min(x1 - 0.15, Math.max(x0 + 0.15, c[0] + Math.cos(a) * r))
      const z = Math.min(z1 - 0.15, Math.max(z0 + 0.15, c[1] + Math.sin(a) * r))
      const s = 0.8 + rand() * 0.6
      o.position.set(x, -depth + 0.015 + rand() * 0.02, z)
      o.rotation.set((rand() - 0.5) * 0.3, rand() * Math.PI * 2, (rand() - 0.5) * 0.3)
      o.scale.setScalar(s)
      o.updateMatrix()
      mesh.setMatrixAt(i, o.matrix)
      const col = cols[Math.floor(rand() * cols.length)]
      mesh.setColorAt(i, m.color.set(col))
      leaves.push({ x, z, on: true, col })
    }
    m.color.set('#ffffff')
    mesh.count = n
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  }
  // Brush over (x, z) on the floor: flick every leaf within r away. Calls fn(leaf) for each.
  function sweep(x, z, r, fn) {
    let n = 0
    for (let i = 0; i < leaves.length; i++) {
      const l = leaves[i]
      if (!l.on) continue
      if ((l.x - x) ** 2 + (l.z - z) ** 2 > r * r) continue
      l.on = false
      mesh.setMatrixAt(i, hide)
      n++
      fn?.(l)
    }
    if (n) mesh.instanceMatrix.needsUpdate = true
    return n
  }
  // A leaf blown in (hazards.js): lands on the floor at (x, z). False when every slot is taken.
  function drop(x, z, rand = Math.random) {
    let i = leaves.findIndex((l) => !l.on)
    if (i < 0) {
      if (leaves.length >= max) return false
      i = leaves.length
      leaves.push({ x, z, on: false, col: '#a8692a' })
      mesh.count = leaves.length
    }
    const l = leaves[i]
    const cols = lastTint?.length ? lastTint : LEAF_COLS
    l.x = x
    l.z = z
    l.on = true
    l.col = cols[Math.floor(rand() * cols.length)]
    o.position.set(x, -POOL.depth + 0.015, z)
    o.rotation.set((rand() - 0.5) * 0.3, rand() * Math.PI * 2, (rand() - 0.5) * 0.3)
    o.scale.setScalar(0.8 + rand() * 0.6)
    o.updateMatrix()
    mesh.setMatrixAt(i, o.matrix)
    mesh.setColorAt(i, tmpCol.set(l.col))
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    return true
  }
  return {
    mesh,
    reset,
    sweep,
    drop,
    get left() {
      return leaves.reduce((s, l) => s + (l.on ? 1 : 0), 0)
    },
    setVisible(on) {
      mesh.visible = on
    },
  }
}

// --- Garden standpipe + hose reel (static, baked with the yard) --------------
export function buildTap(parent, solids) {
  const g = new Group()
  const wood = mat('#8a5a32')
  const brass = mat('#c9a13a', { metalness: 0.75, roughness: 0.3 })
  const green = mat('#2fbf5a', { roughness: 0.5 })
  add(g, box(0.22, 1.1, 0.22), wood, 0, 0.55, 0).castShadow = true
  add(g, box(0.3, 0.06, 0.3), mat('#f8fbff', { roughness: 0.9 }), 0, 1.13, 0) // snow cap
  add(g, cyl(0.03, 0.03, 0.2, 8), brass, 0, 0.85, 0.16, 0, Math.PI / 2)
  add(g, cyl(0.022, 0.03, 0.1, 8), brass, 0, 0.8, 0.26)
  add(g, new TorusGeometry(0.05, 0.012, 6, 12), mat('#d8333a'), 0, 0.95, 0.16, 0, Math.PI / 2)
  // Hose reel beside it.
  add(g, cyl(0.28, 0.28, 0.05, 20), green, 0.55, 0.35, 0, 0, 0, Math.PI / 2)
  add(g, cyl(0.28, 0.28, 0.05, 20), green, 0.85, 0.35, 0, 0, 0, Math.PI / 2)
  add(g, cyl(0.2, 0.2, 0.28, 16), mat('#3a8f4a', { roughness: 0.7 }), 0.7, 0.35, 0, 0, 0, Math.PI / 2)
  add(g, box(0.06, 0.4, 0.06), mat('#5d6a7a'), 0.55, 0.2, 0)
  add(g, box(0.06, 0.4, 0.06), mat('#5d6a7a'), 0.85, 0.2, 0)
  // A drain grate under the tap.
  add(g, box(0.5, 0.02, 0.5), mat('#5d6a7a', { metalness: 0.5 }), 0, 0.01, 0.35)
  g.position.set(TAP.x, 0, TAP.z)
  parent.add(g)
  solids.push([0.14, 0.6, 0.14, TAP.x, 0.6, TAP.z, 0, 0])
  solids.push([0.25, 0.35, 0.3, TAP.x + 0.7, 0.35, TAP.z, 0, 0])
}

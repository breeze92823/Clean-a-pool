// Guidance: a small navigation graph around the yard (truck -> gate -> side
// path -> backyard -> pool ring, shed, bin), shortest path with line-of-sight
// shortcuts, drawn as a trail of glowing chevrons on the ground that pulse
// toward the goal, plus a bobbing chevron beacon over the goal itself.
import { AdditiveBlending, Color, DoubleSide, DynamicDrawUsage, Group, InstancedMesh, Matrix4, MeshBasicMaterial, Quaternion, Shape, ShapeGeometry, Vector3, Euler } from 'three'
import { HOUSE, POOL, SHED, TRUCK } from './data.js'

// Nodes 12..19 ring the pool; they follow the current pool shape (POOL is live, see rebuild()).
const NODES = [
  [0, -37], [0, -28.4], [0, -24], [0, -19.5], [13.5, -19.5], [14.5, -9], [14.5, -1], [13, 4],
  [-14.5, -19.5], [-15, -9], [-15, -1], [-13, 4],
  [-11.6, 4.6], [0, 4.4], [11.6, 4.6], [11.6, 12], [11.6, 19.4], [0, 19.6], [-11.6, 19.4], [-11.6, 12],
  [14, 20], [-6, 3.4], [-2.4, 3.4], [-17, 12.5], [6, 22],
]
function placeRing() {
  const { x0, x1, z0, z1 } = POOL
  const cx = (x0 + x1) / 2
  const n = x0 - 2.6
  const e = x1 + 2.6
  const zn = Math.min(z0 - 2.4, 4.6)
  const zs = z1 + 2.4
  const zm = (z0 + z1) / 2
  const ring = [[n, zn], [cx, zn - 0.2], [e, zn], [e, zm], [e, zs], [cx, zs], [n, zs], [n, zm]]
  ring.forEach((r, i) => (NODES[12 + i] = r))
}

function chevronGeo() {
  const s = new Shape()
  const w = 0.55
  const t = 0.22
  s.moveTo(-w, -0.25)
  s.lineTo(0, 0.25)
  s.lineTo(w, -0.25)
  s.lineTo(w - t, -0.25 - t * 0.6)
  s.lineTo(0, 0.25 - t * 1.4)
  s.lineTo(-w + t, -0.25 - t * 0.6)
  s.closePath()
  const g = new ShapeGeometry(s)
  return g
}

const segHit = (ax, az, bx, bz, cx, cz, dx, dz) => {
  const d = (bx - ax) * (dz - cz) - (bz - az) * (dx - cx)
  if (Math.abs(d) < 1e-9) return false
  const u = ((cx - ax) * (dz - cz) - (cz - az) * (dx - cx)) / d
  const v = ((cx - ax) * (bz - az) - (cz - az) * (bx - ax)) / d
  return u > 0 && u < 1 && v > 0 && v < 1
}

export function createGuide(parent, fences) {
  const pad = 0.85
  const rects = [
    [HOUSE.x0 - pad, HOUSE.z0 - 2.6, HOUSE.x1 + pad, HOUSE.z1 + 0.4], // house + front porch
    [-TRUCK.width / 2 - pad, TRUCK.z - 9, TRUCK.width / 2 + pad, TRUCK.z + 3.1], // truck
    [SHED.x - SHED.w / 2 - pad, SHED.z - SHED.d / 2 - pad, SHED.x + SHED.w / 2 + pad, SHED.z + SHED.d / 2 + pad],
    [POOL.x0 - 0.9, POOL.z0 - 0.9, POOL.x1 + 0.9, POOL.z1 + 0.9],
  ]
  const poolRect = rects[3]
  const segs = []
  for (const [x0, z0, x1, z1] of rects) segs.push([[x0, z0, x1, z0], [x1, z0, x1, z1], [x1, z1, x0, z1], [x0, z1, x0, z0]])
  const fenceSegs = fences.map((f) => f)
  const insideRect = (r, x, z) => x > r[0] && x < r[2] && z > r[1] && z < r[3]
  function clear(ax, az, bx, bz) {
    for (const f of fenceSegs) if (segHit(ax, az, bx, bz, f[0], f[1], f[2], f[3])) return false
    for (let i = 0; i < rects.length; i++) {
      const r = rects[i]
      if (insideRect(r, ax, az) || insideRect(r, bx, bz)) continue // start/goal inside (truck, shed, drained pool)
      for (const s of segs[i]) if (segHit(ax, az, bx, bz, s[0], s[1], s[2], s[3])) return false
    }
    return true
  }
  // Precomputed node graph (rebuilt when the pool shape changes).
  const N = NODES.length
  const adj = NODES.map(() => [])
  let builtFor = null
  function rebuild() {
    if (builtFor === POOL.shape) return
    builtFor = POOL.shape
    placeRing()
    poolRect.splice(0, 4, POOL.x0 - 0.9, POOL.z0 - 0.9, POOL.x1 + 0.9, POOL.z1 + 0.9)
    const ps = segs[3]
    const [x0, z0, x1, z1] = poolRect
    ps.splice(0, 4, [x0, z0, x1, z0], [x1, z0, x1, z1], [x1, z1, x0, z1], [x0, z1, x0, z0])
    for (const a of adj) a.length = 0
    for (let i = 0; i < N; i++)
      for (let j = i + 1; j < N; j++) {
        const [ax, az] = NODES[i]
        const [bx, bz] = NODES[j]
        const d = Math.hypot(ax - bx, az - bz)
        if (d < 26 && clear(ax, az, bx, bz)) {
          adj[i].push([j, d])
          adj[j].push([i, d])
        }
      }
    // Truck interior <-> ramp end is always linked (the door).
    adj[0].push([1, 8.6])
    adj[1].push([0, 8.6])
    path = null
  }

  function findPath(sx, sz, gx, gz) {
    if (clear(sx, sz, gx, gz)) return [[sx, sz], [gx, gz]]
    const dist = new Float64Array(N + 2).fill(Infinity)
    const prev = new Int32Array(N + 2).fill(-1)
    const S = N
    const G = N + 1
    const pts = [...NODES, [sx, sz], [gx, gz]]
    const edges = (i) => {
      if (i === S) {
        const out = []
        for (let j = 0; j < N; j++) {
          const d = Math.hypot(NODES[j][0] - sx, NODES[j][1] - sz)
          if (d < 30 && clear(sx, sz, NODES[j][0], NODES[j][1])) out.push([j, d])
        }
        // Inside the truck: always allowed to the door node.
        if (insideRect(rects[1], sx, sz)) out.push([1, Math.hypot(sx - NODES[1][0], sz - NODES[1][1])])
        return out
      }
      const out = adj[i].slice()
      const d = Math.hypot(pts[i][0] - gx, pts[i][1] - gz)
      if (d < 30 && clear(pts[i][0], pts[i][1], gx, gz)) out.push([G, d])
      return out
    }
    dist[S] = 0
    const done = new Uint8Array(N + 2)
    for (;;) {
      let u = -1
      let best = Infinity
      for (let i = 0; i < N + 2; i++) if (!done[i] && dist[i] < best) (best = dist[i]), (u = i)
      if (u < 0 || u === G) break
      done[u] = 1
      for (const [v, w] of edges(u)) {
        if (dist[u] + w < dist[v]) {
          dist[v] = dist[u] + w
          prev[v] = u
        }
      }
    }
    if (prev[G] < 0) return [[sx, sz], [gx, gz]]
    const path = []
    for (let v = G; v >= 0; v = prev[v]) path.unshift(pts[v])
    return path
  }

  // --- Drawing ---
  const MAX = 26
  const mat = new MeshBasicMaterial({ color: '#ffffff', transparent: true, blending: AdditiveBlending, depthWrite: false, side: DoubleSide, toneMapped: false })
  const geo = chevronGeo()
  const trail = new InstancedMesh(geo, mat, MAX)
  trail.instanceMatrix.setUsage(DynamicDrawUsage)
  trail.frustumCulled = false
  trail.renderOrder = 6
  for (let i = 0; i < MAX; i++) trail.setColorAt(i, new Color(0, 0, 0))
  trail.count = 0
  parent.add(trail)
  const beacon = new Group()
  const bmat = mat.clone()
  const bmeshes = []
  for (let i = 0; i < 3; i++) {
    const m = new InstancedMesh(geo, bmat, 1)
    m.setMatrixAt(0, new Matrix4())
    bmeshes.push(m)
    beacon.add(m)
  }
  bmat.color.set('#5fe0ff')
  beacon.visible = false
  parent.add(beacon)
  const cA = new Color('#2fd0ff')
  const col = new Color()
  const m4 = new Matrix4()
  const q = new Quaternion()
  const e = new Euler()
  const p = new Vector3()
  const one = new Vector3(1, 1, 1)
  let path = null
  let goal = null
  let replan = 0

  // Ground height under (x, z): truck floor, ramp, pool floor (drained) or deck.
  function groundY(x, z, poolY) {
    const zDoor = TRUCK.z + 3.1
    if (Math.abs(x) < 1.6 && z < zDoor && z > TRUCK.z - 3.6) return 1.07
    if (Math.abs(x) < 1.3 && z >= zDoor && z < zDoor + 3.8) return 1.02 - (z - zDoor) / 3.8
    if (x > POOL.x0 && x < POOL.x1 && z > POOL.z0 && z < POOL.z1) return poolY
    return 0.07
  }

  rebuild()
  return {
    rebuild,
    // goal: { x, z, y? } level-local, or null.
    setGoal(g) {
      goal = g
      replan = 0
      if (!g) {
        trail.count = 0
        beacon.visible = false
      }
    },
    get goal() {
      return goal
    },
    update(dt, t, px, pz, poolY, show = true) {
      if (!goal || !show) {
        trail.count = 0
        beacon.visible = false
        return
      }
      replan -= dt
      if (replan <= 0 || !path) {
        replan = 0.3
        path = findPath(px, pz, goal.x, goal.z)
      }
      // Walk the polyline from the player, dropping a chevron every 1.6 m.
      path[0] = [px, pz]
      let n = 0
      let carry = 1.4
      const spacing = 1.6
      for (let i = 0; i < path.length - 1 && n < MAX; i++) {
        const [ax, az] = path[i]
        const [bx, bz] = path[i + 1]
        const len = Math.hypot(bx - ax, bz - az)
        const yaw = Math.atan2(bx - ax, bz - az)
        let d = carry
        while (d < len && n < MAX) {
          const k = d / len
          const x = ax + (bx - ax) * k
          const z = az + (bz - az) * k
          const remain = Math.hypot(goal.x - x, goal.z - z)
          if (remain < 1.2) break
          p.set(x, groundY(x, z, poolY) + 0.02, z)
          e.set(-Math.PI / 2, yaw + Math.PI, 0, 'YXZ')
          q.setFromEuler(e)
          const s = 1.15
          m4.compose(p, q, one.set(s, s, s))
          trail.setMatrixAt(n, m4)
          const wave = 0.5 + 0.5 * Math.sin(t * 6 - n * 0.7)
          const fade = Math.min(1, (n + 1) / 3) * Math.min(1, remain / 3)
          col.copy(cA).multiplyScalar((0.35 + wave * 0.75) * fade)
          trail.setColorAt(n, col)
          n++
          d += spacing
        }
        carry = d - len
      }
      trail.count = n
      trail.instanceMatrix.needsUpdate = true
      if (trail.instanceColor) trail.instanceColor.needsUpdate = true
      // Beacon: three chevrons pointing down, stacked and bobbing above the goal.
      beacon.visible = true
      const gy = goal.y ?? groundY(goal.x, goal.z, poolY)
      beacon.position.set(goal.x, gy, goal.z)
      beacon.rotation.y = t * 1.5
      bmeshes.forEach((b, i) => {
        b.position.set(0, 0.6 + i * 0.45 + Math.sin(t * 4 - i * 0.8) * 0.12, 0)
        b.rotation.set(0, 0, Math.PI)
        b.scale.setScalar(0.9 - i * 0.15)
      })
      bmat.opacity = 0.7 + Math.sin(t * 5) * 0.3
    },
  }
}

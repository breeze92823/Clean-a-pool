// Floating trash: one InstancedMesh per kind (vertex-coloured, flat-shaded
// low-poly models from models.js), bobbing, spinning and drifting on the water
// and bouncing off the walls. A collected item flies into the net head and
// shrinks away. When the pool drains, whatever is left settles on the floor.
import { Color, DynamicDrawUsage, InstancedMesh, Matrix4, MeshStandardMaterial, Quaternion, Vector3, Euler } from 'three'
import { rng } from '../lobby/kit.js'
import { POOL, TRASH } from './data.js'
import { TRASH_COLORS, trashGeometry } from './models.js'

const _m = new Matrix4()
const _q = new Quaternion()
const _e = new Euler()
const _p = new Vector3()
const _s = new Vector3()
const ZERO = new Matrix4().makeScale(0, 0, 0)

// mix = [{ id, weight, size }] (a location's own trash, scenery.js); defaults to the winter TRASH list.
export function createTrash(parent, count, seed = 1, mix = TRASH) {
  const R = rng(seed)
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.55, flatShading: true })
  const kinds = (mix || TRASH).map((k) => ({ ...k, geo: trashGeometry(k.id), mesh: null, items: [] }))
  const totalW = kinds.reduce((s, k) => s + k.weight, 0)
  const items = []
  const pick = () => {
    let r = R() * totalW
    for (const k of kinds) if ((r -= k.weight) <= 0) return k
    return kinds[0]
  }
  for (let i = 0; i < count; i++) {
    const k = pick()
    const it = {
      kind: k,
      idx: k.items.length,
      x: POOL.x0 + 0.6 + R() * (POOL.x1 - POOL.x0 - 1.2),
      z: POOL.z0 + 0.6 + R() * (POOL.z1 - POOL.z0 - 1.2),
      y: POOL.water,
      vx: (R() - 0.5) * 0.12,
      vz: (R() - 0.5) * 0.12,
      yaw: R() * Math.PI * 2,
      spin: (R() - 0.5) * 0.6,
      tilt: (R() - 0.5) * 0.5,
      phase: R() * 10,
      scale: 0.85 + R() * 0.35,
      state: 'float', // float | fly | gone
      t: 0,
      from: new Vector3(),
      size: k.size,
      grabbed: false,
    }
    k.items.push(it)
    items.push(it)
  }
  for (const k of kinds) {
    if (!k.items.length) continue
    k.mesh = new InstancedMesh(k.geo, material, k.items.length)
    k.mesh.instanceMatrix.setUsage(DynamicDrawUsage)
    k.mesh.castShadow = true
    k.mesh.frustumCulled = false
    parent.add(k.mesh)
  }

  let remaining = items.reduce((s, it) => s + 1, 0)
  const api = {
    items,
    total: items.length,
    get remaining() {
      return remaining
    },
    // Nearest floating item to (x, z) within r (on the water surface).
    nearest(x, z, r, skip) {
      let best = null
      let bd = r * r
      for (const it of items) {
        if (it.state !== 'float' || (skip && skip(it))) continue
        const d = (it.x - x) ** 2 + (it.z - z) ** 2
        if (d < bd) {
          bd = d
          best = it
        }
      }
      return best
    },
    // Starts the fly-to-net animation; `target` is read every frame until it lands.
    collect(it) {
      it.state = 'fly'
      it.t = 0
      it.from.set(it.x, it.y, it.z)
      remaining--
    },
    // A co-op partner took it: gone at once (no fly-to-net).
    vanish(it) {
      if (!it || it.state !== 'float') return
      it.state = 'gone'
      remaining--
    },
    // Wind (hazards.js): up to n collected items blow back in along the `side` edge (-1 west, 1 east).
    // Returns how many came back.
    refloat(n, side = 1, rand = Math.random) {
      let k = 0
      for (const it of items) {
        if (k >= n) break
        if (it.state !== 'gone') continue
        it.state = 'float'
        it.hidden = false
        it.x = side > 0 ? POOL.x1 - 0.5 : POOL.x0 + 0.5
        it.z = POOL.z0 + 0.6 + rand() * (POOL.z1 - POOL.z0 - 1.2)
        it.vx = -side * (0.6 + rand() * 0.6)
        it.vz = (rand() - 0.5) * 0.4
        remaining++
        k++
      }
      return k
    },
    // A gust: every floating item drifts along (dx, dz) (m/s added).
    gust(dx, dz) {
      for (const it of items) {
        if (it.state !== 'float') continue
        it.vx += dx
        it.vz += dz
      }
    },
    // Pushes floating items away from a point (net splash, spray).
    push(x, z, r, power) {
      for (const it of items) {
        if (it.state !== 'float') continue
        const dx = it.x - x
        const dz = it.z - z
        const d = Math.hypot(dx, dz)
        if (d < r && d > 0.01) {
          const k = (1 - d / r) * power
          it.vx += (dx / d) * k
          it.vz += (dz / d) * k
        }
      }
    },
    update(dt, t, waterY, floorY, target) {
      const drained = waterY < floorY + 0.25
      for (const k of kinds) {
        if (!k.mesh) continue
        for (const it of k.items) {
          if (it.state === 'gone') {
            if (!it.hidden) {
              k.mesh.setMatrixAt(it.idx, ZERO)
              it.hidden = true
            }
            continue
          }
          if (it.state === 'fly') {
            it.t += dt * 3.2
            const e = Math.min(1, it.t)
            _p.lerpVectors(it.from, target, e * e)
            _p.y += Math.sin(e * Math.PI) * 0.8
            const sc = it.scale * (1 - e * 0.85)
            _e.set(it.tilt + e * 4, it.yaw + e * 6, 0)
            _m.compose(_p, _q.setFromEuler(_e), _s.set(sc, sc, sc))
            k.mesh.setMatrixAt(it.idx, _m)
            if (e >= 1) it.state = 'gone'
            continue
          }
          // Floating: drift, damp, bounce off the walls, bob with the ripples.
          it.vx *= 1 - dt * 0.4
          it.vz *= 1 - dt * 0.4
          if (!drained) {
            it.vx += Math.sin(t * 0.3 + it.phase) * 0.02 * dt
            it.vz += Math.cos(t * 0.25 + it.phase * 1.3) * 0.02 * dt
            it.x += it.vx * dt
            it.z += it.vz * dt
          }
          const m = 0.35
          if (it.x < POOL.x0 + m) (it.x = POOL.x0 + m), (it.vx = Math.abs(it.vx))
          if (it.x > POOL.x1 - m) (it.x = POOL.x1 - m), (it.vx = -Math.abs(it.vx))
          if (it.z < POOL.z0 + m) (it.z = POOL.z0 + m), (it.vz = Math.abs(it.vz))
          if (it.z > POOL.z1 - m) (it.z = POOL.z1 - m), (it.vz = -Math.abs(it.vz))
          const surface = Math.max(floorY + 0.12, waterY)
          const bob = drained ? 0 : Math.sin(t * 1.6 + it.phase) * 0.05
          it.y = surface + bob
          it.yaw += it.spin * dt * (drained ? 0 : 1)
          _e.set(it.tilt * (drained ? 0.3 : 1) + Math.sin(t + it.phase) * 0.08, it.yaw, Math.cos(t * 1.3 + it.phase) * 0.08)
          _p.set(it.x, it.y, it.z)
          _m.compose(_p, _q.setFromEuler(_e), _s.set(it.scale, it.scale, it.scale))
          k.mesh.setMatrixAt(it.idx, _m)
        }
        k.mesh.instanceMatrix.needsUpdate = true
      }
    },
    setVisible(on) {
      for (const k of kinds) if (k.mesh) k.mesh.visible = on
    },
    dispose() {
      for (const k of kinds) {
        if (!k.mesh) continue
        parent.remove(k.mesh)
        k.mesh.dispose()
        k.geo.dispose()
      }
      material.dispose()
    },
    colorOf(it) {
      return TRASH_COLORS[it.kind.id] || '#ffffff'
    },
  }
  return api
}
void Color

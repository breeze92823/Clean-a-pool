// Pool hazards and special dirt (lobby tiers + contracts, level/data.js VARIANTS + HAZARDS):
//  - oil slicks (floating, spreading patches; scoop them with the net, spray or foam them)
//  - ice floes (cover the trash under them until broken; the gun breaks them fastest)
//  - wind gusts (push the litter about and blow some already netted back in)
//  - falling leaves (drift onto the drained floor and leave small stains)
//  - a muddy frog (hops over the drained floor leaving mud; catch it for Coins)
//  - a rain shower (wets the grime: tougher for a while, a few splashes of fresh algae)
// Everything is cheap on phones: one mesh per oil patch (at most 6), one InstancedMesh for the
// ice, particle bursts from the level's pools and no new lights.
import { CanvasTexture, CircleGeometry, Color, CylinderGeometry, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Object3D, SRGBColorSpace, Vector3 } from 'three'
import { treasureModel } from './extras.js'
import { HAZARDS, POOL } from './data.js'

const UP = new Vector3(0, 1, 0)
const MAX_OIL = 6
const MAX_ICE = 10

// An oily sheen: dark centre, rainbow swirl rim (painted once).
function oilTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')
  const rg = g.createRadialGradient(64, 64, 4, 64, 64, 63)
  rg.addColorStop(0, 'rgba(20,16,28,0.95)')
  rg.addColorStop(0.55, 'rgba(36,26,46,0.9)')
  rg.addColorStop(0.72, 'rgba(120,60,160,0.75)')
  rg.addColorStop(0.82, 'rgba(40,170,180,0.6)')
  rg.addColorStop(0.9, 'rgba(230,200,60,0.45)')
  rg.addColorStop(1, 'rgba(0,0,0,0)')
  g.fillStyle = rg
  g.fillRect(0, 0, 128, 128)
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  return t
}

// ctx (from the level): { root, pool, trash: () => trash, leaves, fx, sfx, ui, earn(what, x, y, z, color),
// setHardMul(k), P (particle budget), coopOn: () => bool }
export function createHazards(ctx) {
  const { root, pool, leaves, fx, sfx, ui, earn, setHardMul } = ctx
  const P = ctx.P ?? 1
  // --- Oil ---
  const oilMat = new MeshStandardMaterial({ map: oilTexture(), transparent: true, depthWrite: false, roughness: 0.12, metalness: 0.5 })
  const oilGeo = new CircleGeometry(1, 28).rotateX(-Math.PI / 2)
  const oils = []
  for (let i = 0; i < MAX_OIL; i++) {
    const m = new Mesh(oilGeo, oilMat)
    m.visible = false
    m.renderOrder = 2
    root.add(m)
    oils.push({ mesh: m, on: false, x: 0, z: 0, r: 0, max: 0, vx: 0, vz: 0 })
  }
  // --- Ice ---
  const iceMat = new MeshStandardMaterial({ color: '#ffffff', roughness: 0.2, metalness: 0.05, transparent: true, opacity: 0.95, emissive: '#d8f3ff', emissiveIntensity: 0.45 })
  const ice = new InstancedMesh(new CylinderGeometry(1, 1, 0.22, 6), iceMat, MAX_ICE)
  ice.count = 0
  ice.frustumCulled = false
  ice.castShadow = true
  root.add(ice)
  const floes = []
  const o = new Object3D()
  const ZERO = new Matrix4().makeScale(0, 0, 0)
  // --- Frog ---
  const frog = treasureModel('frog')
  frog.visible = false
  frog.scale.setScalar(1.3)
  root.add(frog)
  const F = { on: false, from: new Vector3(), to: new Vector3(), t: 0, hops: 0, wait: 0, caught: false }

  let cfg = {}
  let H = {}
  const st = { windT: 0, leafT: 0, frogDone: 0, rainT: -1, rainDone: false, oilDrained: false, wasPhase: '' }
  const tmp = new Vector3()
  const rand = () => Math.random()
  const inPool = (m = 0.5) => [POOL.x0 + m + rand() * (POOL.x1 - POOL.x0 - m * 2), POOL.z0 + m + rand() * (POOL.z1 - POOL.z0 - m * 2)]

  function reset({ variant, tier = 0, contract = null, tutorial = false }) {
    const all = !!contract?.hazards
    cfg = { oil: variant.oil || 0, ice: variant.ice || 0, all }
    // Hazards by pool tier (HAZARDS[k].tier), all of them on Nightmare contracts; never in the tutorial.
    H = {}
    for (const k of Object.keys(HAZARDS)) H[k] = !tutorial && (all || tier >= HAZARDS[k].tier || (k === 'leaves' && !!variant.leafTint))
    Object.assign(st, { windT: 18 + rand() * 10, leafT: 6, frogDone: 0, rainT: -1, rainDone: false, oilDrained: false, oilMul: 1, wasPhase: 'trash' })
    if (all) st.windT = 10
    setHardMul(1)
    // Oil patches.
    for (let i = 0; i < MAX_OIL; i++) {
      const p = oils[i]
      p.on = !tutorial && i < cfg.oil
      p.mesh.visible = p.on
      if (!p.on) continue
      ;[p.x, p.z] = inPool(1.2)
      p.r = 0.6 + rand() * 0.5
      p.max = 1.6 + rand() * 0.8
      p.vx = (rand() - 0.5) * 0.1
      p.vz = (rand() - 0.5) * 0.1
    }
    // Ice floes.
    floes.length = 0
    const n = tutorial ? 0 : Math.min(MAX_ICE, cfg.ice)
    for (let i = 0; i < n; i++) {
      const [x, z] = inPool(1)
      floes.push({ x, z, r: 0.9 + rand() * 0.7, hp: 1, yaw: rand() * Math.PI, melt: 1, on: true })
    }
    ice.count = n
    // Frog away.
    F.on = false
    frog.visible = false
  }

  // Trash under an unbroken floe can't be reached.
  function covers(it) {
    for (const f of floes) if (f.on && f.melt >= 1 && (it.x - f.x) ** 2 + (it.z - f.z) ** 2 < f.r * f.r) return true
    return false
  }

  function bits(x, y, z, n, colors, power = 3) {
    for (let i = 0; i < n * P; i++) {
      const a = rand() * Math.PI * 2
      const s = power * (0.4 + rand() * 0.8)
      fx.bits.spawn({ x, y, z, vx: Math.cos(a) * s, vy: 2 + rand() * 3, vz: Math.sin(a) * s, life: 0.8 + rand() * 0.5, size: 0.16, color: colors[i % colors.length], gravity: -14, drag: 1 })
    }
  }

  // c: { phase, tool, using, aim (water point, level-local) | null, aimFloor ({ point, normal }) | null,
  //      waterY, floorY, power (tool power / toughness), drained, progress (0..1 sections) }
  function update(dt, t, c) {
    const trash = ctx.trash()
    // --- Oil: spreads; scooped by the net, sprayed by the gun, foamed. Leftover oil at the drain
    // smears the basin: the grime gets tougher.
    for (const p of oils) {
      if (!p.on) continue
      if (c.phase === 'trash') {
        p.r = Math.min(p.max, p.r + dt * 0.035)
        p.x = Math.min(POOL.x1 - p.r * 0.6, Math.max(POOL.x0 + p.r * 0.6, p.x + p.vx * dt))
        p.z = Math.min(POOL.z1 - p.r * 0.6, Math.max(POOL.z0 + p.r * 0.6, p.z + p.vz * dt))
        if (c.using && c.aim && (c.tool === 'net' || c.tool === 'gun' || c.tool === 'foamCannon')) {
          const d = Math.hypot(c.aim.x - p.x, c.aim.z - p.z)
          if (d < p.r + 0.3) {
            p.r -= dt * (c.tool === 'net' ? 0.9 : 1.6) * Math.min(3, Math.max(0.4, c.power))
            if (rand() < dt * 8) fx.bubble.spawn({ x: c.aim.x, y: c.waterY + 0.04, z: c.aim.z, vy: 0.3, life: 0.6, size: 0.18, color: '#7a5aa0', drag: 1 })
            if (rand() < dt * 3) sfx.squelch?.()
            if (p.r < 0.3) {
              p.on = false
              p.mesh.visible = false
              sfx.pop()
              bits(p.x, c.waterY + 0.1, p.z, 14, ['#3a2a4a', '#8a5ad0', '#3fd0c0'])
              earn('oil', p.x, c.waterY + 0.4, p.z, '#c9a8ff')
            }
          }
        }
      }
      p.mesh.position.set(p.x, c.waterY + 0.012, p.z)
      p.mesh.scale.setScalar(Math.max(0.01, p.r))
      p.mesh.rotation.y = t * 0.05
    }
    if (st.wasPhase === 'trash' && c.phase !== 'trash' && !st.oilDrained) {
      st.oilDrained = true
      const left = oils.filter((p) => p.on).length
      for (const p of oils) (p.on = false), (p.mesh.visible = false)
      if (left) {
        st.oilMul = 1 + left * 0.08
        setHardMul(st.oilMul)
        ui.toast(`${left} oil slick${left > 1 ? 's' : ''} went down the drain: the grime is ${Math.round(left * 8)}% tougher!`, '#ff9d6b')
      }
    }
    st.wasPhase = c.phase

    // --- Ice: drifts; any tool aimed at it chips it (the gun fastest); breaks into sparkles.
    let dirtyIce = false
    for (let i = 0; i < floes.length; i++) {
      const f = floes[i]
      if (!f.on) continue
      if (c.drained) {
        f.melt -= dt / 8 // settles on the floor and melts
        if (f.melt <= 0) {
          f.on = false
          ice.setMatrixAt(i, ZERO)
          dirtyIce = true
          continue
        }
      } else if (c.using && c.aim && (c.tool === 'net' || c.tool === 'gun' || c.tool === 'magnet')) {
        if (Math.hypot(c.aim.x - f.x, c.aim.z - f.z) < f.r) {
          f.hp -= dt * (c.tool === 'gun' ? 1.1 : 0.45) * Math.min(3, Math.max(0.35, c.power))
          if (rand() < dt * 10) fx.bits.spawn({ x: c.aim.x, y: c.waterY + 0.12, z: c.aim.z, vx: (rand() - 0.5) * 2, vy: 1.5 + rand() * 2, vz: (rand() - 0.5) * 2, life: 0.5, size: 0.12, color: '#e8fbff', gravity: -12, drag: 1 })
          if (rand() < dt * 4) sfx.tough()
          if (f.hp <= 0) {
            f.on = false
            ice.setMatrixAt(i, ZERO)
            dirtyIce = true
            sfx.crack()
            bits(f.x, c.waterY + 0.15, f.z, 22, ['#ffffff', '#cfeeff', '#9fd8ff'], 4)
            earn('ice', f.x, c.waterY + 0.4, f.z, '#9fe8ff')
            continue
          }
        }
      }
      f.x += Math.sin(t * 0.2 + i) * 0.03 * dt
      f.z += Math.cos(t * 0.17 + i * 2) * 0.03 * dt
      const y = c.drained ? c.floorY + 0.11 : c.waterY + 0.06
      o.position.set(f.x, y, f.z)
      o.rotation.set(0, f.yaw, 0)
      const k = f.melt * (0.85 + 0.15 * Math.max(0, f.hp))
      o.scale.set(f.r * k, 1, f.r * k)
      o.updateMatrix()
      ice.setMatrixAt(i, o.matrix)
      dirtyIce = true
    }
    if (dirtyIce) ice.instanceMatrix.needsUpdate = true

    // --- Wind: every so often while the trash is out.
    if (H.wind && c.phase === 'trash' && trash) {
      st.windT -= dt
      if (st.windT <= 0) {
        st.windT = (cfg.all ? 14 : 24) + rand() * 14
        const side = rand() < 0.5 ? -1 : 1
        trash.gust(-side * 0.9, (rand() - 0.5) * 0.4)
        sfx.whoosh()
        // Co-op pools must stay alike, so only a solo pool gets litter blown back in.
        const back = ctx.coopOn() ? 0 : trash.refloat(2 + Math.floor(rand() * 3), side)
        ui.toast(back ? `A gust of wind blew ${back} piece${back > 1 ? 's' : ''} of litter back in!` : 'A gust of wind pushes the litter around!', '#9fd8ff')
        for (let i = 0; i < 24 * P; i++) fx.bits.spawn({ x: side > 0 ? POOL.x1 + 1 : POOL.x0 - 1, y: 0.6 + rand() * 1.5, z: POOL.z0 + rand() * (POOL.z1 - POOL.z0), vx: -side * (5 + rand() * 3), vy: rand(), vz: (rand() - 0.5), life: 1.2, size: 0.08, color: '#ffffff', drag: 0.4 })
      }
    }

    // --- Falling leaves: onto the drained floor while scrubbing.
    if (H.leaves && c.phase === 'scrub') {
      st.leafT -= dt
      if (st.leafT <= 0) {
        st.leafT = 7 + rand() * 5
        const n = 2 + Math.floor(rand() * 3)
        for (let i = 0; i < n; i++) {
          const [x, z] = inPool(0.4)
          const delay = rand() * 900
          fx.bits.spawn({ x: x + (rand() - 0.5), y: 3.5, z, vx: (rand() - 0.5) * 0.6, vy: -0.6, vz: (rand() - 0.5) * 0.6, life: 1.4, size: 0.22, color: '#b8742e', gravity: -2.2, drag: 1.5 })
          setTimeout(() => {
            if (!leaves.drop(x, z)) return
            pool.grime.dirty(tmp.set(x, c.floorY + 0.01, z), UP, 0.3, 0.25)
          }, 1300 + delay)
        }
        sfx.rustle()
      }
    }

    // --- The frog: hops across the drained floor, leaving mud. Catch it (net or sponge) for Coins.
    if (H.frog && c.phase === 'scrub' && !F.on && st.frogDone < 2 && c.progress > (st.frogDone ? 0.6 : 0.25)) {
      F.on = true
      F.caught = false
      F.hops = 0
      F.wait = 0.4
      const side = rand() < 0.5 ? -1 : 1
      F.to.set(side > 0 ? POOL.x1 - 0.5 : POOL.x0 + 0.5, c.floorY, POOL.z0 + 1 + rand() * (POOL.z1 - POOL.z0 - 2))
      F.from.set(F.to.x + side * 1.5, 0, F.to.z)
      F.t = 0
      frog.visible = true
      sfx.ribbit()
      ui.toast('A muddy frog jumped in! Catch it before it tracks mud everywhere.', '#7dff8a')
    }
    if (F.on) {
      if (F.wait > 0) F.wait -= dt
      else {
        F.t += dt * 1.6
        const e = Math.min(1, F.t)
        frog.position.lerpVectors(F.from, F.to, e)
        frog.position.y += Math.sin(e * Math.PI) * 0.9
        frog.rotation.y = Math.atan2(F.to.x - F.from.x, F.to.z - F.from.z)
        if (e >= 1) {
          // Landed: mud, then the next hop (it leaves after 9).
          pool.grime.dirty(tmp.set(F.to.x, c.floorY + 0.01, F.to.z), UP, 0.5, 0.55)
          bits(F.to.x, c.floorY + 0.1, F.to.z, 6, ['#6b4a22', '#4a3520'], 1.5)
          F.hops++
          if (F.hops >= 9) {
            F.on = false
            frog.visible = false
            st.frogDone++
          } else {
            F.from.copy(F.to)
            const [x, z] = inPool(0.6)
            F.to.set(F.from.x + Math.max(-3, Math.min(3, x - F.from.x)), c.floorY, F.from.z + Math.max(-3, Math.min(3, z - F.from.z)))
            F.t = 0
            F.wait = 0.5 + rand() * 0.6
            if (rand() < 0.4) sfx.ribbit()
          }
        }
      }
      // Caught: aim at it with the net or sponge and use.
      const a = c.aimFloor?.point
      if (F.on && c.using && a && (c.tool === 'net' || c.tool === 'sponge') && Math.hypot(a.x - frog.position.x, a.z - frog.position.z) < 0.9) {
        F.on = false
        frog.visible = false
        st.frogDone++
        sfx.ribbit()
        sfx.sparkle()
        bits(frog.position.x, frog.position.y + 0.3, frog.position.z, 18, ['#7dff8a', '#ffffff', '#ffe27a'])
        earn('frog', frog.position.x, frog.position.y + 0.6, frog.position.z, '#7dff8a')
      }
    }

    // --- Rain: once a job, a shower partway through scrubbing.
    if (H.rain && c.phase === 'scrub' && !st.rainDone && st.rainT < 0 && c.progress > 0.35) {
      st.rainT = 14
      st.rainDone = true
      setHardMul((st.oilMul || 1) * 1.25)
      sfx.thunder?.()
      ui.toast('Rain shower! Wet grime is 25% tougher until it stops.', '#9fd8ff')
    }
    if (st.rainT >= 0) {
      st.rainT -= dt
      ctx.rainSound(st.rainT > 0)
      for (let i = 0; i < 40 * P * dt * 10; i++) {
        const [x, z] = inPool(-2)
        fx.bits.spawn({ x, y: 6 + rand() * 2, z, vx: 0.3, vy: -14, vz: 0, life: 0.6, size: 0.06, color: '#bfe6ff', drag: 0 })
      }
      if (rand() < dt * 2) {
        const [x, z] = inPool(0.4)
        pool.grime.dirty(tmp.set(x, c.floorY + 0.01, z), UP, 0.35, 0.2)
      }
      if (st.rainT < 0) {
        ctx.rainSound(false)
        setHardMul(st.oilMul || 1)
        ui.toast('The rain stopped.', '#7dd8ff')
      }
    }
  }

  function stop() {
    for (const p of oils) (p.on = false), (p.mesh.visible = false)
    floes.length = 0
    ice.count = 0
    F.on = false
    frog.visible = false
    if (st.rainT >= 0) ctx.rainSound(false)
    st.rainT = -1
  }

  return { reset, update, covers, stop, get active() { return H } }
}
void Color

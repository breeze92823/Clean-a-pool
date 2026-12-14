// High-resolution grime for the pool basin: one RGBA atlas holding every
// surface (floor + four walls) at DENSITY texels per metre, painted away by a
// soft round brush wherever a tool touches.
//   R = algae (the main layer; scrubs off at the tool's rate)
//   G = tough grime: black mould stains and the white calcium ring at the old
//       waterline (scrubs off far slower; stains "break" with a pop once their
//       hit points run out)
//   B = wetness (set where the brush passed, dries over ~10 s; the shader makes
//       wet tiles glossy)
//   A = sparkle (set when a section is finished; a glint sweeps across it)
// The CPU keeps float copies of R/G for precision, per-section sums for the
// 80-section progress, and uploads the texture at most once per frame (less on
// touch devices) and only when something changed.
import { ClampToEdgeWrapping, DataTexture, LinearFilter, RGBAFormat, Vector4 } from 'three'
import { POOL } from './data.js'

const PAD = 2 // texels between atlas regions (no bilinear bleed)
export const SURFACES = ['floor', 'north', 'south', 'west', 'east']
const CLEAN_AT = 0.1 // a section counts as clean under 10 % of its starting grime (the rest is wiped with a sparkle)
const CALC_RATE = 0.4 // calcium ring vs algae
const STAIN_RATE = 0.12 // unbroken stain vs algae (it erodes a little, then breaks)
const CRUST_RATE = 0.12 // calcium crust (tier 6+ pools): tough tools (scraper, power scrubber) crack it

// Small deterministic value noise (CPU side of the patchy look).
function makeNoise(seed) {
  const h = (x, y) => {
    let n = (x * 374761393 + y * 668265263 + seed * 982451653) | 0
    n = Math.imul(n ^ (n >>> 13), 1274126177)
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295
  }
  const vn = (x, y) => {
    const xi = Math.floor(x)
    const yi = Math.floor(y)
    let fx = x - xi
    let fy = y - yi
    fx = fx * fx * (3 - 2 * fx)
    fy = fy * fy * (3 - 2 * fy)
    const a = h(xi, yi)
    const b = h(xi + 1, yi)
    const c = h(xi, yi + 1)
    const d = h(xi + 1, yi + 1)
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy
  }
  return (x, y) => vn(x, y) * 0.55 + vn(x * 2.1 + 17, y * 2.1 + 3) * 0.3 + vn(x * 4.3 + 5, y * 4.3 + 11) * 0.15
}

export function createGrime({ density = 16, cells, cellIndex, upload = 1 / 60 }) {
  const { x0, x1, z0, z1, depth } = POOL
  const W = x1 - x0
  const D = z1 - z0
  const H = depth
  const T = (m) => Math.ceil(m * density)
  // Region sizes in metres (u along, v up/across) and texels.
  const R = {
    floor: { mw: W, mh: D },
    north: { mw: W, mh: H },
    south: { mw: W, mh: H },
    west: { mw: D, mh: H },
    east: { mw: D, mh: H },
  }
  for (const k of SURFACES) Object.assign(R[k], { w: T(R[k].mw), h: T(R[k].mh) })
  let y = PAD
  R.floor.ox = PAD
  R.floor.oy = y
  y += R.floor.h + PAD * 2
  R.north.ox = PAD
  R.north.oy = y
  y += R.north.h + PAD * 2
  R.south.ox = PAD
  R.south.oy = y
  y += R.south.h + PAD * 2
  R.west.ox = PAD
  R.west.oy = y
  R.east.ox = PAD + R.west.w + PAD * 2
  R.east.oy = y
  y += R.west.h + PAD
  const AW = Math.max(R.floor.w, R.east.ox + R.east.w) + PAD
  const AH = y
  const N = AW * AH
  const hpScale = 0.012 * (256 / (density * density)) // stain damage per texel, density-independent

  const bytes = new Uint8Array(N * 4)
  const algae = new Float32Array(N)
  const tough = new Float32Array(N)
  const stainOf = new Int16Array(N).fill(-1)
  const crustOf = new Uint8Array(N) // 1 = calcium crust texel
  const cellOf = new Int16Array(N).fill(-1)
  const tex = new DataTexture(bytes, AW, AH, RGBAFormat)
  tex.magFilter = LinearFilter
  tex.minFilter = LinearFilter
  tex.wrapS = tex.wrapT = ClampToEdgeWrapping
  tex.generateMipmaps = false
  tex.needsUpdate = true
  // Shader uniforms: uv = o + metres * s, per region.
  const regionVec = (k) => new Vector4(R[k].ox / AW, R[k].oy / AH, density / AW, density / AH)
  const uniforms = {
    uGrime: { value: tex },
    uRF: { value: regionVec('floor') },
    uRN: { value: regionVec('north') },
    uRS: { value: regionVec('south') },
    uRW: { value: regionVec('west') },
    uRE: { value: regionVec('east') },
  }

  // Texel -> section, and each section's texel rectangle.
  const rects = cells.map(() => ({ x0: 1e9, y0: 1e9, x1: -1, y1: -1, n: 0 }))
  for (const k of SURFACES) {
    const r = R[k]
    for (let ty = 0; ty < r.h; ty++)
      for (let tx = 0; tx < r.w; tx++) {
        const ci = cellIndex(k, Math.min(r.mw - 1e-4, (tx + 0.5) / density), Math.min(r.mh - 1e-4, (ty + 0.5) / density))
        if (ci < 0) continue
        const ax = r.ox + tx
        const ay = r.oy + ty
        cellOf[ay * AW + ax] = ci
        const re = rects[ci]
        re.x0 = Math.min(re.x0, ax)
        re.y0 = Math.min(re.y0, ay)
        re.x1 = Math.max(re.x1, ax)
        re.y1 = Math.max(re.y1, ay)
        re.n++
      }
  }
  const sum = new Float32Array(cells.length)
  const total = new Float32Array(cells.length)
  const active = new Set() // sections with wet / sparkle texels still fading
  let stains = []
  let totalAll = 1
  let changed = true
  let sinceUpload = 0
  let decayAcc = 0

  // Level-local point + face normal -> region + metres, or null.
  function locate(p, n, out) {
    let k
    let u
    let v
    if (n.y > 0.5) (k = 'floor'), (u = p.x - x0), (v = p.z - z0)
    else if (n.z > 0.5) (k = 'north'), (u = p.x - x0), (v = p.y + H)
    else if (n.z < -0.5) (k = 'south'), (u = p.x - x0), (v = p.y + H)
    else if (n.x > 0.5) (k = 'west'), (u = p.z - z0), (v = p.y + H)
    else (k = 'east'), (u = p.z - z0), (v = p.y + H)
    const r = R[k]
    out.k = k
    out.u = Math.max(0, Math.min(r.mw, u))
    out.v = Math.max(0, Math.min(r.mh, v))
    return out
  }
  const loc = { k: 'floor', u: 0, v: 0 }
  function texelAt(k, u, v) {
    const r = R[k]
    const tx = Math.min(r.w - 1, Math.max(0, Math.floor(u * density)))
    const ty = Math.min(r.h - 1, Math.max(0, Math.floor(v * density)))
    return (r.oy + ty) * AW + r.ox + tx
  }
  const writeTexel = (i) => {
    bytes[i * 4] = Math.round(Math.min(1, algae[i]) * 255)
    bytes[i * 4 + 1] = Math.round(Math.min(1, tough[i]) * 255)
  }

  // --- New job: paint fresh grime ---
  // opts: { grime (1..1.45), stains (count), seed, hard (toughness: every scrub removes 1/hard as
  // much, so a pool's Recommended Power cleans at the base speed) }
  // crust (0..1): patches of calcium crust over the floor, removed only slowly but by tough tools.
  let hardInv = 1
  function reset({ grime = 1, stains: nStains = 8, seed = 1, hard = 1, crust = 0 }) {
    hardInv = 1 / Math.max(0.1, hard)
    crustOf.fill(0)
    const noise = makeNoise(seed)
    const noise2 = makeNoise(seed * 7 + 3)
    bytes.fill(0)
    algae.fill(0)
    tough.fill(0)
    stainOf.fill(-1)
    active.clear()
    let rnd = seed >>> 0 || 1
    const rand = () => ((rnd = Math.imul(rnd ^ (rnd >>> 15), 2246822507) + 0x9e3779b9) >>> 0) / 4294967296
    const calcV0 = H + POOL.water - 0.2
    const calcV1 = H + POOL.water + 0.14
    for (const k of SURFACES) {
      const r = R[k]
      const wall = k !== 'floor'
      for (let ty = 0; ty < r.h; ty++)
        for (let tx = 0; tx < r.w; tx++) {
          const i = (r.oy + ty) * AW + r.ox + tx
          const ci = cellOf[i]
          if (ci < 0) continue
          const u = (tx + 0.5) / density + (wall ? 40 : 0) + SURFACES.indexOf(k) * 13
          const v = (ty + 0.5) / density
          const base = cells[ci].dirt0 ?? 1
          let a = base * (0.42 + 0.85 * noise(u * 0.8, v * 0.8))
          if (wall) a *= 0.75 + 0.45 * (1 - v / H) // thicker low down
          algae[i] = Math.max(0.22, Math.min(1, a * Math.min(1.2, grime)))
          if (wall && v > calcV0 && v < calcV1) {
            const e = Math.min(v - calcV0, calcV1 - v) / 0.1
            tough[i] = Math.min(1, e) * (0.55 + 0.45 * noise2(u * 2.5, v * 6))
          }
        }
    }
    // Calcium crust: thick white patches on the floor (tough grime with its own slow rate).
    if (crust > 0) {
      const r = R.floor
      const cut = 1 - 0.42 * Math.min(1, crust)
      for (let ty = 0; ty < r.h; ty++)
        for (let tx = 0; tx < r.w; tx++) {
          const i = (r.oy + ty) * AW + r.ox + tx
          if (cellOf[i] < 0) continue
          const n3 = noise2((tx + 0.5) / density * 0.55 + 71, (ty + 0.5) / density * 0.55 + 29)
          if (n3 <= cut) continue
          tough[i] = Math.max(tough[i], Math.min(1, (n3 - cut) * 5 + 0.35))
          crustOf[i] = 1
        }
    }
    // Mould stains: area-weighted surface pick, soft blobs with ragged edges.
    stains = []
    const areas = SURFACES.map((k) => R[k].mw * R[k].mh)
    const totalArea = areas.reduce((a, b) => a + b, 0)
    for (let s = 0; s < nStains; s++) {
      let pick = rand() * totalArea
      let k = 'floor'
      for (let j = 0; j < SURFACES.length; j++) {
        if ((pick -= areas[j]) <= 0) {
          k = SURFACES[j]
          break
        }
      }
      const r = R[k]
      const rad = 0.28 + rand() * 0.32
      const cu = rad + rand() * (r.mw - rad * 2)
      const cv = k === 'floor' ? rad + rand() * (r.mh - rad * 2) : rad + rand() * Math.max(0.01, r.mh - 0.65 - rad * 2)
      const st = { id: stains.length, k, u: cu, v: cv, r: rad, hp: 1.4 + rad * 2.5, hp0: 0, broken: false, texels: [] }
      st.hp0 = st.hp
      const tr = Math.ceil(rad * 1.25 * density)
      const ctx = Math.floor(cu * density)
      const cty = Math.floor(cv * density)
      for (let dy = -tr; dy <= tr; dy++)
        for (let dx = -tr; dx <= tr; dx++) {
          const tx = ctx + dx
          const ty = cty + dy
          if (tx < 0 || ty < 0 || tx >= r.w || ty >= r.h) continue
          const du = (tx + 0.5) / density - cu
          const dv = (ty + 0.5) / density - cv
          const d = Math.hypot(du, dv) / rad
          const g = (1 - d) * 2.4 + (noise2(tx * 0.35 + s * 9, ty * 0.35) - 0.5) * 1.1
          if (g <= 0.05) continue
          const i = (r.oy + ty) * AW + r.ox + tx
          if (cellOf[i] < 0) continue
          tough[i] = Math.max(tough[i], Math.min(1, g))
          stainOf[i] = st.id
          st.texels.push(i)
        }
      stains.push(st)
    }
    for (let i = 0; i < N; i++) if (cellOf[i] >= 0) writeTexel(i)
    sum.fill(0)
    for (let i = 0; i < N; i++) {
      const ci = cellOf[i]
      if (ci >= 0) sum[ci] += algae[i] + tough[i]
    }
    total.set(sum)
    totalAll = 0
    for (let i = 0; i < total.length; i++) totalAll += total[i]
    for (const c of cells) {
      c.clean = false
      c.dirt = c.dirt0 ?? 1
    }
    changed = true
  }

  const res = { removed: 0, dirt: 0, cleared: [], broke: [], tough: false, wall: false, k: 'floor', u: 0, v: 0 }
  // Scrub with a round brush. p/n level-local; radius in metres; amount = grime per
  // texel removed at the brush centre this call. Returns a shared result object.
  // power multiplies the G channel (tough grime), algae the R channel (default 1 each).
  function stamp(p, n, radius, amount, { power = 1, algae: am = 1 } = {}) {
    amount *= hardInv
    locate(p, n, loc)
    const r = R[loc.k]
    res.removed = 0
    res.cleared.length = 0
    res.broke.length = 0
    res.tough = false
    res.crust = false
    res.wall = loc.k !== 'floor'
    res.k = loc.k
    res.u = loc.u
    res.v = loc.v
    const ci0 = texelAt(loc.k, loc.u, loc.v)
    res.dirt = algae[ci0] + tough[ci0]
    const tr = Math.ceil(radius * density)
    const cx = loc.u * density
    const cy = loc.v * density
    const tx0 = Math.max(0, Math.floor(cx - tr))
    const tx1 = Math.min(r.w - 1, Math.ceil(cx + tr))
    const ty0 = Math.max(0, Math.floor(cy - tr))
    const ty1 = Math.min(r.h - 1, Math.ceil(cy + tr))
    const inv = 1 / (radius * density)
    const hitStains = touchedStains
    hitStains.length = 0
    for (let ty = ty0; ty <= ty1; ty++) {
      const dy = (ty + 0.5 - cy) * inv
      for (let tx = tx0; tx <= tx1; tx++) {
        const dx = (tx + 0.5 - cx) * inv
        const d2 = dx * dx + dy * dy
        if (d2 >= 1) continue
        const i = (r.oy + ty) * AW + r.ox + tx
        const ci = cellOf[i]
        if (ci < 0) continue
        const w = (1 - d2) * (1 - d2 * 0.5)
        const take = amount * w
        let got = 0
        const a = algae[i]
        if (a > 0) {
          const t = Math.min(a, take * am)
          algae[i] = a - t
          got += t
        }
        const g = tough[i]
        if (g > 0) {
          const s = stainOf[i]
          if (s >= 0 && !stains[s].broken) {
            const st = stains[s]
            const t = Math.min(g, take * STAIN_RATE * power)
            tough[i] = g - t
            got += t
            st.hp -= take * hpScale * power
            res.tough = true
            if (!hitStains.includes(st)) hitStains.push(st)
          } else {
            const t = Math.min(g, take * (crustOf[i] ? CRUST_RATE : CALC_RATE) * power)
            tough[i] = g - t
            got += t
            if (s < 0) res.tough = true
            if (crustOf[i]) res.crust = true
          }
        }
        if (got > 0) {
          sum[ci] -= got
          res.removed += got
          writeTexel(i)
        }
        const wet = Math.round(255 * Math.min(1, w * 1.6))
        if (bytes[i * 4 + 2] < wet) bytes[i * 4 + 2] = wet
        active.add(ci)
      }
    }
    // Stains whose hit points ran out break apart.
    for (const st of hitStains) {
      if (st.hp > 0 || st.broken) continue
      st.broken = true
      for (const i of st.texels) {
        const g = tough[i]
        if (g <= 0) continue
        tough[i] = 0
        const ci = cellOf[i]
        sum[ci] -= g
        res.removed += g
        writeTexel(i)
        bytes[i * 4 + 2] = 255
        active.add(ci)
      }
      res.broke.push(st)
    }
    // Sections that dropped under the threshold finish (wiped + sparkle).
    for (const ci of active) {
      const c = cells[ci]
      if (c.clean) continue
      c.dirt = (c.dirt0 ?? 1) * Math.max(0, sum[ci] / (total[ci] || 1))
      if (sum[ci] <= total[ci] * CLEAN_AT) {
        finishCell(ci)
        res.cleared.push(c)
      }
    }
    changed = true
    return res
  }
  const touchedStains = []

  // Hazards (hazards.js): fresh algae over unfinished sections (mud, rain). Returns grime added.
  function dirty(p, n, radius, amount) {
    locate(p, n, loc)
    const r = R[loc.k]
    const tr = Math.ceil(radius * density)
    const cx = loc.u * density
    const cy = loc.v * density
    const inv = 1 / (radius * density)
    let added = 0
    for (let ty = Math.max(0, Math.floor(cy - tr)); ty <= Math.min(r.h - 1, Math.ceil(cy + tr)); ty++)
      for (let tx = Math.max(0, Math.floor(cx - tr)); tx <= Math.min(r.w - 1, Math.ceil(cx + tr)); tx++) {
        const dx = (tx + 0.5 - cx) * inv
        const dy = (ty + 0.5 - cy) * inv
        const d2 = dx * dx + dy * dy
        if (d2 >= 1) continue
        const i = (r.oy + ty) * AW + r.ox + tx
        const ci = cellOf[i]
        if (ci < 0 || cells[ci].clean) continue
        const a = Math.min(1 - algae[i], amount * (1 - d2))
        if (a <= 0) continue
        algae[i] += a
        sum[ci] += a
        added += a
        writeTexel(i)
        active.add(ci)
      }
    if (added) changed = true
    return added
  }
  // Toughness can change mid-job (rain, oil left behind).
  const setHard = (h) => (hardInv = 1 / Math.max(0.1, h))

  function finishCell(ci) {
    const c = cells[ci]
    const re = rects[ci]
    for (let ty = re.y0; ty <= re.y1; ty++)
      for (let tx = re.x0; tx <= re.x1; tx++) {
        const i = ty * AW + tx
        if (cellOf[i] !== ci) continue
        algae[i] = 0
        tough[i] = 0
        bytes[i * 4] = 0
        bytes[i * 4 + 1] = 0
        bytes[i * 4 + 2] = Math.max(bytes[i * 4 + 2], 200)
        bytes[i * 4 + 3] = 255
      }
    for (const st of stains) if (!st.broken && st.texels.every((i) => tough[i] <= 0.001)) st.broken = true
    sum[ci] = 0
    c.clean = true
    c.dirt = 0
    active.add(ci)
    changed = true
  }

  // Remaining grime in a section (0..1 of its start).
  const cellLeft = (ci) => (cells[ci].clean ? 0 : Math.max(0, sum[ci] / (total[ci] || 1)))

  // Centre of the grime still left in a section, in region metres -> level-local point.
  function dirtiest(ci, out) {
    const re = rects[ci]
    let best = -1
    let bx = 0
    let by = 0
    const step = Math.max(1, Math.round(density / 6))
    for (let ty = re.y0; ty <= re.y1; ty += step)
      for (let tx = re.x0; tx <= re.x1; tx += step) {
        const i = ty * AW + tx
        if (cellOf[i] !== ci) continue
        const g = algae[i] + tough[i] * 1.5
        if (g > best) (best = g), (bx = tx), (by = ty)
      }
    if (best < 0) return null
    const k = cells[ci].kind
    const r = R[k]
    return toLocal(k, (bx - r.ox + 0.5) / density, (by - r.oy + 0.5) / density, out)
  }
  // Region metres -> level-local point on that surface.
  function toLocal(k, u, v, out) {
    if (k === 'floor') return out.set(x0 + u, -H, z0 + v)
    if (k === 'north') return out.set(x0 + u, v - H, z0)
    if (k === 'south') return out.set(x0 + u, v - H, z1)
    if (k === 'west') return out.set(x0, v - H, z0 + u)
    return out.set(x1, v - H, z0 + u)
  }

  // Grime at a level-local point on a surface (for hidden treasures).
  function valueAt(k, u, v) {
    const i = texelAt(k, u, v)
    return algae[i] + tough[i]
  }

  // Dry the wet texels and fade the sparkle (10 Hz pass over active sections).
  function update(dt) {
    decayAcc += dt
    sinceUpload += dt
    if (decayAcc >= 0.1 && active.size) {
      const wetDrop = Math.max(1, Math.round(decayAcc * 24))
      const sparkDrop = Math.max(1, Math.round(decayAcc * 200))
      for (const ci of active) {
        const re = rects[ci]
        let any = false
        for (let ty = re.y0; ty <= re.y1; ty++)
          for (let tx = re.x0; tx <= re.x1; tx++) {
            const i = (ty * AW + tx) * 4
            const b = bytes[i + 2]
            const a = bytes[i + 3]
            if (b) {
              bytes[i + 2] = b > wetDrop ? b - wetDrop : 0
              any = true
            }
            if (a) {
              bytes[i + 3] = a > sparkDrop ? a - sparkDrop : 0
              any = true
            }
          }
        if (!any) active.delete(ci)
      }
      decayAcc = 0
      changed = true
    }
    if (changed && sinceUpload >= upload) {
      tex.needsUpdate = true
      changed = false
      sinceUpload = 0
    }
  }

  return {
    tex,
    uniforms,
    density,
    regions: R,
    get stains() {
      return stains
    },
    // Grime in the whole pool at the start of the job (texel units).
    get totalAll() {
      return totalAll
    },
    toLocal,
    reset,
    stamp,
    dirty,
    setHard,
    locate,
    valueAt,
    cellLeft,
    dirtiest,
    finishCell,
    update,
  }
}

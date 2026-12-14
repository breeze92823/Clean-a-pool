// Per-location scenery for the pool level. Every pool location (lobby LOCATIONS id) has its own
// house, fence style, yard props, far backdrop, ground and sky, so picking a location in the
// team-select window takes you somewhere that looks like its picture card.
// Everything keeps the shared layout (data.js): the house fills the HOUSE footprint (front door at
// x 0 facing the street, back door facing the pool), fences follow FENCE_SEGS (the guide's nav
// blockers), and yard props only use spots that keep the guide's paths, the rentals, the shed,
// the bin, the bucket and the tap clear. Backdrops sit outside the fences.
// scene.build(parent, solids) adds static meshes (index.js bakes them per material) + colliders.
import {
  CatmullRomCurve3,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector3,
} from 'three'
import { TIME_OF_DAY } from '../config.js'
import { add, box, canvasTexture, cyl, FONT, mat, outlined, rng } from '../lobby/kit.js'
import { FRONT_FENCE_Z, GATE, HOUSE, YARD } from './data.js'
import { buildHouse, buildYard, FENCE_SEGS, groundMaterial, MATS as M, roof, snowman, solid, tex, textures, tiled } from './models.js'

const TAU = Math.PI * 2
const { x0: HX0, x1: HX1, z0: HZ0, z1: HZ1 } = HOUSE
const HW = HX1 - HX0
const HD = HZ1 - HZ0
const HZC = (HZ0 + HZ1) / 2
let rand = rng(1)

// --- Shared materials ----------------------------------------------------------------------------
const GLASS = mat('#2a3f5c', { roughness: 0.15, metalness: 0.3 })
const LIT = mat('#ffd98a', { emissive: '#ffb84a', emissiveIntensity: 0.9 })
const CLEAR = mat('#bfe6ff', { transparent: true, opacity: 0.35, roughness: 0.05, metalness: 0.1 })
const ICE = mat('#cfeeff', { transparent: true, opacity: 0.8, roughness: 0.1, metalness: 0.1 })
const glow = (c, k = 1.4) => mat(c, { emissive: c, emissiveIntensity: k })
const flat = (c) => mat(c, { flatShading: true })

// --- Textures ------------------------------------------------------------------------------------
const TX = {}
const once = (k, make) => TX[k] || (TX[k] = make())
function speckle(g, w, h, r, n, cols, rmax = 2) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = cols[i % cols.length]
    g.beginPath()
    g.arc(r() * w, r() * h, 0.5 + r() * rmax, 0, TAU)
    g.fill()
  }
}
function patches(g, w, h, r, n, col, size = 50) {
  for (let i = 0; i < n; i++) {
    const x = r() * w
    const y = r() * h
    const s = size * (0.5 + r())
    const gr = g.createRadialGradient(x, y, 0, x, y, s)
    gr.addColorStop(0, col)
    gr.addColorStop(1, 'rgba(0,0,0,0)')
    g.fillStyle = gr
    g.fillRect(0, 0, w, h)
  }
}
function grassPaint(base, light, dark, extra) {
  return (g, w, h) => {
    const r = rng(base.length * 13 + 5)
    g.fillStyle = base
    g.fillRect(0, 0, w, h)
    patches(g, w, h, r, 26, light)
    patches(g, w, h, r, 22, dark)
    for (let i = 0; i < 1400; i++) {
      g.strokeStyle = i % 3 ? light : dark
      g.lineWidth = 1
      const x = r() * w
      const y = r() * h
      g.beginPath()
      g.moveTo(x, y)
      g.lineTo(x + (r() - 0.5) * 3, y - 2 - r() * 4)
      g.stroke()
    }
    extra?.(g, w, h, r)
  }
}
const GROUND = {
  snow: () => textures().snow,
  grass: () => tex(256, 256, grassPaint('#62b548', 'rgba(140,215,100,0.5)', 'rgba(50,120,40,0.45)')),
  darkgrass: () =>
    tex(256, 256, grassPaint('#3c4a30', 'rgba(90,110,70,0.45)', 'rgba(30,30,22,0.5)', (g, w, h, r) => patches(g, w, h, r, 8, 'rgba(80,64,44,0.55)', 40))),
  autumn: () =>
    tex(256, 256, grassPaint('#a49c48', 'rgba(200,190,100,0.45)', 'rgba(110,100,40,0.4)', (g, w, h, r) => {
      const cols = ['#d9531e', '#e8892a', '#c23a1c', '#e8b62a']
      for (let i = 0; i < 260; i++) {
        g.save()
        g.translate(r() * w, r() * h)
        g.rotate(r() * 3)
        g.fillStyle = cols[i % 4]
        g.beginPath()
        g.ellipse(0, 0, 3 + r() * 2, 1.6 + r(), 0, 0, TAU)
        g.fill()
        g.restore()
      }
    })),
  sand: () =>
    tex(256, 256, (g, w, h) => {
      const r = rng(21)
      g.fillStyle = '#ead29e'
      g.fillRect(0, 0, w, h)
      patches(g, w, h, r, 20, 'rgba(255,240,200,0.5)')
      patches(g, w, h, r, 16, 'rgba(190,150,90,0.3)')
      g.strokeStyle = 'rgba(255,248,220,0.55)'
      g.lineWidth = 2
      for (let i = 0; i < 14; i++) {
        const y = r() * h
        g.beginPath()
        for (let x = 0; x <= w; x += 8) g.lineTo(x, y + Math.sin(x / 18 + i) * 4)
        g.stroke()
      }
      speckle(g, w, h, r, 700, ['rgba(150,110,60,0.35)', 'rgba(255,255,255,0.5)'], 1.1)
    }),
  deck: () =>
    tex(256, 256, (g, w, h) => {
      const r = rng(31)
      const rows = 12
      for (let i = 0; i < rows; i++) {
        const y = (i * h) / rows
        let x = -r() * 120
        while (x < w) {
          const len = 90 + r() * 90
          const l = 120 + r() * 30
          g.fillStyle = `rgb(${l + 30},${l - 5},${l - 45})`
          g.fillRect(x, y, len, h / rows)
          g.fillStyle = 'rgba(40,20,10,0.6)'
          g.fillRect(x + len - 2, y, 2, h / rows)
          x += len
        }
        g.fillStyle = 'rgba(30,15,5,0.7)'
        g.fillRect(0, y + h / rows - 2, w, 2)
      }
    }),
  tile: () => tiles('#efe4cc', '#bfb39a', 4, 31),
  tilewhite: () => tiles('#f2f6fa', '#c3cfdc', 8, 41),
  paver: () => tiles('#f2e3c4', '#d1bc94', 6, 51, ['#f6dcb8', '#efe8d0']),
  concrete: () =>
    tex(256, 256, (g, w, h) => {
      const r = rng(61)
      g.fillStyle = '#c4ccd6'
      g.fillRect(0, 0, w, h)
      speckle(g, w, h, r, 900, ['rgba(90,100,115,0.2)', 'rgba(240,244,250,0.25)'], 1.3)
      g.fillStyle = 'rgba(80,90,105,0.5)'
      g.fillRect(0, 0, w, 2)
      g.fillRect(0, 0, 2, h)
      g.fillRect(0, h / 2, w, 1.5)
      g.fillRect(w / 2, 0, 1.5, h)
    }),
}
function tiles(base, grout, n, seed, alt) {
  return tex(256, 256, (g, w, h) => {
    const r = rng(seed)
    g.fillStyle = grout
    g.fillRect(0, 0, w, h)
    const s = w / n
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        g.fillStyle = alt && (x + y) % 3 === 0 ? alt[(x * 7 + y) % alt.length] : base
        g.fillRect(x * s + 1.5, y * s + 1.5, s - 3, s - 3)
        g.fillStyle = `rgba(255,255,255,${0.05 + r() * 0.12})`
        g.fillRect(x * s + 2, y * s + 2, s - 4, (s - 4) / 2)
      }
  })
}
const picketTex = () =>
  once('picket', () =>
    tex(128, 128, (g, w, h) => {
      g.clearRect(0, 0, w, h)
      g.fillStyle = '#ffffff'
      g.fillRect(0, 40, w, 10)
      g.fillRect(0, 98, w, 10)
      for (const x of [10, 74]) {
        g.beginPath()
        g.moveTo(x, 128)
        g.lineTo(x, 22)
        g.lineTo(x + 20, 4)
        g.lineTo(x + 40, 22)
        g.lineTo(x + 40, 128)
        g.fill()
        g.fillStyle = 'rgba(0,0,0,0.12)'
        g.fillRect(x + 34, 22, 6, 106)
        g.fillStyle = '#ffffff'
      }
    }),
  )
const ironTex = () =>
  once('iron', () =>
    tex(128, 128, (g, w, h) => {
      g.clearRect(0, 0, w, h)
      g.fillStyle = '#ffffff'
      g.fillRect(0, 26, w, 6)
      g.fillRect(0, 112, w, 6)
      for (let x = 13; x < w; x += 32) {
        g.fillRect(x, 10, 6, 118)
        g.beginPath()
        g.moveTo(x - 4, 14)
        g.lineTo(x + 3, 0)
        g.lineTo(x + 10, 14)
        g.fill()
      }
    }),
  )
const crowdTex = () =>
  once('crowd', () =>
    tex(256, 256, (g, w, h) => {
      const r = rng(71)
      const rows = 8
      const cols = ['#ff5a5a', '#ffd23f', '#4fb6ff', '#7dff8a', '#ffffff', '#ff9b3d', '#c77dff', '#1e2a44']
      for (let i = 0; i < rows; i++) {
        const y = (i * h) / rows
        g.fillStyle = i % 2 ? '#2f4f8f' : '#2a4680'
        g.fillRect(0, y, w, h / rows)
        g.fillStyle = '#18264a'
        g.fillRect(0, y + h / rows - 4, w, 4)
        for (let x = 4; x < w; x += 12) {
          if (r() < 0.3) continue
          g.fillStyle = cols[Math.floor(r() * cols.length)]
          g.fillRect(x, y + 14, 9, 14)
          g.fillStyle = ['#f1c7a0', '#c58c5e', '#8a5a3a', '#ffe0c0'][Math.floor(r() * 4)]
          g.beginPath()
          g.arc(x + 4.5, y + 10, 4, 0, TAU)
          g.fill()
        }
      }
    }),
  )
// Facade with a window per tile: lit (city at dusk) or daytime cream with blue glass.
const towerTex = (lit) =>
  once(lit ? 'tower-lit' : 'tower-day', () =>
    tex(64, 64, (g, w, h) => {
      const r = rng(lit ? 81 : 91)
      g.fillStyle = lit ? '#232a40' : '#f0dfb8'
      g.fillRect(0, 0, w, h)
      for (const [x, y] of [[6, 6], [36, 6], [6, 36], [36, 36]]) {
        g.fillStyle = lit ? (r() < 0.55 ? '#ffd98a' : '#3a4a6a') : '#5aa8d8'
        g.fillRect(x, y, 22, 22)
        if (!lit) {
          g.fillStyle = 'rgba(255,255,255,0.4)'
          g.fillRect(x, y, 22, 5)
        }
      }
    }),
  )
function panelMat(t, len, unit, color = '#ffffff', opts = {}) {
  return new MeshStandardMaterial({ map: tiled(t, len / unit, 1), color, transparent: true, alphaTest: 0.45, side: DoubleSide, roughness: 0.7, ...opts })
}

// --- House helpers (the footprint is shared: x HX0..HX1, z HZ0 (front) .. HZ1 (back)) -----------------
// A group on the front (side -1) or back (side 1) wall: local +z points out of the wall.
function face(g, x, y, side, out = 0) {
  const p = new Group()
  p.position.set(x, y, side < 0 ? HZ0 - out : HZ1 + out)
  p.rotation.y = side < 0 ? Math.PI : 0
  g.add(p)
  return p
}
function win(g, x, y, side, frame, { w = 1.4, h = 1.6, glass = GLASS, out = 0 } = {}) {
  const p = face(g, x, y, side, out)
  add(p, box(w + 0.24, h + 0.24, 0.1), frame, 0, 0, 0.03)
  add(p, box(w, h, 0.1), glass, 0, 0, 0.07)
  add(p, box(0.07, h, 0.1), frame, 0, 0, 0.1)
  add(p, box(w, 0.07, 0.1), frame, 0, 0, 0.1)
  return p
}
function windowRows(g, xs, ys, frame, opt, sides = [-1, 1]) {
  for (const s of sides)
    for (const y of ys)
      for (const x of xs) {
        if (y < 3 && Math.abs(x) < 1.6) continue // the doors
        win(g, x, y, s, frame, typeof opt === 'function' ? opt(x, y, s) : opt)
      }
}
function door(g, x, side, frame, panel, { w = 1.3, h = 2.4, out = 0 } = {}) {
  const p = face(g, x, 0, side, out)
  add(p, box(w + 0.3, h + 0.15, 0.1), frame, 0, (h + 0.15) / 2, 0.03)
  add(p, box(w, h, 0.12), panel, 0, h / 2, 0.08)
  add(p, cyl(0.06, 0.06, 0.08, 8), M.gold, w * 0.36, h * 0.48, 0.17, 0, Math.PI / 2)
  return p
}
// The house body (one box) + foundation + its collider.
function block(g, solids, h, wall, base) {
  add(g, box(HW, h, HD), wall, 0, h / 2, HZC)
  if (base) add(g, box(HW + 0.3, 0.5, HD + 0.3), base, 0, 0.25, HZC)
  solid(solids, HW / 2 + 0.2, h / 2, HD / 2 + 0.2, 0, h / 2, HZC)
}
function flatRoof(g, h, top, trim, over = 0.4) {
  add(g, box(HW + over * 2, 0.35, HD + over * 2), top, 0, h + 0.17, HZC)
  if (!trim) return
  for (const [w, d, x, z] of [
    [HW + over * 2, 0.3, 0, HZ0 - over],
    [HW + over * 2, 0.3, 0, HZ1 + over],
    [0.3, HD + over * 2, HX0 - over, HZC],
    [0.3, HD + over * 2, HX1 + over, HZC],
  ])
    add(g, box(w, 0.6, d), trim, x, h + 0.6, z)
}
// Outlined text on a plane (facing +z after ry).
function sign(g, text, w, h, x, y, z, ry, { fill = '#ffffff', stroke = '#0d1b3d', bg = null } = {}) {
  const ch = Math.max(64, Math.round((512 * h) / w))
  const t = canvasTexture(512, ch, (c, cw, chh) => {
    if (bg) {
      c.fillStyle = bg
      c.fillRect(0, 0, cw, chh)
    }
    let px = chh * 0.62
    c.font = `700 ${px}px ${FONT}`
    const tw = c.measureText(text).width
    if (tw > cw * 0.9) px *= (cw * 0.9) / tw
    outlined(c, text, cw / 2, chh / 2 + px * 0.04, px, fill, stroke)
  })
  return add(g, new PlaneGeometry(w, h), new MeshBasicMaterial({ map: t, transparent: !bg }), x, y, z, ry)
}
// LED scoreboard: dark screen with coloured lines of text.
function screen(g, lines, w, h, x, y, z, ry) {
  const t = canvasTexture(512, Math.round((512 * h) / w), (c, cw, ch) => {
    c.fillStyle = '#0a0f1c'
    c.fillRect(0, 0, cw, ch)
    lines.forEach(([text, col], i) => outlined(c, text, cw / 2, (ch * (i + 0.5)) / lines.length, (ch / lines.length) * 0.62, col, null))
  })
  return add(g, new PlaneGeometry(w, h), new MeshBasicMaterial({ map: t }), x, y, z, ry)
}

// --- Fences: same lines everywhere (FENCE_SEGS), one style per location ------------------------------
function fenceRun(g, solids, { panel, post, step = 3, gate }) {
  for (const [ax, az, bx, bz] of FENCE_SEGS) {
    const len = Math.hypot(bx - ax, bz - az)
    const yaw = Math.atan2(bx - ax, bz - az) - Math.PI / 2
    const mx = (ax + bx) / 2
    const mz = (az + bz) / 2
    panel(g, len, mx, mz, yaw)
    const n = Math.max(1, Math.round(len / step))
    for (let i = 0; i <= n; i++) post?.(g, ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n, yaw, i)
    solid(solids, len / 2, 1.8, 0.25, mx, 1.8, mz, yaw)
  }
  for (const s of [-1, 1]) gate(g, GATE.x + s * (GATE.half + 0.3), FRONT_FENCE_Z)
}
// Points along a segment (for boards between posts): dir of a yawed box's +X.
const along = (len, mx, mz, yaw, n, fn) => {
  const dx = Math.cos(yaw)
  const dz = -Math.sin(yaw)
  for (let k = 0; k < n; k++) {
    const t = ((k + 0.5) / n - 0.5) * len
    fn(mx + dx * t, mz + dz * t, k)
  }
}
const FENCES = {
  picket(g, solids, post = '#ff8ac2') {
    fenceRun(g, solids, {
      step: 2.4,
      panel: (g, len, x, z, yaw) => add(g, new PlaneGeometry(len, 1.3), panelMat(picketTex(), len, 1.1), x, 0.65, z, yaw),
      post: (g, x, z, yaw) => {
        add(g, box(0.22, 1.45, 0.22), mat(post), x, 0.72, z, yaw)
        add(g, new SphereGeometry(0.16, 8, 6), mat('#ffd23f'), x, 1.55, z)
      },
      gate: (g, x, z) => {
        add(g, box(0.45, 2.2, 0.45), mat(post), x, 1.1, z)
        add(g, new SphereGeometry(0.3, 10, 8), mat('#ffd23f'), x, 2.45, z)
      },
    })
  },
  stucco(g, solids, wall = '#e8c48f', cap = '#c9763e') {
    const W = mat(wall)
    const C = mat(cap)
    fenceRun(g, solids, {
      step: 6,
      panel: (g, len, x, z, yaw) => {
        add(g, box(len, 1.7, 0.4), W, x, 0.85, z, yaw)
        add(g, box(len + 0.1, 0.18, 0.56), C, x, 1.79, z, yaw)
      },
      post: (g, x, z, yaw) => {
        add(g, box(0.7, 2.1, 0.7), W, x, 1.05, z, yaw)
        add(g, box(0.85, 0.2, 0.85), C, x, 2.2, z, yaw)
      },
      gate: (g, x, z) => {
        add(g, box(0.9, 2.8, 0.9), W, x, 1.4, z)
        add(g, box(1.05, 0.22, 1.05), C, x, 2.9, z)
        add(g, new SphereGeometry(0.35, 12, 8), C, x, 3.3, z)
      },
    })
  },
  glass(g, solids, frame = '#8a93a3') {
    const F = mat(frame, { metalness: 0.6, roughness: 0.35 })
    fenceRun(g, solids, {
      step: 2.5,
      panel: (g, len, x, z, yaw) => {
        add(g, box(len, 0.15, 0.25), F, x, 0.08, z, yaw)
        add(g, box(len, 1.15, 0.04), CLEAR, x, 0.75, z, yaw)
        add(g, box(len, 0.08, 0.14), F, x, 1.38, z, yaw)
      },
      post: (g, x, z, yaw) => add(g, box(0.08, 1.4, 0.08), F, x, 0.7, z, yaw),
      gate: (g, x, z) => {
        add(g, box(0.5, 2.4, 0.5), F, x, 1.2, z)
        add(g, box(0.4, 0.25, 0.4), glow('#fff3c4', 1.6), x, 2.52, z)
      },
    })
  },
  arena(g, solids, wall = '#1e64d6', boards = ['#ffffff', '#ffd23f', '#1e64d6', '#ff5a5a']) {
    const W = mat(wall)
    fenceRun(g, solids, {
      step: 6,
      panel: (g, len, x, z, yaw) => {
        add(g, box(len, 1.4, 0.35), W, x, 0.7, z, yaw)
        add(g, box(len, 0.12, 0.45), mat('#0e2a5a'), x, 1.46, z, yaw)
        along(len, x, z, yaw, Math.round(len / 4), (bx, bz, k) => add(g, box(3.4, 0.8, 0.39), mat(boards[k % boards.length]), bx, 0.75, bz, yaw))
      },
      gate: (g, x, z) => {
        add(g, box(0.6, 3, 0.6), W, x, 1.5, z)
        add(g, box(0.7, 0.3, 0.7), glow('#ffffff', 1.2), x, 3.15, z)
      },
    })
  },
  iron(g, solids) {
    const stone = mat('#3a3640')
    const black = mat('#1a1a22', { metalness: 0.5, roughness: 0.5 })
    fenceRun(g, solids, {
      step: 6,
      panel: (g, len, x, z, yaw) => {
        add(g, box(len, 0.6, 0.45), stone, x, 0.3, z, yaw)
        add(g, new PlaneGeometry(len, 1.8), panelMat(ironTex(), len, 0.9, '#1a1a22', { roughness: 0.5, metalness: 0.4 }), x, 1.5, z, yaw)
      },
      post: (g, x, z, yaw) => {
        add(g, box(0.6, 2.6, 0.6), stone, x, 1.3, z, yaw)
        add(g, new ConeGeometry(0.5, 0.5, 4), stone, x, 2.85, z, yaw + Math.PI / 4)
      },
      gate: (g, x, z) => {
        add(g, box(0.8, 3.2, 0.8), stone, x, 1.6, z)
        add(g, cyl(0.04, 0.04, 0.5, 6), black, x, 3.45, z)
        add(g, box(0.36, 0.45, 0.36), black, x, 3.8, z)
        add(g, box(0.26, 0.35, 0.26), glow('#ffc860', 1.8), x, 3.8, z)
      },
    })
  },
  log(g, solids) {
    const wood = mat('#7a5232')
    fenceRun(g, solids, {
      step: 3,
      panel: (g, len, x, z, yaw) => {
        for (const y of [0.6, 1.3]) add(g, cyl(0.16, 0.16, len, 8), wood, x, y, z, yaw, 0, Math.PI / 2)
        add(g, box(len, 0.08, 0.26), M.snowCap, x, 1.48, z, yaw)
      },
      post: (g, x, z) => {
        add(g, cyl(0.22, 0.24, 1.9, 8), mat('#5d3b20'), x, 0.95, z)
        add(g, cyl(0.25, 0.25, 0.12, 8), M.snowCap, x, 1.94, z)
      },
      gate: (g, x, z) => {
        add(g, cyl(0.3, 0.32, 3, 8), mat('#5d3b20'), x, 1.5, z)
        add(g, cyl(0.33, 0.33, 0.14, 8), M.snowCap, x, 3.05, z)
        add(g, box(0.3, 0.4, 0.3), glow('#ffc860', 1.6), x, 2.4, z + 0.3)
      },
    })
  },
  rail(g, solids) {
    const wood = mat('#8a6a42')
    fenceRun(g, solids, {
      step: 2.5,
      panel: (g, len, x, z, yaw) => {
        for (const y of [0.45, 0.95, 1.45]) add(g, box(len, 0.16, 0.08), wood, x, y, z, yaw)
      },
      post: (g, x, z, yaw, i) => {
        add(g, box(0.2, 1.75, 0.2), mat('#6a4a2a'), x, 0.87, z, yaw)
        if (i % 5 === 2) pumpkin(g, x, 1.75, z, 0.28)
      },
      gate: (g, x, z) => {
        add(g, box(0.4, 2.4, 0.4), mat('#6a4a2a'), x, 1.2, z)
        pumpkin(g, x, 2.4, z, 0.38, true)
      },
    })
  },
}

// --- Props ---------------------------------------------------------------------------------------
function palm(g, solids, x, z, s = 1, lean = 0.7) {
  const trunk = flat('#9a6a3a')
  const a0 = rand() * TAU
  const n = 6
  const segH = 1.15 * s
  let y = 0
  for (let i = 0; i < n; i++) {
    const k = i / n
    const off = lean * k * k * s
    add(g, cyl(0.2 * s * (1 - k * 0.3), 0.26 * s * (1 - k * 0.3), segH, 7), trunk, x + Math.cos(a0) * off, y + segH / 2, z + Math.sin(a0) * off)
    y += segH * 0.95
  }
  const tx = x + Math.cos(a0) * lean * s
  const tz = z + Math.sin(a0) * lean * s
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + rand() * 0.4
    add(g, box(2.6 * s, 0.06, 0.55 * s), flat(i % 2 ? '#3aa64a' : '#2e8c3e'), tx + Math.cos(a) * 1.15 * s, y - 0.25 * s, tz + Math.sin(a) * 1.15 * s, -a, 0, -0.42)
  }
  for (let i = 0; i < 3; i++) add(g, new SphereGeometry(0.18 * s, 6, 5), mat('#6a4424'), tx + Math.cos(i * 2.1) * 0.25, y - 0.35 * s, tz + Math.sin(i * 2.1) * 0.25)
  if (solids) solid(solids, 0.3 * s, 2, 0.3 * s, x, 2, z)
}
function roundTree(g, solids, x, z, s = 1, cols = ['#3f8f4a', '#2f7a3f']) {
  add(g, cyl(0.22 * s, 0.32 * s, 3.6 * s, 7), M.woodDark, x, 1.8 * s, z)
  for (let i = 0; i < 5; i++)
    add(g, new IcosahedronGeometry((1.2 + rand() * 0.7) * s, 0), flat(cols[i % cols.length]), x + (rand() - 0.5) * 2.4 * s, (4 + rand() * 1.6) * s, z + (rand() - 0.5) * 2.4 * s, rand() * 3, rand() * 3)
  if (solids) solid(solids, 0.35 * s, 2, 0.35 * s, x, 2, z)
}
function pine(g, solids, x, z, s = 1, snow = false) {
  add(g, cyl(0.2 * s, 0.28 * s, 1.6 * s, 6), M.woodDark, x, 0.8 * s, z)
  for (const [r, h, y] of [[2, 2.6, 2.2], [1.6, 2.3, 3.6], [1.1, 2, 4.9], [0.6, 1.5, 6]]) {
    add(g, new ConeGeometry(r * s, h * s, 8), M.pine, x, y * s, z)
    if (snow) add(g, new ConeGeometry(r * 0.72 * s, h * 0.42 * s, 8), M.snowCap, x, (y + h * 0.3) * s, z)
  }
  if (solids) solid(solids, 0.35 * s, 2, 0.35 * s, x, 2, z)
}
function deadTree(g, solids, x, z, s = 1) {
  const bark = flat('#2e2620')
  add(g, cyl(0.12 * s, 0.34 * s, 5 * s, 6), bark, x, 2.5 * s, z, 0, (rand() - 0.5) * 0.12, (rand() - 0.5) * 0.12)
  for (let i = 0; i < 6; i++) {
    const a = rand() * TAU
    const y = (2.2 + i * 0.5) * s
    const l = (1.9 - i * 0.2) * s
    const t = 0.7 + rand() * 0.5
    const cx = x + Math.cos(a) * Math.sin(t) * l * 0.5
    const cz = z + Math.sin(a) * Math.sin(t) * l * 0.5
    add(g, cyl(0.03 * s, 0.09 * s, l, 5), bark, cx, y + Math.cos(t) * l * 0.5, cz, -a, 0, -t)
    // A twig off the branch tip.
    const ex = x + Math.cos(a) * Math.sin(t) * l
    const ez = z + Math.sin(a) * Math.sin(t) * l
    const b = a + (rand() - 0.5) * 1.6
    add(g, cyl(0.015 * s, 0.035 * s, l * 0.5, 4), bark, ex + Math.cos(b) * l * 0.15, y + Math.cos(t) * l + l * 0.18, ez + Math.sin(b) * l * 0.15, -b, 0, -0.5)
  }
  if (solids) solid(solids, 0.35 * s, 2, 0.35 * s, x, 2, z)
}
function shrub(g, x, z, s = 1, cols = ['#3f8f4a', '#2f7a3f']) {
  for (let i = 0; i < 3; i++)
    add(g, new IcosahedronGeometry(0.75 * s * (0.8 + rand() * 0.4), 0), flat(cols[i % cols.length]), x + (rand() - 0.5) * s * 1.2, 0.55 * s, z + (rand() - 0.5) * s * 0.6, rand() * 3, rand() * 3)
}
function lounger(g, x, z, ry = 0, towel = '#ff7ab8', frame = '#f4f7fb') {
  const p = new Group()
  p.position.set(x, 0, z)
  p.rotation.y = ry
  g.add(p)
  const F = mat(frame)
  add(p, box(0.75, 0.1, 1.5), F, 0, 0.38, 0.2)
  add(p, box(0.75, 0.1, 0.85), F, 0, 0.62, -0.72, 0, 0.55)
  add(p, box(0.66, 0.05, 1.42), mat(towel), 0, 0.45, 0.2)
  for (const sx of [-1, 1]) for (const sz of [-0.45, 0.85]) add(p, box(0.06, 0.38, 0.06), M.metal, sx * 0.32, 0.19, sz)
}
function umbrella(g, x, z, col = '#ff5a7a', s = 1) {
  add(g, cyl(0.05, 0.05, 2.6 * s, 6), M.metal, x, 1.3 * s, z)
  add(g, new ConeGeometry(1.7 * s, 0.6 * s, 10), mat(col), x, 2.7 * s, z)
  add(g, new SphereGeometry(0.1, 6, 4), mat('#ffffff'), x, 3.05 * s, z)
}
// Bulbs hanging on a sagging line between two points.
function bulbs(g, a, b, n, material, sag = 0.5, r = 0.09) {
  const A = new Vector3(...a)
  const B = new Vector3(...b)
  const p = new Vector3()
  for (let i = 0; i <= n; i++) {
    const k = i / n
    p.lerpVectors(A, B, k)
    add(g, new SphereGeometry(r, 6, 4), material, p.x, p.y - Math.sin(k * Math.PI) * sag, p.z)
  }
}
// Diamond pennants on a line.
function bunting(g, a, b, n, cols, size = 0.34) {
  const A = new Vector3(...a)
  const B = new Vector3(...b)
  const yaw = Math.atan2(B.x - A.x, B.z - A.z) - Math.PI / 2
  const p = new Vector3()
  for (let i = 0; i <= n; i++) {
    p.lerpVectors(A, B, i / n)
    add(g, box(size, size, 0.03), mat(cols[i % cols.length]), p.x, p.y - Math.sin((i / n) * Math.PI) * 0.35, p.z, yaw, 0, Math.PI / 4)
  }
}
function pumpkin(g, x, y, z, s = 0.5, lit = false) {
  const m = add(g, new SphereGeometry(s, 10, 7), lit ? glow('#ff8a1e', 0.8) : flat('#f08a24'), x, y + s * 0.75, z)
  m.scale.y = 0.75
  add(g, cyl(0.04 * s * 2, 0.06 * s * 2, s * 0.4, 5), mat('#4a6a2a'), x, y + s * 1.45, z)
}
function lampPost(g, solids, x, z, h = 3.2, head = '#fff3c4') {
  const black = mat('#1c2430', { metalness: 0.4, roughness: 0.5 })
  add(g, cyl(0.07, 0.1, h, 8), black, x, h / 2, z)
  add(g, box(0.4, 0.5, 0.4), black, x, h + 0.2, z)
  add(g, box(0.3, 0.38, 0.3), glow(head, 1.8), x, h + 0.2, z)
  if (solids) solid(solids, 0.15, h / 2, 0.15, x, h / 2, z)
}
function flagPole(g, x, z, col, h = 6) {
  add(g, cyl(0.05, 0.07, h, 6), M.metal, x, h / 2, z)
  add(g, box(1.5, 0.95, 0.04), mat(col), x + 0.78, h - 0.6, z)
}
function floodlight(g, x, z, h = 16) {
  add(g, cyl(0.25, 0.4, h, 8), mat('#8a93a3', { metalness: 0.5 }), x, h / 2, z)
  add(g, box(3, 1.6, 0.4), mat('#2a3040'), x, h + 0.6, z)
  for (let i = 0; i < 3; i++) add(g, box(0.7, 0.55, 0.1), glow('#ffffff', 2), x - 0.9 + i * 0.9, h + 0.6, z + (z > 0 ? -0.22 : 0.22))
}
function campfire(g, x, z) {
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU
    add(g, new IcosahedronGeometry(0.22, 0), flat('#7a7f88'), x + Math.cos(a) * 0.75, 0.12, z + Math.sin(a) * 0.75)
  }
  for (const a of [0.3, 1.9]) add(g, cyl(0.1, 0.1, 1.1, 6), mat('#5d3b20'), x, 0.15, z, a, 0, Math.PI / 2)
  add(g, new ConeGeometry(0.35, 1, 6), glow('#ff7a1e', 1.6), x, 0.6, z)
  add(g, new ConeGeometry(0.2, 0.7, 6), glow('#ffd84a', 1.8), x, 0.55, z)
}
// Random spots outside the yard (and off the street) for far backdrops.
function around(n, fn, pad = 6, reach = 75) {
  for (let i = 0; i < n; i++) {
    let x = 0
    let z = 0
    for (let k = 0; k < 40; k++) {
      x = (rand() * 2 - 1) * reach
      z = 4 + (rand() * 2 - 1) * reach
      const yard = x > YARD.x0 - pad && x < YARD.x1 + pad && z > FRONT_FENCE_Z - pad && z < YARD.z1 + pad
      const street = z > -52 && z < FRONT_FENCE_Z + 1
      if (!yard && !street) break
    }
    fn(x, z, i)
  }
}
function hills(g, col, n, r0 = 100) {
  const m = flat(col)
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + rand() * 0.3
    const r = r0 + rand() * 30
    const h = add(g, new SphereGeometry(24 + rand() * 18, 12, 6, 0, TAU, 0, Math.PI / 2), m, Math.cos(a) * r, -1, 4 + Math.sin(a) * r)
    h.scale.y = 0.3 + rand() * 0.25
  }
}
// Stepped grandstand with a crowd, facing the pool. rotY 0 = behind the back fence, ±PI/2 = sides.
function stand(g, rotY, D, width, rows = 12) {
  const p = new Group()
  p.rotation.y = rotY
  p.position.set(0, 0, 4)
  g.add(p)
  const run = 1
  const rise = 0.9
  const depth = rows * run
  const height = rows * rise
  const s = Math.atan2(height, depth)
  const len = Math.hypot(height, depth)
  const crowd = new MeshStandardMaterial({ map: tiled(crowdTex(), width / 9, len / 9), side: DoubleSide, roughness: 0.9 })
  add(p, new PlaneGeometry(width, len), crowd, 0, 1.5 + height / 2, D + depth / 2, 0, -(Math.PI / 2 + s))
  const concrete = mat('#cfd6df')
  add(p, box(width, 1.5, 0.5), mat('#1e64d6'), 0, 0.75, D)
  add(p, box(width + 1, height + 4, 0.8), concrete, 0, (height + 4) / 2, D + depth + 0.4)
  for (const sx of [-1, 1]) add(p, box(0.8, height + 4, depth + 1), concrete, (sx * (width + 0.8)) / 2, (height + 4) / 2, D + depth / 2)
  // Roof canopy with a light bar.
  add(p, box(width + 2, 0.5, depth * 0.55), mat('#e8edf3'), 0, height + 5, D + depth * 0.75)
  add(p, box(width, 0.25, 0.3), glow('#ffffff', 1.6), 0, height + 4.7, D + depth * 0.48)
}
function tower(g, x, z, w, d, h, lit) {
  const m = new MeshStandardMaterial(
    lit ? { map: towerTex(true), emissiveMap: towerTex(true), emissive: '#ffffff', emissiveIntensity: 0.7, roughness: 0.6 } : { map: towerTex(false), roughness: 0.7 },
  )
  add(g, box(w, h, d, 3), m, x, h / 2, z)
  add(g, box(w + 0.4, 0.6, d + 0.4), mat(lit ? '#1a1f30' : '#c9a24a'), x, h + 0.3, z)
}

// --- Locations -----------------------------------------------------------------------------------------

// Kiddie Splash Pool: sunny bungalow, picket fence, playground, rainbow over the gate.
function kiddie(g, solids) {
  const wall = mat('#ffe28a')
  const pink = mat('#ff8ac2')
  const teal = mat('#3fc4c8')
  block(g, solids, 4.2, wall, mat('#e0a060'))
  roof(g, HW + 0.4, HD + 1.4, 3.2, 0, 4.2, HZC, mat('#ff6f5e'), false, wall)
  windowRows(g, [-8, -4.5, 4.5, 8], [2.1], pink)
  for (const s of [-1, 1]) {
    for (const x of [-8, -4.5, 4.5, 8]) {
      const p = face(g, x, 2.1, s)
      for (const d of [-1, 1]) add(p, box(0.45, 1.7, 0.08), teal, d * 1.05, 0, 0.06)
    }
    door(g, 0, s, mat('#ffffff'), mat('#4fb6ff'))
    const p = face(g, 0, 0, s)
    add(p, box(3.2, 0.18, 1.6), mat('#ff6f5e'), 0, 2.95, 0.8)
    for (const d of [-1, 1]) add(p, cyl(0.08, 0.08, 2.9, 6), mat('#ffffff'), d * 1.45, 1.45, 1.5)
  }
  bunting(g, [-10, 3.9, HZ1 + 0.2], [10, 3.9, HZ1 + 0.2], 24, ['#ff4a4a', '#ffd23f', '#4fb6ff', '#5ad06a', '#ff8ac2'])
  sign(g, 'SPLASH TIME!', 7, 1.4, 0, 5.4, HZ0 - 0.75, Math.PI, { fill: '#ff8ac2', stroke: '#ffffff' })
  FENCES.picket(g, solids)
  // Rainbow over the gate.
  ;['#ff4a4a', '#ff9b3d', '#ffd23f', '#5ad06a', '#4fb6ff', '#9b6bff'].forEach((c, i) => add(g, new TorusGeometry(3.6 - i * 0.22, 0.12, 6, 28, Math.PI), mat(c), GATE.x, 0.2, FRONT_FENCE_Z))
  // Flower beds by the front walk.
  for (const x of [-7, 7]) {
    add(g, box(5, 0.35, 1.2), mat('#8a5a32'), x, 0.17, -19.8)
    for (let i = 0; i < 12; i++) add(g, new SphereGeometry(0.16, 6, 4), mat(['#ff4a6a', '#ffd23f', '#ff8ac2', '#ffffff'][i % 4]), x - 2.2 + i * 0.4, 0.5, -19.8 + (i % 2 ? 0.25 : -0.25))
  }
  const greens = ['#5cc84a', '#3fa83a', '#7cd85a']
  for (const [x, z, s] of [[-20, -20, 1], [20, -20, 1], [-21, -8, 0.9], [21, -8, 0.9], [21, 3, 0.9], [-22, 28, 1]]) roundTree(g, solids, x, z, s, greens)
  // Slide.
  {
    const x = -8
    const z = 27.5
    for (const dx of [-0.75, 0.75]) for (const dz of [-0.75, 0.75]) add(g, box(0.12, 3, 0.12), mat('#4fb6ff'), x + dx, 1.5, z + dz)
    add(g, box(1.7, 0.15, 1.7), mat('#ff5a8a'), x, 2, z)
    add(g, new ConeGeometry(1.3, 1.1, 4), mat('#ffd23f'), x, 3.55, z, Math.PI / 4)
    const pitch = Math.atan2(2, 3)
    add(g, box(3.6, 0.1, 0.9), mat('#ffd23f'), x + 0.85 + 1.5, 1.05, z, 0, 0, -pitch)
    for (const dz of [-0.45, 0.45]) add(g, box(3.6, 0.25, 0.06), mat('#ff9b3d'), x + 0.85 + 1.5, 1.2, z + dz, 0, 0, -pitch)
    for (let i = 0; i < 6; i++) add(g, box(0.08, 0.08, 0.8), mat('#ffffff'), x - 0.9, 0.3 + i * 0.32, z)
    solid(solids, 1, 1.5, 1, x, 1.5, z)
  }
  // Swings.
  {
    const x = 8
    const z = 27.5
    for (const sx of [-2, 2]) for (const sz of [-0.8, 0.8]) add(g, cyl(0.07, 0.07, 2.9, 6), mat('#ff5a5a'), x + sx, 1.35, z + sz * 0.5, 0, sz > 0 ? -0.3 : 0.3)
    add(g, cyl(0.08, 0.08, 4.3, 8), mat('#ff5a5a'), x, 2.7, z, 0, 0, Math.PI / 2)
    for (const sx of [-0.9, 0.9]) {
      for (const dz of [-0.2, 0.2]) add(g, cyl(0.015, 0.015, 2.1, 4), M.metal, x + sx, 1.65, z + dz)
      add(g, box(0.7, 0.07, 0.45), mat('#4fb6ff'), x + sx, 0.6, z)
    }
    solid(solids, 2.2, 1.4, 0.6, x, 1.4, z)
  }
  // Sandbox, beach balls, giant duck.
  for (const [dx, dz, w, d] of [[0, -1.5, 3.2, 0.2], [0, 1.5, 3.2, 0.2], [-1.5, 0, 0.2, 3.2], [1.5, 0, 0.2, 3.2]]) add(g, box(w, 0.35, d), mat('#c99a5a'), dx, 0.17, 28.8 + dz)
  add(g, box(2.8, 0.1, 2.8), mat('#f2d58a'), 0, 0.15, 28.8)
  add(g, cyl(0.2, 0.15, 0.3, 10), mat('#ff5a5a'), 0.5, 0.35, 28.6)
  for (const [x, z, r] of [[-18.5, 24.5, 0.55], [15, 28.5, 0.5], [-3, 26, 0.4]])
    for (let k = 0; k < 6; k++) add(g, new SphereGeometry(r, 6, 8, (k * TAU) / 6, TAU / 6), mat(['#ff4a4a', '#ffffff', '#4fb6ff', '#ffd23f', '#5ad06a', '#ffffff'][k]), x, r, z)
  {
    const x = 20
    const z = 28
    const b = add(g, new SphereGeometry(1.3, 14, 10), mat('#ffd23f'), x, 1.1, z)
    b.scale.set(1.3, 0.85, 1)
    add(g, new SphereGeometry(0.8, 14, 10), mat('#ffd23f'), x - 1.1, 2.3, z)
    add(g, new ConeGeometry(0.3, 0.6, 8), mat('#ff8a2a'), x - 1.85, 2.25, z, 0, 0, Math.PI / 2)
    for (const s of [-1, 1]) add(g, new SphereGeometry(0.1, 6, 4), M.dark, x - 1.6, 2.55, z + s * 0.35)
    solid(solids, 1.6, 1.2, 1.2, x, 1.2, z)
  }
  hills(g, '#6cc850', 16)
  around(30, (x, z) => roundTree(g, null, x, z, 0.9 + rand() * 0.5, greens))
}

// Palm Bathhouse: domed stucco bathhouse with an arched arcade and red lanterns.
function bathhouse(g, solids) {
  const wall = mat('#ecd2a2')
  const terra = mat('#c9763e')
  const teal = mat('#3fb5a8')
  const stone = mat('#d9bf8c')
  block(g, solids, 5, wall, mat('#b98a55'))
  flatRoof(g, 5, mat('#d8b27a'), terra, 0.3)
  add(g, cyl(4.2, 4.4, 0.9, 24), stone, 0, 5.8, HZC)
  add(g, new SphereGeometry(4, 24, 12, 0, TAU, 0, Math.PI / 2), teal, 0, 6.25, HZC)
  add(g, cyl(0.15, 0.25, 1, 8), M.gold, 0, 10.7, HZC)
  add(g, new SphereGeometry(0.35, 10, 8), M.gold, 0, 11.3, HZC)
  for (const x of [HX0 + 1, HX1 - 1])
    for (const z of [HZ0 + 1, HZ1 - 1]) {
      add(g, cyl(0.9, 0.9, 1.6, 12), stone, x, 6.1, z)
      add(g, new SphereGeometry(0.9, 12, 8, 0, TAU, 0, Math.PI / 2), teal, x, 6.9, z)
    }
  windowRows(g, [-8, -4.5, 4.5, 8], [2.4], teal, { w: 1.2, h: 1.8 })
  for (const s of [-1, 1])
    for (const x of [-8, -4.5, 4.5, 8]) {
      const p = face(g, x, 0, s)
      add(p, new CylinderGeometry(0.72, 0.72, 0.12, 16, 1, false, -Math.PI / 2, Math.PI), teal, 0, 3.42, 0.05, 0, -Math.PI / 2)
    }
  // Arched entrance + sign on the street side.
  door(g, 0, -1, teal, mat('#7a4a2a'), { w: 1.6, h: 2.6 })
  for (const d of [-1, 1]) add(g, box(0.6, 3.4, 0.6), stone, d * 1.6, 1.7, HZ0 - 0.3)
  add(g, new TorusGeometry(1.6, 0.3, 6, 16, Math.PI), stone, 0, 3.3, HZ0 - 0.3)
  sign(g, 'PALM BATHHOUSE', 9, 1.3, 0, 6.1, HZ0 - 0.5, Math.PI, { fill: '#ffe2b0', stroke: '#7a3a1a' })
  // Arcade along the pool side.
  door(g, 0, 1, teal, mat('#7a4a2a'))
  const colX = Array.from({ length: 8 }, (_, i) => -9.625 + i * 2.75)
  const az = HZ1 + 2.3
  for (const x of colX) {
    add(g, cyl(0.26, 0.3, 3, 10), stone, x, 1.5, az)
    add(g, box(0.7, 0.25, 0.7), stone, x, 3.1, az)
    add(g, box(0.7, 0.2, 0.7), stone, x, 0.1, az)
    solid(solids, 0.3, 1.5, 0.3, x, 1.5, az)
  }
  for (let i = 0; i < 7; i++) {
    const x = (colX[i] + colX[i + 1]) / 2
    add(g, new TorusGeometry(1.375, 0.2, 6, 14, Math.PI), wall, x, 3.2, az)
    add(g, cyl(0.015, 0.015, 0.5, 4), M.dark, x, 4.05, az)
    add(g, new SphereGeometry(0.24, 10, 8), glow('#e8362e', 1.2), x, 3.65, az)
    add(g, cyl(0.12, 0.12, 0.08, 8), M.gold, x, 3.9, az)
  }
  add(g, box(HW - 1.5, 1, 0.6), wall, 0, 4.7, az)
  add(g, box(HW - 1.2, 0.25, az - HZ1 + 0.6), terra, 0, 5.3, (HZ1 + az) / 2 + 0.1)
  FENCES.stucco(g, solids)
  for (const x of [-10.3, 10.3]) {
    add(g, cyl(0.5, 0.35, 0.9, 12), terra, x, 0.45, 0.9)
    shrub(g, x, 0.9, 0.8, ['#3aa64a', '#2e8c3e'])
  }
  for (const [x, z, s] of [[-20, -20, 1], [20, -20, 1.05], [-21, -7, 0.95], [21, -7, 1], [21, 3, 0.9], [-22, 24, 1], [21, 27, 1.1], [-9, 29.5, 0.9], [9, 29.5, 0.95], [-22, 30, 0.9]]) palm(g, solids, x, z, s)
  for (const x of [-5, -2.5, 2.5, 5]) lounger(g, x, 25.5, Math.PI, ['#3fb5a8', '#ffcf7a', '#e8362e', '#ffffff'][Math.abs(x) > 3 ? 0 : 2])
  umbrella(g, 0, 26, '#3fb5a8')
  hills(g, '#e6c88c', 18, 95)
  around(28, (x, z) => palm(g, null, x, z, 0.9 + rand() * 0.5))
}

// Rooftop Hot Tub: glass penthouse at dusk, bistro lights, water tower, city skyline.
function hottub(g, solids) {
  const dark = mat('#2e3442')
  const steel = mat('#8a93a3', { metalness: 0.6, roughness: 0.35 })
  const warm = mat('#ffd9a0', { emissive: '#ffb060', emissiveIntensity: 0.55, roughness: 0.2 })
  const slab = mat('#1c2028')
  block(g, solids, 4.6, dark, slab)
  for (const s of [-1, 1]) {
    const p = face(g, 0, 0, s)
    add(p, box(HW - 1.2, 3.4, 0.1), warm, 0, 2.2, 0.06)
    for (let x = -HW / 2 + 0.6; x <= HW / 2 - 0.59; x += 2.4) add(p, box(0.12, 3.5, 0.16), steel, x, 2.2, 0.1)
    for (const y of [0.5, 3.9]) add(p, box(HW - 1, 0.14, 0.18), steel, 0, y, 0.1)
    door(g, 0, s, steel, slab, { out: 0.06 })
  }
  add(g, box(HW + 2, 0.35, HD + 4), slab, 0, 4.8, HZC + 1)
  add(g, box(HW + 2, 0.08, 0.1), glow('#5ff0ff', 2), 0, 4.6, HZ1 + 3.05)
  add(g, box(HW + 2, 0.08, 0.1), glow('#ff5fd8', 2), 0, 4.6, HZ0 - 1.05)
  sign(g, 'SKY LOUNGE', 8, 1.6, 0, 5.9, HZ0 - 0.9, Math.PI, { fill: '#ff6ad8', stroke: '#3a0a40' })
  sign(g, 'SKY LOUNGE', 8, 1.6, 0, 5.9, HZ1 + 2.9, 0, { fill: '#5ff0ff', stroke: '#0a2a40' })
  FENCES.glass(g, solids)
  // Water tower.
  {
    const x = 20
    const z = -19
    const wood = mat('#8a5a32')
    for (const dx of [-1.1, 1.1]) for (const dz of [-1.1, 1.1]) add(g, box(0.2, 4, 0.2), wood, x + dx, 2, z + dz)
    add(g, cyl(1.7, 1.7, 3, 14), wood, x, 5.5, z)
    for (const y of [4.4, 5.5, 6.6]) add(g, cyl(1.73, 1.73, 0.1, 14), M.blackMetal, x, y, z)
    add(g, new ConeGeometry(1.9, 1.2, 14), mat('#5d3b20'), x, 7.6, z)
    solid(solids, 1.4, 2, 1.4, x, 2, z)
  }
  // AC units + a stair hut.
  for (const z of [-20, -16.5, -13]) {
    add(g, box(2, 1.2, 2), mat('#c8ced8'), -20, 0.6, z)
    add(g, cyl(0.7, 0.7, 0.08, 16), M.blackMetal, -20, 1.24, z)
    solid(solids, 1, 0.6, 1, -20, 0.6, z)
  }
  add(g, box(4, 3, 4), dark, 20.5, 1.5, -3)
  add(g, box(1.3, 2.3, 0.1), slab, 18.45, 1.15, -3, Math.PI / 2)
  add(g, box(4.4, 0.25, 4.4), slab, 20.5, 3.1, -3)
  solid(solids, 2, 1.5, 2, 20.5, 1.5, -3)
  // Bistro lights from the canopy to two poles, a fire pit, planters, loungers.
  const bulb = glow('#ffe2a0', 1.8)
  for (const sx of [-1, 1]) {
    add(g, cyl(0.07, 0.07, 4.2, 6), M.blackMetal, sx * 13.5, 2.1, 23.5)
    solid(solids, 0.12, 2.1, 0.12, sx * 13.5, 2.1, 23.5)
    bulbs(g, [sx * 10.5, 4.5, 0.8], [sx * 13.5, 4.1, 23.5], 26, bulb, 1.2)
  }
  bulbs(g, [-13.5, 4.1, 23.5], [13.5, 4.1, 23.5], 30, bulb, 0.9)
  bulbs(g, [-10.5, 4.5, 0.8], [13.5, 4.1, 23.5], 34, bulb, 1.4)
  campfire(g, 0, 27.5)
  for (const x of [-5, 5]) {
    add(g, box(3.2, 0.45, 0.8), mat('#3a3f4a'), x, 0.22, 27.5)
  }
  for (const x of [-10, -6, 6, 10]) {
    add(g, box(1.4, 0.9, 1.4), mat('#3a3f4a'), x, 0.45, 30.5)
    shrub(g, x, 30.5, 0.8)
  }
  for (const x of [-9.5, -7, 7, 9.5]) lounger(g, x, 25.5, Math.PI, '#5ff0ff', '#2e3442')
  // Skyline.
  around(46, (x, z) => tower(g, x, z, 8 + rand() * 9, 8 + rand() * 9, 12 + rand() * 30 + Math.hypot(x, z - 4) * 0.25, true), 20, 95)
}

// Grand Hotel Pool: tall hotel with balconies, rooftop sign, palms and loungers.
function hotel(g, solids) {
  const wall = mat('#f3e1b8')
  const gold = mat('#c9a24a', { metalness: 0.4, roughness: 0.4 })
  const glass = mat('#5aa8d8', { roughness: 0.15, metalness: 0.3 })
  const H = 18
  block(g, solids, H, wall, gold)
  flatRoof(g, H, mat('#d8c8a0'), gold, 0.3)
  for (let f = 1; f < 6; f++) add(g, box(HW + 0.12, 0.18, HD + 0.12), mat('#e2c98f'), 0, f * 3, HZC)
  for (const s of [-1, 1]) {
    const p = face(g, 0, 0, s)
    add(p, box(HW - 3, 2.4, 0.1), mat('#3a6a8a', { roughness: 0.15, metalness: 0.3 }), 0, 1.5, 0.06)
    door(g, 0, s, gold, mat('#5a3a20'), { w: 2, h: 2.6, out: 0.06 })
  }
  const xs = [-8.25, -5.5, -2.75, 0, 2.75, 5.5, 8.25]
  for (let f = 1; f < 6; f++) {
    const y = f * 3 + 1.5
    for (const x of xs) {
      win(g, x, y, -1, gold, { w: 1.6, h: 1.7, glass })
      win(g, x, y, 1, gold, { w: 1.6, h: 1.7, glass })
      add(g, box(2.3, 0.14, 1.1), mat('#ffffff'), x, f * 3 + 0.1, HZ1 + 0.55)
      add(g, box(2.3, 0.9, 0.05), CLEAR, x, f * 3 + 0.6, HZ1 + 1.1)
      add(g, box(2.3, 0.06, 0.08), gold, x, f * 3 + 1.07, HZ1 + 1.1)
    }
  }
  for (const [z, ry, dz] of [[HZ1, 0, 0.12], [HZ0, Math.PI, -0.12]]) {
    add(g, box(14.4, 3, 0.2), mat('#5a3a10'), 0, H + 2.2, z - dz * 0.5)
    sign(g, 'GRAND HOTEL', 14, 2.6, 0, H + 2.2, z + dz, ry, { fill: '#ffd86a', stroke: '#5a3a00' })
  }
  // Portico over the front door, red carpet.
  add(g, box(7, 0.35, 2.6), gold, 0, 3.6, HZ0 - 1.3)
  for (const d of [-1, 1]) {
    add(g, cyl(0.22, 0.22, 3.5, 10), mat('#ffffff'), d * 3.1, 1.75, HZ0 - 2.4)
    solid(solids, 0.25, 1.75, 0.25, d * 3.1, 1.75, HZ0 - 2.4)
  }
  add(g, box(1.8, 0.03, 6), mat('#c42a3a'), 0, 0.08, -20.5)
  FENCES.glass(g, solids, '#c9a24a')
  for (const [x, z, s] of [[-20, -20, 1.1], [20, -20, 1.1], [-21, -8, 1], [21, -8, 1], [21, 3, 0.95], [-6.5, -20.5, 0.8], [6.5, -20.5, 0.8], [-22.5, 23, 1], [21, 27, 1.1], [-22, 30, 1]]) palm(g, solids, x, z, s)
  for (const x of [-11, -8.5, -6, 6, 8.5, 11]) lounger(g, x, 25.5, Math.PI, ['#2a9ec9', '#ffffff'][Math.abs(x) % 2 > 0.5 ? 1 : 0])
  for (const x of [-9.75, 9.75]) umbrella(g, x, 27.3, '#2a9ec9')
  add(g, box(1.6, 1.2, 0.8), mat('#ffffff'), 0, 0.6, 28.5)
  for (let i = 0; i < 4; i++) add(g, box(0.34, 0.24, 0.7), mat(['#2a9ec9', '#ffffff', '#ffd86a', '#2a9ec9'][i]), -0.55 + i * 0.37, 1.32, 28.5)
  // Hotel wings beyond the side fences + a far block.
  for (const sx of [-1, 1]) tower(g, sx * 38, 2, 16, 44, 15, false)
  tower(g, 0, 54, 56, 12, 11, false)
  around(18, (x, z) => palm(g, null, x, z, 1 + rand() * 0.4), 8)
}

// Championship Pool: aquatics hall with a vaulted glass roof, bleachers, scoreboard, lane flags.
function championship(g, solids) {
  const steel = mat('#5a6a80', { metalness: 0.5, roughness: 0.4 })
  const blue = mat('#2f6fd0')
  const H = 7
  block(g, solids, H, mat('#e8edf3'), mat('#9aa7b6'))
  for (const s of [-1, 1]) {
    const p = face(g, 0, 0, s)
    add(p, box(HW - 1, H - 1.2, 0.1), mat('#8fc4ea', { roughness: 0.1, metalness: 0.3 }), 0, H / 2, 0.06)
    for (let x = -HW / 2 + 0.5; x <= HW / 2 - 0.49; x += 2.1) add(p, box(0.14, H - 1.1, 0.16), steel, x, H / 2, 0.1)
    for (const y of [0.6, 3.2, H - 0.6]) add(p, box(HW - 0.9, 0.14, 0.16), steel, 0, y, 0.1)
    add(p, box(HW, 0.5, 0.3), blue, 0, H - 0.25, 0.15)
    door(g, 0, s, steel, blue, { w: 2.4, h: 2.5, out: 0.08 })
  }
  const vault = add(g, new CylinderGeometry(6.3, 6.3, HW + 0.6, 24, 1, false, 0, Math.PI), mat('#a8d6ff', { roughness: 0.15, metalness: 0.4 }), 0, H, HZC, 0, 0, Math.PI / 2)
  vault.scale.x = 0.5
  for (let x = -10; x <= 10; x += 4) {
    const r = add(g, new TorusGeometry(6.35, 0.1, 4, 18, Math.PI), steel, x, H, HZC, Math.PI / 2)
    r.scale.y = 0.5
  }
  sign(g, 'CHAMPIONSHIP', 10, 1.6, 0, H - 1.6, HZ0 - 0.4, Math.PI, { fill: '#ffffff', stroke: '#1e3a7a' })
  sign(g, 'CHAMPIONSHIP', 10, 1.6, 0, H - 1.6, HZ1 + 0.4, 0, { fill: '#ffffff', stroke: '#1e3a7a' })
  FENCES.arena(g, solids, '#2f6fd0', ['#ffffff', '#8fd6ff', '#ffd23f'])
  // Bleachers behind the pool.
  for (let k = 0; k < 4; k++) {
    const h = 0.5 * (k + 1)
    add(g, box(20, h, 1), mat('#cfd6df'), 0, h / 2, 24.5 + k)
    add(g, box(19.6, 0.12, 0.45), blue, 0, h + 0.06, 24.3 + k)
  }
  solid(solids, 10, 1, 2, 0, 1, 26)
  // Scoreboard.
  for (const d of [-1, 1]) add(g, box(0.4, 4, 0.4), steel, d * 3.5, 2, 30.6)
  add(g, box(9.4, 3.6, 0.5), mat('#1a2030'), 0, 5.7, 30.6)
  screen(g, [['CHAMPIONSHIP POOL', '#ffd23f'], ['LANE 1  00:52.31', '#7dff8a'], ['LANE 2  00:53.08', '#7dff8a'], ['LANE 3  00:54.66', '#7dff8a']], 9, 3.3, 0, 5.7, 30.33, Math.PI)
  solid(solids, 4.7, 3.5, 0.4, 0, 3.5, 30.6)
  // Backstroke flags across the pool.
  for (const z of [9, 15]) {
    for (const sx of [-1, 1]) add(g, cyl(0.05, 0.05, 2.4, 6), M.metal, sx * 10.4, 1.2, z)
    bunting(g, [-10.4, 2.3, z], [10.4, 2.3, z], 40, ['#ff4a4a', '#ffffff', '#2f6fd0'], 0.2)
  }
  for (const [x, z, c] of [[-7, -21, '#2f6fd0'], [7, -21, '#ff4a4a'], [-20, -20, '#ffd23f'], [20, -20, '#7dff8a']]) flagPole(g, x, z, c)
  for (const x of [-27, 27]) for (const z of [-20, 30]) floodlight(g, x, z)
  stand(g, 0, 33, 56, 8)
  around(20, (x, z) => roundTree(g, null, x, z, 1 + rand() * 0.4), 16)
}

// Olympic Arena: athletes' centre with a giant scoreboard and torch, grandstands on three sides.
function olympic(g, solids) {
  const white = mat('#f4f6fa')
  const blue = mat('#1e64d6')
  const H = 9
  block(g, solids, H, white, mat('#9aa7b6'))
  flatRoof(g, H, mat('#dfe6ee'), blue, 0.3)
  for (const s of [-1, 1]) {
    const p = face(g, 0, 0, s)
    for (const y of [3.4, 6.6]) add(p, box(HW - 1.5, 1.6, 0.1), mat('#5a8ac8', { roughness: 0.15, metalness: 0.3 }), 0, y, 0.06)
    for (const y of [1.2, 5, 8.2]) add(p, box(HW + 0.1, 0.35, 0.2), blue, 0, y, 0.1)
    add(p, box(6, 2.6, 0.1), mat('#3a6a9a', { roughness: 0.15, metalness: 0.3 }), 0, 1.4, 0.06)
    door(g, 0, s, blue, mat('#ffffff'), { w: 2.4, h: 2.4, out: 0.1 })
  }
  sign(g, 'AQUATICS ARENA', 10, 1.4, 0, 5, HZ0 - 0.25, Math.PI, { fill: '#ffffff', stroke: '#1e64d6' })
  // Giant scoreboard on the roof, facing the pool.
  for (const d of [-1, 1]) add(g, box(0.5, 3, 0.5), M.blackMetal, d * 5, H + 1.5, HZ1 - 1)
  add(g, box(15, 5, 0.6), mat('#141a28'), 0, H + 5, HZ1 - 1)
  screen(g, [['WORLD SPLASH FINALS', '#ffffff'], ['1  HYDRO  52.07', '#ffd23f'], ['2  WAVES  52.44', '#7dff8a'], ['3  SPLASH 53.10', '#7dd8ff']], 14.4, 4.5, 0, H + 5, HZ1 - 0.68, 0)
  // Torch cauldron on the roof.
  add(g, cyl(0.6, 0.9, 2, 12), mat('#c9a24a', { metalness: 0.5, roughness: 0.35 }), -8, H + 1.35, HZ0 + 3)
  add(g, cyl(1.6, 0.7, 0.9, 16), mat('#c9a24a', { metalness: 0.5, roughness: 0.35 }), -8, H + 2.8, HZ0 + 3)
  add(g, new ConeGeometry(1.1, 2.6, 8), glow('#ff6a1e', 1.8), -8, H + 4.4, HZ0 + 3)
  add(g, new ConeGeometry(0.65, 1.9, 8), glow('#ffd84a', 2), -8, H + 4.1, HZ0 + 3)
  for (let i = 0; i < 9; i++) flagPole(g, -10 + i * 2.5, HZ0 + 0.5, ['#ff5a5a', '#ffd23f', '#4fb6ff', '#7dff8a', '#ffffff', '#ff9b3d', '#c77dff', '#1e64d6', '#ff7ab8'][i], H + 3.4)
  FENCES.arena(g, solids)
  stand(g, 0, 31, 60)
  stand(g, Math.PI / 2, 26, 54)
  stand(g, -Math.PI / 2, 26, 54)
  for (const x of [-42, 42]) for (const z of [-26, 42]) floodlight(g, x, z, 24)
  for (const [x, z] of [[-20, -20], [20, -20]]) shrub(g, x, z, 1.1)
}

// Grand Aquapark: striped entrance building, water-slide towers with tube slides, palms, rings.
function aquapark(g, solids) {
  const white = mat('#ffffff')
  block(g, solids, 5, white, mat('#3d8cff'))
  flatRoof(g, 5, mat('#e6eef7'), mat('#ff7ab8'), 0.3)
  for (const [y, c] of [[1.3, '#ff7ab8'], [2.9, '#ffd23f'], [4.3, '#3d8cff']]) add(g, box(HW + 0.1, 0.45, HD + 0.1), mat(c), 0, y, HZC)
  for (const s of [-1, 1]) {
    for (const x of [-7.5, -4, 4, 7.5]) {
      const p = face(g, x, 0, s)
      add(p, box(2.2, 1.4, 0.1), mat('#5ac8ff', { roughness: 0.15 }), 0, 2.2, 0.3)
      add(p, box(2.6, 0.15, 1.1), mat(['#ff7ab8', '#3d8cff'][(x > 0) * 1]), 0, 3.25, 0.7, 0, 0.25)
    }
    door(g, 0, s, mat('#3d8cff'), mat('#ffd23f'), { w: 2, h: 2.6, out: 0.25 })
  }
  // Wave crests on the roof + sign.
  for (let i = 0; i < 6; i++) {
    const w = add(g, new CylinderGeometry(1.6, 1.6, 2.8, 16, 1, false, 0, Math.PI), mat(i % 2 ? '#3d8cff' : '#5ac8ff'), -8.75 + i * 3.5, 5.35, HZC, Math.PI / 2, 0, Math.PI / 2)
    w.scale.x = 0.8
  }
  sign(g, 'GRAND AQUAPARK', 11, 1.8, 0, 7.6, HZ0 + 1, Math.PI, { fill: '#ffd23f', stroke: '#ff3a7a' })
  sign(g, 'GRAND AQUAPARK', 11, 1.8, 0, 7.6, HZ1 - 1, 0, { fill: '#ffd23f', stroke: '#ff3a7a' })
  FENCES.stucco(g, solids, '#ffb3d1', '#3d8cff')
  // Slide tower behind the back fence with three tube slides into a splash pool.
  const slideTower = (cx, cz, h, slides, ry = 0) => {
    const p = new Group()
    p.position.set(cx, 0, cz)
    p.rotation.y = ry
    g.add(p)
    for (const dx of [-1.6, 1.6]) for (const dz of [-1.6, 1.6]) add(p, box(0.35, h, 0.35), mat('#ffd23f'), dx, h / 2, dz)
    for (const y of [h / 2, h]) add(p, box(4, 0.3, 4), mat('#3d8cff'), 0, y, 0)
    add(p, new ConeGeometry(3.2, 2, 4), mat('#ff5a7a'), 0, h + 2.2, 0, Math.PI / 4)
    for (const [c, pts] of slides) add(p, new TubeGeometry(new CatmullRomCurve3(pts.map((q) => new Vector3(...q))), 80, 0.75, 10, false), mat(c, { side: DoubleSide, roughness: 0.35 }), 0, 0, 0)
    add(p, box(18, 0.12, 9), mat('#3fc4ff', { roughness: 0.1 }), 0, 0.1, 10)
    add(p, box(19, 0.3, 10), white, 0, 0.05, 10)
  }
  slideTower(0, 40, 14, [
    ['#ff5a7a', [[0, 14, 1.5], [5, 13, 3], [8, 10, 0], [5, 7, -4], [-2, 5, -2], [-5, 2.5, 4], [-3, 0.8, 9]]],
    ['#3fc4ff', [[-1.5, 14, 1], [-6, 12.5, 2], [-9, 9, 6], [-4, 5.5, 9], [2, 2.5, 8], [4, 0.8, 11]]],
    ['#7dff8a', [[1.5, 7, 2], [4, 5.5, 5], [2, 3, 8], [0, 0.8, 12]]],
  ])
  const helix = []
  for (let i = 0; i <= 40; i++) {
    const a = (i / 40) * TAU * 2.5
    helix.push([Math.cos(a) * 4.2, 12 - (i / 40) * 11.2, Math.sin(a) * 4.2])
  }
  // Side towers: ry turns their splash pools away from the yard.
  slideTower(36, 6, 12, [['#ffd23f', helix]], Math.PI / 2)
  slideTower(-36, 10, 10, [['#c77dff', [[0, 10, 1.5], [3, 8.5, 5], [-2, 5.5, 7], [-4, 3, 4], [0, 0.8, 10]]]], -Math.PI / 2)
  for (const [x, z, s] of [[-20, -20, 1], [20, -20, 1], [-21, -7, 0.95], [21, -7, 1], [21, 3, 0.9], [-22.5, 24, 1], [21, 27, 1.1], [-22, 30, 0.9]]) palm(g, solids, x, z, s)
  for (const [x, z, c] of [[-18.5, 25.5, '#ff7ab8'], [17, 27.5, '#ffd23f'], [-6.5, -20.5, '#3fc4ff'], [-4, 29.5, '#7dff8a']]) add(g, new TorusGeometry(0.75, 0.3, 8, 18), mat(c), x, 0.3, z, 0, Math.PI / 2)
  for (const x of [-9, -6.5, 6.5, 9]) lounger(g, x, 25.5, Math.PI, ['#ff7ab8', '#3fc4ff', '#ffd23f', '#7dff8a'][Math.round((x + 9) / 5.5) % 4])
  for (const [x, c] of [[-7.75, '#ff5a7a'], [7.75, '#3fc4ff'], [3, '#ffd23f']]) umbrella(g, x, 27.5, c)
  around(20, (x, z) => palm(g, null, x, z, 1 + rand() * 0.4), 14)
}

// Abandoned Manor: crooked gothic manor with a tower, boarded windows, dead trees, graves, lanterns.
function manor(g, solids) {
  const wall = mat('#4a4458')
  const frame = mat('#1e1a24')
  const plank = flat('#5a4a3a')
  const H = 8
  block(g, solids, H, wall, mat('#2e2a36'))
  roof(g, HW + 0.4, HD + 1.2, 5.5, 0, H, HZC, mat('#2a2433'), false, mat('#3a3448'))
  windowRows(g, [-8, -4.5, 4.5, 8], [2.4, 5.8], frame, (x, y, s) => ({ w: 1, h: 2, glass: rand() < 0.28 ? LIT : mat('#1a1a28') }))
  for (const s of [-1, 1])
    for (const [x, y] of [[-4.5, 5.8], [8, 2.4], [-8, 5.8]]) {
      const p = face(g, x, y, s)
      for (const r of [-0.6, 0.6]) add(p, box(1.4, 0.18, 0.06), plank, 0, 0, 0.2, 0, 0, r)
    }
  for (const s of [-1, 1]) {
    door(g, 0, s, frame, mat('#5a1a1a'), { w: 2, h: 3 })
    const p = face(g, 0, 0, s)
    add(p, new CylinderGeometry(1.15, 1.15, 0.14, 16, 1, false, -Math.PI / 2, Math.PI), frame, 0, 3.08, 0.05, 0, -Math.PI / 2)
  }
  // Tower on the front corner.
  add(g, cyl(2.2, 2.4, 13, 10), wall, -9.5, 6.5, HZ0 + 1.5)
  add(g, new ConeGeometry(2.9, 5.5, 10), mat('#2a2433'), -9.5, 15.75, HZ0 + 1.5)
  for (const a of [0, 1.6, 3.2, 4.8]) add(g, box(0.6, 1.2, 0.1), a === 3.2 ? LIT : mat('#1a1a28'), -9.5 + Math.sin(a) * 2.3, 10, HZ0 + 1.5 + Math.cos(a) * 2.3, a)
  solid(solids, 2.2, 6.5, 2.2, -9.5, 6.5, HZ0 + 1.5)
  for (const [x, r] of [[5.5, 0.08], [-3, -0.06]]) add(g, box(1, 4, 1), mat('#3a3440'), x, 11.5, HZC + 2, 0, 0, r)
  FENCES.iron(g, solids)
  for (const [x, z, s] of [[-20, -20, 1.1], [20, -19, 1], [-21, -6, 1], [21, -6, 1.1], [21, 3, 0.9], [-21, 27, 1.1], [21, 27, 1], [-12, 29.5, 0.9], [12, 29.5, 1]]) deadTree(g, solids, x, z, s)
  // Graves behind the pool.
  const stone = flat('#7a7a84')
  for (let i = 0; i < 9; i++) {
    const x = -7 + (i % 5) * 3.5 + (rand() - 0.5)
    const z = 26 + Math.floor(i / 5) * 2.8
    const tilt = (rand() - 0.5) * 0.25
    if (i % 3 === 2) {
      add(g, box(0.18, 1.3, 0.18), stone, x, 0.65, z, 0, 0, tilt)
      add(g, box(0.8, 0.18, 0.18), stone, x, 0.95, z, 0, 0, tilt)
    } else {
      add(g, box(0.8, 0.9, 0.2), stone, x, 0.45, z, 0, 0, tilt)
      add(g, new CylinderGeometry(0.4, 0.4, 0.2, 12, 1, false, -Math.PI / 2, Math.PI), stone, x, 0.9, z, 0, -Math.PI / 2, tilt)
    }
    add(g, box(0.9, 0.06, 1.6), mat('#3a3020'), x, 0.03, z + 0.9)
  }
  for (const [x, z] of [[-2.6, -17], [2.6, -17], [10, 1.4], [-12.4, 1.2]]) pumpkin(g, x, 0, z, 0.38, true)
  for (const [x, z] of [[-2.4, -21.5], [2.4, -21.5], [-10.8, 0.6], [10.8, 0.6]]) lampPost(g, solids, x, z, 3, '#ffc860')
  for (const [x, z] of [[-9, -19.5], [9, -19.5], [-20, 10], [21, 14]]) shrub(g, x, z, 1.3, ['#2e3a24', '#3a4a2e'])
  hills(g, '#2a3024', 16, 90)
  around(42, (x, z) => deadTree(g, null, x, z, 1 + rand() * 0.8))
}

// Frozen Winter Pool: log cabin with icicles, snowy pines, an igloo, ice sculptures, mountains.
function frozen(g, solids) {
  const log = mat('#8a5a32')
  const log2 = mat('#7a4a2a')
  const H = 4.6
  block(g, solids, H, log2, mat('#7a7f88'))
  for (let i = 0; i < 10; i++) {
    const y = 0.5 + i * 0.44
    for (const z of [HZ0, HZ1]) add(g, cyl(0.24, 0.24, HW + 0.9, 8), i % 2 ? log : log2, 0, y, z, 0, 0, Math.PI / 2)
    for (const x of [HX0, HX1]) add(g, cyl(0.24, 0.24, HD + 0.9, 8), i % 2 ? log2 : log, x, y + 0.22, HZC, 0, Math.PI / 2)
  }
  roof(g, HW + 1, HD + 2, 4.2, 0, H, HZC, mat('#3a4a3a'), true, log)
  windowRows(g, [-8, -4.5, 4.5, 8], [2.2], mat('#d8b27a'), { glass: LIT, out: 0.22 })
  for (const s of [-1, 1]) {
    door(g, 0, s, mat('#d8b27a'), mat('#5d3b20'), { out: 0.22 })
    for (const d of [-1, 1]) {
      const p = face(g, d * 1.3, 2.6, s, 0.3)
      add(p, box(0.3, 0.4, 0.3), glow('#ffc860', 1.6), 0, 0, 0.1)
    }
  }
  for (const z of [HZC - 7.1, HZC + 7.1])
    for (let x = -11.5; x <= 11.5; x += 0.7) {
      const h = 0.4 + rand() * 0.6
      add(g, new ConeGeometry(0.08, h, 5), ICE, x, 4.42 - h / 2, z, 0, Math.PI)
    }
  add(g, box(1.4, 6.5, 1.4), flat('#7a7f88'), 7, 6, HZC + 2)
  add(g, box(1.6, 0.25, 1.6), M.snowCap, 7, 9.3, HZC + 2)
  FENCES.log(g, solids)
  for (const [x, z, s] of [[-20, -20, 1.1], [20, -20, 1], [-21, -8, 1], [21, -8, 1.1], [21, 3, 0.9], [-21, 27, 1.1], [21, 27, 1], [-12, 29.5, 0.9], [12, 29.5, 1]]) pine(g, solids, x, z, s, true)
  snowman(g, solids, -7, -20.5, Math.PI)
  snowman(g, solids, 7.5, -20.5, Math.PI)
  // Igloo.
  add(g, new SphereGeometry(2.2, 18, 9, 0, TAU, 0, Math.PI / 2), mat('#f4f8ff', { flatShading: true }), 0, 0, 28.8)
  add(g, cyl(0.9, 0.9, 1.4, 12), mat('#f4f8ff'), 0, 0.55, 26.6, 0, Math.PI / 2)
  add(g, cyl(0.6, 0.6, 0.05, 12), mat('#2a3550'), 0, 0.55, 25.88, 0, Math.PI / 2)
  solid(solids, 2.2, 1.2, 2.2, 0, 1.2, 28.8)
  // Ice sculptures on snow plinths.
  for (const x of [-8, 8]) {
    add(g, box(1.4, 0.8, 1.4), M.snowCap, x, 0.4, 28)
    const c = add(g, new IcosahedronGeometry(0.85, 0), ICE, x, 1.9, 28, 0.4)
    c.scale.y = 1.6
    solid(solids, 0.7, 1.2, 0.7, x, 1.2, 28)
  }
  campfire(g, -15.5, 26)
  // Mountains + pine forest.
  for (let i = 0; i < 12; i++) {
    const a = Math.PI * 0.05 + (i / 11) * Math.PI * 0.9
    const r = 130 + rand() * 40
    const h = 45 + rand() * 35
    const x = Math.cos(a) * r * 1.2
    const z = 4 + Math.sin(a) * r
    add(g, new ConeGeometry(h * 0.8, h, 7), flat('#8aa0b8'), x, h / 2 - 2, z)
    add(g, new ConeGeometry(h * 0.33, h * 0.42, 7), M.snowCap, x, h - h * 0.21 - 2, z)
  }
  around(44, (x, z) => pine(g, null, x, z, 1 + rand() * 0.7, true))
}

// Autumn Leaves Pool: red farmhouse with a back porch, orange trees, pumpkins, hay bales, scarecrow.
function autumn(g, solids) {
  const red = mat('#b23a2a')
  const white = mat('#ffffff')
  const H = 6.4
  block(g, solids, H, red, mat('#6a4a3a'))
  roof(g, HW + 0.6, HD + 1.2, 3.6, 0, H, HZC, mat('#4a3a32'), false, red)
  for (const x of [HX0, HX1]) for (const z of [HZ0, HZ1]) add(g, box(0.4, H, 0.4), white, x, H / 2, z)
  add(g, box(HW + 0.1, 0.15, HD + 0.1), white, 0, 3.3, HZC)
  windowRows(g, [-8, -4.5, 4.5, 8], [1.9, 4.9], white)
  for (const s of [-1, 1]) {
    const p = door(g, 0, s, white, mat('#8a2a1e'), { w: 1.6, h: 2.5 })
    for (const r of [-0.9, 0.9]) add(p, box(1.8, 0.12, 0.06), white, 0, 1.25, 0.16, 0, 0, r)
  }
  // Back porch with a swing.
  add(g, box(16.6, 0.2, 3.4), mat('#4a3a32'), 0, 3.3, HZ1 + 1.6, 0, 0.06)
  for (const x of [-7.7, -2.4, 2.4, 7.7]) {
    add(g, box(0.25, 3.2, 0.25), white, x, 1.6, HZ1 + 3)
    solid(solids, 0.15, 1.6, 0.15, x, 1.6, HZ1 + 3)
    for (let k = 0; k < 3; k++) add(g, new ConeGeometry(0.22, 1.6, 5), flat('#c8b25a'), x + (k - 1) * 0.25, 0.8, HZ1 + 3.35)
  }
  add(g, box(1.8, 0.1, 0.6), mat('#8a6a42'), 5, 0.7, HZ1 + 1.4)
  add(g, box(1.8, 0.6, 0.08), mat('#8a6a42'), 5, 1.05, HZ1 + 1.1)
  for (const d of [-0.85, 0.85]) add(g, cyl(0.015, 0.015, 2.5, 4), M.metal, 5 + d, 1.95, HZ1 + 1.4)
  FENCES.rail(g, solids)
  const fall = [['#d9531e', '#e8892a'], ['#c23a1c', '#d9531e'], ['#e8b62a', '#e8892a']]
  for (const [i, [x, z, s]] of [[-20, -20, 1.1], [20, -20, 1], [-21, -8, 1], [21, -8, 1.1], [21, 3, 0.9], [-21, 27, 1.1], [21, 27, 1], [-12, 29.5, 0.9], [12, 29.5, 1]].entries()) roundTree(g, solids, x, z, s, fall[i % 3])
  // Pumpkins, hay bales, scarecrow, leaf piles, wheelbarrow.
  for (const [x, z, s] of [[-2.6, -17, 0.45], [2.7, -17.2, 0.55], [-3.2, -17.6, 0.3], [9.5, 1.6, 0.5], [-9.6, 1.6, 0.45]]) pumpkin(g, x, 0, z, s)
  for (const [x, z] of [[-8, 25], [-5.6, 25.4], [8, 26]]) {
    add(g, cyl(0.75, 0.75, 1.3, 14), mat('#e2c25a'), x, 0.75, z, 0.3, 0, Math.PI / 2)
    solid(solids, 0.75, 0.75, 0.75, x, 0.75, z)
    pumpkin(g, x, 1.5, z, 0.35)
  }
  for (const [x, y] of [[0, 0.3], [1.2, 0.3], [0.6, 0.9]]) add(g, box(1.15, 0.6, 0.7), mat('#d8b84a'), 3 + x, y, 28)
  solid(solids, 1.2, 0.6, 0.4, 3.6, 0.6, 28)
  {
    const x = -19.5
    const z = 26.5
    add(g, cyl(0.06, 0.06, 2.6, 6), M.woodDark, x, 1.3, z)
    add(g, cyl(0.05, 0.05, 1.8, 6), M.woodDark, x, 1.9, z, 0, 0, Math.PI / 2)
    add(g, box(0.75, 0.9, 0.35), mat('#3a6aa8'), x, 1.65, z)
    add(g, new SphereGeometry(0.32, 10, 8), mat('#d8c08a'), x, 2.45, z)
    add(g, cyl(0.45, 0.45, 0.05, 12), mat('#8a6a32'), x, 2.66, z)
    add(g, new ConeGeometry(0.28, 0.45, 10), mat('#8a6a32'), x, 2.9, z)
  }
  const leafCols = ['#d9531e', '#e8892a', '#c23a1c', '#e8b62a']
  for (const [x, z] of [[-7, -21], [8, -20.5], [-20, -14], [19.5, 10], [-6, 29]])
    for (let k = 0; k < 5; k++) {
      const m = add(g, new IcosahedronGeometry(0.6, 0), flat(leafCols[k % 4]), x + (rand() - 0.5) * 1.2, 0.15, z + (rand() - 0.5) * 1.2, rand() * 3)
      m.scale.y = 0.35
    }
  add(g, box(0.9, 0.4, 1.4), mat('#3a7a3a'), 18, 0.55, -3)
  add(g, cyl(0.3, 0.3, 0.1, 10), M.rubber, 18, 0.3, -3.9, 0, 0, Math.PI / 2)
  hills(g, '#a89048', 16)
  around(44, (x, z, i) => roundTree(g, null, x, z, 1 + rand() * 0.6, fall[i % 3]))
}

// --- Registry --------------------------------------------------------------------------------------------
const day = (o) => ({ ...TIME_OF_DAY.day, ...o })
export const SCENES = {
  backyard: { ground: 'snow', snow: true, sky: null, build: (g, s) => { buildHouse(g, s); buildYard(g, s) } },
  kiddie: { ground: 'grass', sky: day({ zenith: '#3f9cf0', horizon: '#e6f6ff', sunElevation: 62 }), build: kiddie },
  bathhouse: { ground: 'sand', sky: day({ zenith: '#4aa6e6', horizon: '#ffe2b0', sunColor: '#ffe2b8', sunElevation: 42, sunAzimuth: 60 }), build: bathhouse },
  hottub: {
    ground: 'deck',
    sky: day({ zenith: '#2c2a5e', horizon: '#ff9a6a', sunColor: '#ffb07a', sunIntensity: 1.7, sunElevation: 16, sunAzimuth: 150, hemiSky: '#ffb89a', hemiGround: '#4a3a5a', hemiIntensity: 0.8, envIntensity: 0.45, stars: 0.35, exposure: 1.05 }),
    build: hottub,
  },
  hotel: { ground: 'tile', sky: day({ zenith: '#3a9cf0', horizon: '#dff4ff', sunElevation: 64, sunColor: '#fff6e0' }), build: hotel },
  championship: { ground: 'concrete', sky: day({ zenith: '#5a9ee6', horizon: '#d8ecff' }), build: championship },
  olympic: { ground: 'tilewhite', sky: day({ zenith: '#4a8ee6', horizon: '#e8f4ff', sunElevation: 58 }), build: olympic },
  aquapark: { ground: 'paver', sky: day({ zenith: '#2fa8f0', horizon: '#ffe0f2', sunElevation: 60 }), build: aquapark },
  manor: {
    ground: 'darkgrass',
    sky: day({ zenith: '#1a1630', horizon: '#4a3a5a', sunColor: '#c8c0ff', sunIntensity: 1.2, sunElevation: 36, sunAzimuth: -40, hemiSky: '#7a6aaa', hemiGround: '#2a2a22', hemiIntensity: 0.8, envIntensity: 0.4, stars: 0.9, exposure: 1.2 }),
    build: manor,
  },
  frozen: { ground: 'snow', snow: true, sky: day({ zenith: '#7fb4e8', horizon: '#eef8ff', sunColor: '#eaf4ff', sunElevation: 30, sunAzimuth: 70 }), build: frozen },
  autumn: { ground: 'autumn', sky: day({ zenith: '#6aa8e0', horizon: '#ffe2b8', sunColor: '#ffd6a0', sunElevation: 30, sunAzimuth: 60 }), build: autumn },
}
// Floating trash per location: [id, weight (share of the mix), size (net space)]. Backyard keeps the
// winter TRASH list (data.js). Models are models.js trashGeometry.
const mix = (...rows) => rows.map(([id, weight, size = 1]) => ({ id, weight, size }))
const TRASH_MIX = {
  frozen: mix(['cup', 18], ['wrapper', 14], ['branch', 16], ['gift', 10], ['bauble', 10], ['cane', 8], ['mitten', 10], ['ice', 12], ['sack', 2, 4]),
  kiddie: mix(['duck', 18], ['boat', 12], ['ball', 14], ['juice', 16], ['wrapper', 14], ['cup', 10], ['flipflop', 12], ['ring', 4, 4]),
  bathhouse: mix(['frond', 18], ['coconut', 12], ['towel', 12], ['flipflop', 12], ['bottle', 12], ['cup', 14], ['wrapper', 12], ['lilo', 3, 4]),
  hottub: mix(['cup', 20], ['bottle', 16], ['can', 18], ['wrapper', 16], ['duck', 8], ['pizza', 6, 2], ['shades', 8], ['towel', 8]),
  hotel: mix(['towel', 14], ['flipflop', 14], ['can', 14], ['bottle', 12], ['cup', 14], ['shades', 10], ['frond', 12], ['lilo', 3, 4]),
  championship: mix(['kickboard', 10, 2], ['goggles', 16], ['cap', 16], ['bottle', 16], ['can', 16], ['wrapper', 14], ['cup', 12]),
  olympic: mix(['kickboard', 10, 2], ['goggles', 18], ['cap', 18], ['noodle', 6, 2], ['bottle', 14], ['can', 14], ['wrapper', 12], ['cup', 10]),
  aquapark: mix(['ball', 14], ['duck', 12], ['flipflop', 14], ['juice', 14], ['can', 14], ['noodle', 8, 2], ['ring', 4, 4], ['cup', 12]),
  manor: mix(['twig', 20], ['leaf', 20], ['pumpkin', 10], ['candle', 12], ['boot', 10], ['bottle', 14], ['wrapper', 8], ['crate', 2, 4]),
  autumn: mix(['leafAut', 24], ['apple', 14], ['acorn', 14], ['pumpkin', 10], ['twig', 14], ['cup', 12], ['wrapper', 8], ['hay', 2, 4]),
}
for (const [id, s] of Object.entries(SCENES)) {
  s.id = id
  s.trash = TRASH_MIX[id] || null
}
export const sceneFor = (id) => SCENES[id] || SCENES.backyard

// Builds a location's scenery (seeded, so every co-op member sees the same props).
export function buildScenery(scene, parent, solids) {
  rand = rng(scene.id.length * 977 + scene.id.charCodeAt(0))
  scene.build(parent, solids)
}

// The shared ground material (around every pool kit) takes this location's texture.
export function setGround(kind) {
  const m = groundMaterial()
  const t = TX['g:' + kind] || (TX['g:' + kind] = (GROUND[kind] || GROUND.snow)())
  if (m.map !== t) {
    m.map = t
    m.needsUpdate = true
  }
}

// Everything standing on the plaza: market stalls with vendors, tool
// pedestals, the free-reward chest, the prize wheel, leaderboards, the top
// earners board with its podium statues, daily-pool pads, the spawn ring, and
// the winter dressing (decorated trees, snowmen, gifts, lamps with banners,
// benches, snow drifts). Static pieces are baked; live parts are returned.
import { DoubleSide, Group, IcosahedronGeometry, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, OctahedronGeometry, PlaneGeometry, ShaderMaterial, SphereGeometry, Sprite, SpriteMaterial, TorusGeometry, Color, AdditiveBlending, CylinderGeometry, ConeGeometry } from 'three'
import { bake } from '../bake.js'
import { neon, solidBox, solidPole } from '../propkit.js'
import { buildDefaultCharacter } from '../avatar/character.js'
import { BOARDS, CHEST_POS, DAILY_PADS, PEDESTALS, PLAZA, SPAWN_RING, STALLS, TOOLS, TOP_BOARD, WHEEL, WHEEL_POS } from './data.js'
import { beam, groundGlow, VIEW } from './fx.js'
import { itemModel } from './items.js'
import { add, box, canvasTexture, cyl, fitPx, FONT, freeze, group, mat, outlined, rainbow, rng, roundRect, stripes, TAU } from './kit.js'

const SNOW = () => mat('#f3f7ff', { roughness: 0.95 })
// Static pieces are parked here while the plaza is built, then merged into
// one mesh per material for the whole plaza (buildPlaza).
let statics = []
function keep(parent, obj) {
  parent.add(obj)
  statics.push(obj)
}
const LUMP = new SphereGeometry(1, 12, 8)
const BALL = new SphereGeometry(1, 10, 8)
const BANNER = new PlaneGeometry(0.8, 1.7)
const NOSE = new ConeGeometry(0.08, 0.5, 6).rotateX(Math.PI / 2)

// A billboard sprite with live canvas content; height in metres.
export function textSprite(w, h, height, draw) {
  const tex = canvasTexture(w, h, draw)
  const s = new Sprite(new SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false }))
  s.scale.set((height * w) / h, height, 1)
  s.repaint = tex.repaint
  s.renderOrder = 7
  return s
}

// A posed, static character merged into a few meshes (vendors, statues).
export function statue(colors, pose) {
  const c = person(colors)
  pose?.(c.nodes)
  const wrap = new Group() // bake() works in its root's frame: keep the character's own scale
  wrap.add(c)
  const g = bake(wrap, true)
  g.traverse((o) => {
    if (o.isMesh) o.receiveShadow = true
  })
  return g
}

// A dressed-up default character used for vendors, statues and the intro cast.
export function person(colors = {}) {
  const c = buildDefaultCharacter()
  const cache = new Map()
  c.traverse((o) => {
    if (!o.isMesh) return
    const hex = '#' + o.material.color.getHexString()
    const to = hex === '#2f6fd0' ? colors.suit : hex === '#4a2f1c' ? colors.hair : colors.skin
    if (!to) return
    let m = cache.get(hex)
    if (!m) cache.set(hex, (m = o.material.clone()))
    m.color.set(to)
    if (colors.metal) {
      m.metalness = 0.85
      m.roughness = 0.3
    }
    o.material = m
  })
  return c
}

// --- Stalls -------------------------------------------------------------------------
function stallSign(title, color) {
  return canvasTexture(512, 96, (ctx, w, h) => {
    ctx.fillStyle = '#16326b'
    roundRect(ctx, 0, 0, w, h, 14)
    ctx.fill()
    ctx.fillStyle = color
    ctx.fillRect(0, h - 10, w, 10)
    outlined(ctx, title, w / 2, h / 2 - 3, fitPx(ctx, title, 58, w - 40), '#ffffff', null)
  })
}

function stall(root, st, lights, decor) {
  const g = group(st.x, 0, st.z, st.yaw)
  root.add(g)
  const s = new Group()
  const dark = mat(st.counter, { roughness: 0.6 })
  const white = mat('#ffffff', { roughness: 0.6 })
  const counterMat = new MeshStandardMaterial({ map: stripes(st.counter, '#ffffff', 12, 256, 64), roughness: 0.7 })
  const awnMat = new MeshStandardMaterial({ map: stripes(st.awning[0], st.awning[1], 10, 256, 64), roughness: 0.75 })
  add(s, box(6.6, 1.15, 1.1), counterMat, 0, 0.58, 1.1)
  add(s, box(6.9, 0.15, 1.35), white, 0, 1.22, 1.1)
  add(s, box(7, 3.4, 0.3), dark, 0, 1.7, -1.8)
  for (const x of [-3.4, 3.4]) {
    add(s, box(0.3, 3.4, 3.6), dark, x, 1.7, -0.2)
    add(s, box(0.25, 3.2, 0.25), white, x, 1.6, 1.65)
  }
  // Awning (sloped) with a scalloped valance.
  const aw = add(s, box(7.6, 0.14, 3), awnMat, 0, 3.6, 0.4)
  aw.rotation.x = 0.28
  for (let i = 0; i < 10; i++) {
    const sc = add(s, cyl(0.38, 0.38, 0.12, 10, false), i % 2 ? white : mat(st.awning[0]), -3.42 + i * 0.76, 3.2, 1.86)
    sc.rotation.x = Math.PI / 2
    sc.scale.z = 1
  }
  // Roof + sign board.
  add(s, box(7.2, 0.4, 3.8), dark, 0, 3.6, -0.6)
  add(s, box(7.4, 0.45, 4), SNOW(), 0, 3.98, -0.6)
  add(s, box(6.4, 1.3, 0.3), mat('#16326b'), 0, 4.75, -1.2)
  const sign = new Mesh(new PlaneGeometry(6.2, 1.16), new MeshStandardMaterial({ map: stallSign(st.title, st.ring), roughness: 0.6, emissive: '#222222' }))
  sign.position.set(0, 4.75, -1.04)
  keep(g, sign)
  // Garland + lights + bows along the awning edge.
  const toWorld = (x, y, z) => {
    const c = Math.cos(st.yaw)
    const sn = Math.sin(st.yaw)
    return [st.x + x * c + z * sn, y, st.z - x * sn + z * c]
  }
  lights.string(toWorld(-3.5, 3.05, 1.98), toWorld(3.5, 3.05, 1.98), 16, 0.35, ['#ff4d4d', '#ffe14d', '#57ff8a', '#4dc3ff'])
  const bow = mat('#e02424', { roughness: 0.5 })
  for (const x of [-3.3, 0, 3.3]) {
    add(s, box(0.55, 0.32, 0.12), bow, x, 3.0, 2.0)
    add(s, box(0.12, 0.45, 0.1), bow, x - 0.1, 2.68, 2.0, 0, 0, 0.3)
    add(s, box(0.12, 0.45, 0.1), bow, x + 0.1, 2.68, 2.0, 0, 0, -0.3)
  }
  const gar = add(s, box(7.2, 0.28, 0.28), mat('#1f6b35', { roughness: 0.95 }), 0, 3.08, 1.96)
  gar.scale.y = 1
  keep(g, s)
  solidBox(3.6, 2, 2.1, st.x + Math.sin(st.yaw) * -0.2, 2, st.z + Math.cos(st.yaw) * -0.2, st.yaw)

  // Vendor behind the counter.
  const vendor = statue({ suit: st.counter, hair: '#3b2414' }, (n) => {
    if (n.ArmR1) n.ArmR1.rotation.set(-0.5, 0, -0.15)
    if (n.ArmL1) n.ArmL1.rotation.set(-0.5, 0, 0.15)
  })
  vendor.position.set(0, 0, -0.6)
  keep(g, vendor)
  // Wares on the counter.
  const wares = { pets: ['skimmer', 'tread', 'bubble'], upgrades: ['starter', 'brushXL', 'sponge'], shop: ['golden', 'minigun', 'magnet'], pass: ['starter', 'cyclone'], classes: ['brush', 'net'] }[st.id] || []
  wares.forEach((id, i) => {
    const m = itemModel(id, { baked: true, shadows: false })
    m.scale.setScalar(0.55)
    m.position.set(-1.8 + i * (3.6 / Math.max(1, wares.length - 1)), 1.6, 1.15)
    m.rotation.y = 0.6
    keep(g, m)
  })
  // Interaction ring in front.
  const ring = groundGlow(st.ring, 2.4, 'ring', 0.85)
  ring.position.set(0, 0.04, 4.2)
  g.add(ring)
  const fx = Math.sin(st.yaw) * 4.2
  const fz = Math.cos(st.yaw) * 4.2
  return { id: st.id, title: st.title, x: st.x + fx, z: st.z + fz, ring, vendor, color: st.ring }
}

// --- Leaderboards ------------------------------------------------------------------------
function boardTexture(title, icon, W = 512, H = 640, cols = 1) {
  const data = { rows: [], title, sub: 'GLOBAL TOP 10' }
  const tex = canvasTexture(W, H, (ctx, w, h) => {
    const bg = ctx.createLinearGradient(0, 0, 0, h)
    bg.addColorStop(0, '#0d1f4a')
    bg.addColorStop(1, '#091634')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#f6c431'
    ctx.beginPath()
    ctx.arc(46, 46, 22, 0, TAU)
    ctx.fill()
    outlined(ctx, icon, 46, 47, 26, '#16326b', null)
    ctx.textAlign = 'left'
    ctx.font = `700 40px ${FONT}`
    ctx.fillStyle = '#ffffff'
    ctx.fillText(data.title, 82, 48)
    ctx.font = `600 16px ${FONT}`
    ctx.fillStyle = '#8fb5ff'
    ctx.fillText(data.sub, 84, 78)
    const per = Math.ceil(10 / cols)
    const cw = w / cols
    const rowH = Math.min(52, (h - 104) / per)
    data.rows.slice(0, 10).forEach((r, i) => {
      const x0 = Math.floor(i / per) * cw
      const y = 100 + (i % per) * rowH
      const top = i < 3
      const g = ctx.createLinearGradient(0, y, w, y)
      g.addColorStop(0, r.me ? '#2f8a54' : top ? ['#d9a520', '#9aa6b8', '#b86b3a'][i] : '#1a3570')
      g.addColorStop(1, r.me ? '#1d5a37' : '#132a5c')
      ctx.fillStyle = g
      roundRect(ctx, x0 + 14, y, cw - 28, rowH - 8, 10)
      ctx.fill()
      ctx.fillStyle = 'rgba(255,255,255,0.18)'
      ctx.fillRect(x0 + 18, y + 2, cw - 36, 2)
      const my = y + (rowH - 8) / 2 + 8
      ctx.font = `700 24px ${FONT}`
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'center'
      ctx.fillText(String(r.rank ?? i + 1), x0 + 40, my)
      ctx.fillStyle = r.color || '#ffcc66'
      ctx.beginPath()
      ctx.arc(x0 + 80, my - 8, 14, 0, TAU)
      ctx.fill()
      ctx.textAlign = 'left'
      ctx.fillStyle = '#ffffff'
      ctx.font = `600 22px ${FONT}`
      ctx.fillText(r.name, x0 + 104, my)
      ctx.textAlign = 'right'
      ctx.fillStyle = '#ffe68a'
      ctx.fillText(r.value, x0 + cw - 28, my)
    })
  })
  // set(rows, { title, sub }) - the header defaults to the board's own title / GLOBAL TOP 10.
  return { tex, set: (rows, head) => ((data.rows = rows), (data.title = head?.title || title), (data.sub = head?.sub || 'GLOBAL TOP 10'), tex.repaint()) }
}

function board(root, b) {
  const g = group(b.x, 0, b.z, Math.PI - b.yaw)
  root.add(g)
  const s = new Group()
  const frame = mat('#1a2d63', { roughness: 0.4, metalness: 0.3 })
  for (const x of [-2.3, 2.3]) add(s, box(0.35, 2.2, 0.35), mat('#c8d3e6', { metalness: 0.6, roughness: 0.3 }), x, 1.1, 0)
  add(s, box(5.4, 6.6, 0.45), frame, 0, 5.3, 0)
  const cyan = neon('#2fe4ff', 3)
  add(s, box(5.6, 0.12, 0.5), cyan, 0, 8.62, 0)
  add(s, box(5.6, 0.12, 0.5), cyan, 0, 1.98, 0)
  for (const x of [-2.76, 2.76]) add(s, box(0.12, 6.7, 0.5), cyan, x, 5.3, 0)
  add(s, box(5.6, 0.35, 0.7), SNOW(), 0, 8.85, 0)
  keep(g, s)
  const t = boardTexture(b.title, b.icon)
  const screen = new Mesh(new PlaneGeometry(5, 6.25), new MeshBasicMaterial({ map: t.tex, fog: false }))
  screen.position.set(0, 5.3, 0.24)
  keep(g, screen)
  solidBox(2.8, 4.5, 0.3, b.x, 4.5, b.z, Math.PI - b.yaw)
  return t
}

// --- Top earners board + podium ---------------------------------------------------------------
function topBoard(root, decor) {
  const b = TOP_BOARD
  const g = group(b.x, 0, b.z, b.yaw)
  root.add(g)
  const s = new Group()
  const frame = mat('#14275a', { roughness: 0.4, metalness: 0.3 })
  add(s, box(10.5, 5.6, 0.5), frame, 0, 4.8, -2.2)
  for (const x of [-4, 4]) add(s, box(0.45, 2.2, 0.45), mat('#c8d3e6', { metalness: 0.6, roughness: 0.3 }), x, 1.1, -2.2)
  const cyan = neon('#2fe4ff', 3)
  add(s, box(10.7, 0.14, 0.55), cyan, 0, 7.62, -2.2)
  add(s, box(10.7, 0.14, 0.55), cyan, 0, 1.98, -2.2)
  for (const x of [-5.3, 5.3]) add(s, box(0.14, 5.7, 0.55), cyan, x, 4.8, -2.2)
  add(s, box(10.8, 0.4, 0.8), SNOW(), 0, 7.85, -2.2)
  // Podium: 2 - 1 - 3.
  const podium = mat('#1d63c9', { roughness: 0.4 })
  const top = mat('#5fe0ff', { roughness: 0.3, emissive: '#1a8fb8', emissiveIntensity: 0.5 })
  const places = [
    [-2.4, 0.9, '2'],
    [0, 1.4, '1'],
    [2.4, 0.6, '3'],
  ]
  for (const [x, h] of places) {
    add(s, box(2, h, 2), podium, x, h / 2, 0.6)
    add(s, box(2.05, 0.12, 2.05), top, x, h + 0.04, 0.6)
  }
  keep(g, s)
  places.forEach(([x, h, n], i) => {
    const fig = statue({ suit: ['#c0c6d0', '#ffcf3a', '#cd7f45'][i], skin: ['#c0c6d0', '#ffcf3a', '#cd7f45'][i], hair: ['#9aa1ad', '#e0a800', '#a8602f'][i], metal: true }, (n) => {
      if (n.ArmR1) n.ArmR1.rotation.set(-2.7, 0, 0.2)
      if (n.ArmL1 && i === 0) n.ArmL1.rotation.set(-0.4, 0, 0.6)
    })
    fig.position.set(x, h + 0.1, 0.6)
    keep(g, fig)
    const num = textSprite(64, 64, 0.8, (ctx) => outlined(ctx, n, 32, 34, 50, '#ffffff', '#13306b', 8))
    num.position.set(x, h * 0.5, 1.65)
    g.add(num)
  })
  // Coin emblem floating above.
  const emblem = new Group()
  emblem.position.set(4.4, 9.2, -2.2)
  const hex = new Mesh(new CylinderGeometry(1.2, 1.2, 0.4, 6), mat('#ffc22e', { metalness: 0.8, roughness: 0.25, emissive: '#7a5200', emissiveIntensity: 0.4 }))
  hex.rotation.x = Math.PI / 2
  const hole = new Mesh(new CylinderGeometry(0.55, 0.55, 0.42, 6), mat('#14275a'))
  hole.rotation.x = Math.PI / 2
  emblem.add(hex, hole)
  g.add(emblem)
  decor.spinners.push({ obj: emblem, speed: 1.2 })
  const t = boardTexture('TOP EARNERS', '$', 1024, 532, 2)
  const screen = new Mesh(new PlaneGeometry(10, 5.2), new MeshBasicMaterial({ map: t.tex, fog: false }))
  screen.position.set(0, 4.8, -1.94)
  keep(g, screen)
  solidBox(5.3, 4, 0.4, b.x - Math.sin(b.yaw) * 2.2, 4, b.z - Math.cos(b.yaw) * 2.2, b.yaw)
  solidBox(3.5, 0.7, 1.1, b.x + Math.sin(b.yaw) * 0.6, 0.7, b.z + Math.cos(b.yaw) * 0.6, b.yaw)
  return t
}

// --- Free reward chest --------------------------------------------------------------------------
function chest(root, decor) {
  const g = group(CHEST_POS.x, 0, CHEST_POS.z, -0.6)
  root.add(g)
  const s = new Group()
  add(s, cyl(3.2, 3.4, 0.5, 32), mat('#1ea7a8', { roughness: 0.4 }), 0, 0.25, 0)
  add(s, cyl(2.7, 2.7, 0.08, 32), mat('#7ff0e6', { roughness: 0.3, emissive: '#1fb7b0', emissiveIntensity: 0.5 }), 0, 0.52, 0)
  const rim = add(s, new TorusGeometry(3.3, 0.12, 8, 48), mat('#ffc22e', { metalness: 0.8, roughness: 0.3 }), 0, 0.5, 0)
  rim.rotation.x = Math.PI / 2
  const wood = new MeshStandardMaterial({ map: stripes('#f39a1e', '#ffbd3a', 6, 128, 64), roughness: 0.6 })
  const band = mat('#2a6fd8', { roughness: 0.4, metalness: 0.3 })
  add(s, box(2.6, 1.4, 1.7), wood, 0, 1.25, 0)
  for (const x of [-1.05, 1.05]) add(s, box(0.22, 1.45, 1.75), band, x, 1.25, 0)
  add(s, box(2.65, 0.18, 1.75), band, 0, 0.62, 0)
  keep(g, s)
  // Lid on a hinge at the back.
  const hinge = new Group()
  hinge.position.set(0, 1.95, -0.85)
  g.add(hinge)
  const lidGeo = new CylinderGeometry(0.85, 0.85, 2.6, 18, 1, false, 0, Math.PI)
  const lid = add(hinge, lidGeo, wood, 0, 0, 0.85, 0, 0, Math.PI / 2)
  lid.rotation.set(0, 0, Math.PI / 2)
  lid.castShadow = true
  for (const x of [-1.05, 1.05]) {
    const b2 = add(hinge, new CylinderGeometry(0.88, 0.88, 0.24, 18, 1, false, 0, Math.PI), band, x, 0, 0.85)
    b2.rotation.set(0, 0, Math.PI / 2)
  }
  add(hinge, box(0.4, 0.5, 0.12), mat('#ffd447', { metalness: 0.8, roughness: 0.3 }), 0, -0.05, 1.73)
  // Glow inside.
  const inner = new Mesh(new PlaneGeometry(2.4, 1.5), new MeshBasicMaterial({ color: '#ffe58a', transparent: true, opacity: 0.9, blending: AdditiveBlending, depthWrite: false }))
  inner.rotation.x = -Math.PI / 2
  inner.position.y = 1.97
  g.add(inner)
  const shaft = beam('#ffe07a', 1.7, 1.3, 9)
  shaft.position.y = 1.9
  g.add(shaft)
  const ring = groundGlow('#ffd84a', 4.2, 'ring', 0.9)
  g.add(ring)
  const title = textSprite(512, 112, 1.3, (ctx, w, h) => outlined(ctx, 'FREE REWARD', w / 2, h / 2, 76, rainbow(ctx, 40, w - 40), '#1a1440', 14))
  title.position.set(0, 4.4, 0)
  g.add(title)
  const timer = textSprite(256, 72, 0.65, () => {})
  timer.position.set(0, 3.6, 0)
  g.add(timer)
  solidBox(1.35, 1.4, 0.9, CHEST_POS.x, 1.4, CHEST_POS.z, -0.6)
  solidBox(2.4, 0.25, 2.4, CHEST_POS.x, 0.25, CHEST_POS.z, -0.6)
  return { group: g, hinge, inner, shaft, ring, title, timer, x: CHEST_POS.x, z: CHEST_POS.z }
}

// --- Prize wheel -----------------------------------------------------------------------------------
function wheelTexture() {
  return canvasTexture(512, 512, (ctx, w) => {
    const c = w / 2
    const n = WHEEL.prizes.length
    WHEEL.prizes.forEach((p, i) => {
      const a0 = (i / n) * TAU - Math.PI / 2 - Math.PI / n
      const a1 = a0 + TAU / n
      ctx.fillStyle = p.color
      ctx.beginPath()
      ctx.moveTo(c, c)
      ctx.arc(c, c, c - 6, a0, a1)
      ctx.closePath()
      ctx.fill()
      ctx.strokeStyle = '#ffffff'
      ctx.lineWidth = 5
      ctx.stroke()
      ctx.save()
      ctx.translate(c, c)
      ctx.rotate((a0 + a1) / 2)
      outlined(ctx, p.label, c * 0.62, 0, fitPx(ctx, p.label, 40, c * 0.55), '#ffffff', '#1a1440', 7)
      ctx.restore()
    })
    const g = ctx.createRadialGradient(c, c, 0, c, c, 60)
    g.addColorStop(0, '#fff3b0')
    g.addColorStop(1, '#f2a81d')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(c, c, 52, 0, TAU)
    ctx.fill()
    ctx.lineWidth = 8
    ctx.strokeStyle = '#ffffff'
    ctx.stroke()
    outlined(ctx, 'SPIN', c, c + 2, 30, '#ffffff', '#9a4b00', 7)
  })
}

function wheel(root, lights, decor) {
  const W = WHEEL_POS
  const g = group(W.x, 0, W.z, W.yaw)
  root.add(g)
  const s = new Group()
  add(s, cyl(2.6, 2.8, 0.45, 28), mat('#2bb3c8', { roughness: 0.4 }), 0, 0.22, 0)
  add(s, box(3.4, 0.5, 1.4), mat('#1a6fb0'), 0, 0.6, 0)
  for (const sx of [-1, 1]) {
    const leg = add(s, box(0.35, 3.8, 0.45), mat('#ffffff', { roughness: 0.4 }), sx * 0.9, 2.5, -0.35)
    leg.rotation.z = sx * 0.22
  }
  add(s, cyl(0.25, 0.25, 0.8, 12), mat('#c9d1da', { metalness: 0.8, roughness: 0.3 }), 0, 4.2, -0.1, 0, Math.PI / 2)
  keep(g, s)
  const discPivot = new Group()
  discPivot.position.set(0, 4.2, 0.3)
  g.add(discPivot)
  const face = new Mesh(new CylinderGeometry(2.3, 2.3, 0.3, 48), [mat('#ffffff'), new MeshStandardMaterial({ map: wheelTexture(), roughness: 0.5 }), mat('#ffffff')])
  face.rotation.x = Math.PI / 2
  face.rotation.y = Math.PI / 2
  discPivot.add(face)
  const rim = new Mesh(new TorusGeometry(2.35, 0.16, 10, 48), mat('#ffc22e', { metalness: 0.8, roughness: 0.25 }))
  g.add(rim)
  rim.position.copy(discPivot.position)
  // Bulbs around the rim (world positions into the fairy lights).
  const c = Math.cos(W.yaw)
  const sn = Math.sin(W.yaw)
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * TAU
    const lx = Math.cos(a) * 2.35
    const ly = 4.2 + Math.sin(a) * 2.35
    const lz = 0.5
    lights.add(W.x + lx * c + lz * sn, ly, W.z - lx * sn + lz * c, i % 2 ? '#ffe14d' : '#ffffff', i * 0.6)
  }
  // Pointer at the top.
  const ptr = new Mesh(new ConeGeometry(0.32, 0.8, 3), mat('#e8362e', { roughness: 0.4 }))
  ptr.position.set(0, 6.75, 0.55)
  ptr.rotation.z = Math.PI
  g.add(ptr)
  const ring = groundGlow('#5fffe0', 3.2, 'ring', 0.7)
  ring.position.z = 2.4
  g.add(ring)
  const title = textSprite(512, 112, 1.0, (ctx, w, h) => outlined(ctx, 'LUCKY SPIN', w / 2, h / 2, 70, rainbow(ctx, 60, w - 60), '#1a1440', 12))
  title.position.set(0, 7.6, 0)
  g.add(title)
  solidBox(1.6, 3.3, 0.6, W.x, 3.3, W.z, W.yaw)
  solidBox(2.2, 0.25, 2.2, W.x, 0.25, W.z, W.yaw)
  return { disc: face, pivot: discPivot, ring, x: W.x + sn * 2.4, z: W.z + c * 2.4 }
}

// --- Tool pedestals -----------------------------------------------------------------------------------
function pedestal(root, p, decor) {
  const tool = TOOLS.find((t) => t.id === p.id)
  const g = group(p.x, 0, p.z)
  root.add(g)
  const s = new Group()
  add(s, cyl(1.25, 1.4, 0.5, 28), mat('#f4f8ff', { roughness: 0.4 }), 0, 0.25, 0)
  add(s, cyl(1.0, 1.0, 0.08, 28), mat(p.ring, { emissive: p.ring, emissiveIntensity: 0.6, roughness: 0.3 }), 0, 0.53, 0)
  keep(g, s)
  const swirl = new Mesh(new TorusGeometry(1.15, 0.06, 6, 40), neon(p.ring, 3))
  swirl.rotation.x = -Math.PI / 2
  swirl.position.y = 0.52
  g.add(swirl)
  const model = itemModel(p.id, { baked: true })
  model.scale.setScalar(1.25)
  model.position.y = 2
  g.add(model)
  const lbl = textSprite(512, 150, 1.1, (ctx, w) => {
    outlined(ctx, tool.name.toUpperCase(), w / 2, 46, fitPx(ctx, tool.name.toUpperCase(), 64, w - 30), p.ring, '#0d1b3d', 12)
    outlined(ctx, tool.desc, w / 2, 112, fitPx(ctx, tool.desc, 36, w - 30, 600), '#ffffff', '#0d1b3d', 8, 600)
  })
  lbl.position.y = 3.6
  g.add(lbl)
  solidPole(1.3, 0.5, p.x, p.z)
  decor.spinners.push({ obj: model, speed: 0.9, bob: 0.15 })
  return { id: p.id, x: p.x, z: p.z, model, label: lbl, color: p.ring }
}

// --- Daily pool pads ------------------------------------------------------------------------------------
const volumeMat = () =>
  new ShaderMaterial({
    uniforms: { uTime: VIEW.time, uColor: { value: new Color('#ff9bf0') } },
    vertexShader: `varying float vY; void main(){ vY = position.y + 0.5; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform float uTime; uniform vec3 uColor; varying float vY;
      void main(){ float a = (1.0 - vY) * (0.28 + 0.06 * sin(uTime * 2.0 + vY * 6.0)); gl_FragColor = vec4(uColor * a, a); }`,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: AdditiveBlending,
  })

function dailyPad(root, p, idx) {
  const g = group(p.x, 0, p.z)
  root.add(g)
  add(g, box(5.6, 0.06, 5.6), mat('#f6d9f4', { emissive: '#e88be0', emissiveIntensity: 0.35, roughness: 0.4 }), 0, 0.03, 0)
  const vol = new Mesh(new BoxGeometryUnit(), volumeMat())
  vol.scale.set(5.6, 2.2, 5.6)
  vol.position.y = 1.1
  vol.renderOrder = 4
  g.add(vol)
  const frame = new Group()
  frame.position.z = 2.9
  g.add(frame)
  const purple = mat('#4a2a9c', { roughness: 0.4 })
  const pk = neon('#c77dff', 3)
  for (const s of [-1, 1]) {
    add(frame, box(0.3, 3, 0.3), purple, s * 2.8, 1.5, 0)
    add(frame, box(0.1, 2.8, 0.34), pk, s * 2.62, 1.5, 0)
    solidBox(0.15, 1.5, 0.15, p.x + s * 2.8, 1.5, p.z + 2.9)
  }
  add(frame, box(5.9, 0.4, 0.35), purple, 0, 3, 0)
  add(frame, box(5.5, 0.1, 0.37), pk, 0, 2.78, 0)
  const state = { status: 'STEP ON TO JOIN', count: '' }
  const sign = textSprite(512, 220, 1.7, (ctx, w) => {
    outlined(ctx, 'DAILY POOL', w / 2, 40, 48, '#ffd6ff', '#3a1470', 10)
    if (state.count) outlined(ctx, state.count, w / 2, 112, 70, '#ffffff', '#3a1470', 12)
    outlined(ctx, state.status, w / 2, 180, fitPx(ctx, state.status, 40, w - 30), '#ffffff', '#3a1470', 8)
  })
  sign.position.set(0, 3.9, 2.9)
  g.add(sign)
  return {
    index: idx,
    x: p.x,
    z: p.z,
    half: 2.8,
    set(next) {
      Object.assign(state, next)
      sign.repaint()
    },
  }
}
class BoxGeometryUnit extends CylinderGeometry {
  constructor() {
    super(0.7071, 0.7071, 1, 4, 1, true)
    this.rotateY(Math.PI / 4)
  }
}

// --- Winter decor ---------------------------------------------------------------------------------------
function trees(root, lights, spots) {
  const s = new Group()
  const green = mat('#1f6b3a', { roughness: 0.85, flatShading: true })
  const green2 = mat('#2a8a49', { roughness: 0.85, flatShading: true })
  const trunk = mat('#6b4426')
  const pot = mat('#b8462f', { roughness: 0.6 })
  const ornGeo = new IcosahedronGeometry(0.14, 1)
  const ornCount = spots.length * 22
  const orn = new InstancedMesh(ornGeo, new MeshStandardMaterial({ roughness: 0.25, metalness: 0.4 }), ornCount)
  const palette = ['#e8362e', '#ffd23f', '#2f8fe0', '#e85fd6', '#ffffff', '#ff8a1e'].map((c) => new Color(c))
  const m4 = new Matrix4()
  let oi = 0
  const r = rng(77)
  const starMat = neon('#ffd84a', 3)
  for (const [x, z, sc] of spots) {
    add(s, cyl(0.9, 0.75, 0.9, 10), pot, x, 0.45, z)
    add(s, cyl(0.85, 0.85, 0.12, 10), SNOW(), x, 0.93, z)
    add(s, cyl(0.22, 0.28, 1.2 * sc, 8), trunk, x, 1.2, z)
    const tiers = [
      [2.2, 2.4, 1.5],
      [1.7, 2.0, 2.7],
      [1.15, 1.6, 3.75],
    ]
    tiers.forEach(([rad, h, y], ti) => {
      add(s, new ConeGeometry(rad * sc, h * sc, 9), ti % 2 ? green2 : green, x, 0.9 + y * sc, z)
      const cap = add(s, new ConeGeometry(rad * sc * 0.55, h * sc * 0.4, 9), SNOW(), x, 0.9 + (y + h * 0.3) * sc, z)
      cap.rotation.y = 0.3
    })
    add(s, new OctahedronGeometry(0.35 * sc), starMat, x, 0.9 + 4.85 * sc, z)
    // Ornaments + a spiral of lights.
    for (let k = 0; k < 22; k++) {
      const t = r()
      const y = 1.4 + t * 3.4
      const rad = (2.2 - t * 1.9) * sc * 0.92
      const a = r() * TAU
      m4.makeTranslation(x + Math.cos(a) * rad, 0.9 + (y - 0.9) * sc, z + Math.sin(a) * rad)
      if (oi < ornCount) {
        orn.setMatrixAt(oi, m4)
        orn.setColorAt(oi, palette[oi % palette.length])
        oi++
      }
    }
    for (let k = 0; k < 26; k++) {
      const t = k / 26
      const a = t * TAU * 3.2
      const rad = (2.1 - t * 1.8) * sc
      lights.add(x + Math.cos(a) * rad, 0.9 + (1.2 + t * 3.4) * sc, z + Math.sin(a) * rad, ['#ff5252', '#ffe14d', '#59ff8f', '#59c8ff'][k % 4])
    }
    solidPole(0.9, 3, x, z)
  }
  orn.count = oi
  orn.castShadow = false
  root.add(orn)
  const baked = bake(freeze(s), true)
  baked.traverse((o) => {
    if (o.isMesh) o.receiveShadow = true
  })
  root.add(baked)
}

function decorations(root, lights) {
  const s = new Group()
  const r = rng(9)
  // Snowmen.
  const snow = SNOW()
  for (const [x, z, ry] of [[-31, 24, 0.8], [31, -14, -0.6], [16, 38, 3], [-18, -27, 0.4], [33, 36, -2.4], [-33, -18, 1.2]]) {
    for (const [rad, y] of [[0.9, 0.8], [0.65, 2.05], [0.45, 2.95]]) {
      const m = add(s, BALL, snow, x, y, z)
      m.scale.setScalar(rad)
    }
    const fx = Math.sin(ry)
    const fz = Math.cos(ry)
    const nose = add(s, NOSE, mat('#ff7a1a'), x + fx * 0.6, 2.95, z + fz * 0.6)
    nose.lookAt(x + fx * 2, 2.95, z + fz * 2)
    for (const side of [-1, 1]) add(s, BALL, mat('#111'), x + fx * 0.4 + fz * side * 0.17, 3.08, z + fz * 0.4 - fx * side * 0.17).scale.setScalar(0.06)
    add(s, cyl(0.32, 0.32, 0.6, 12), mat('#1b1b22'), x, 3.55, z)
    add(s, cyl(0.5, 0.5, 0.06, 12), mat('#1b1b22'), x, 3.27, z)
    const scarf = add(s, new TorusGeometry(0.5, 0.13, 6, 16), mat('#e8362e'), x, 2.5, z)
    scarf.rotation.x = Math.PI / 2
    solidPole(0.9, 3, x, z)
  }
  // Gift piles.
  const giftCols = ['#e8362e', '#2f8fe0', '#27a86b', '#f6c431', '#e85fd6', '#ffffff']
  for (const [x, z] of [[-14, 24], [9, -4], [-9, 12], [19, 4], [-20, -14], [14, 27], [3, 18], [-4, -12], [25, 31], [-24, 33]]) {
    const n = 1 + Math.floor(r() * 3)
    for (let i = 0; i < n; i++) {
      const sz = 0.35 + r() * 0.3
      const gx = x + (r() - 0.5) * 0.9
      const gz = z + (r() - 0.5) * 0.9
      const ry = r() * 3
      const col = giftCols[Math.floor(r() * giftCols.length)]
      const rib = col === '#e8362e' ? '#ffd23f' : '#e8362e'
      add(s, box(sz, sz, sz), mat(col, { roughness: 0.5 }), gx, sz / 2, gz, ry)
      add(s, box(sz + 0.02, sz + 0.02, 0.08), mat(rib), gx, sz / 2, gz, ry)
      add(s, box(0.08, sz + 0.02, sz + 0.02), mat(rib), gx, sz / 2, gz, ry)
    }
  }
  // Lamp posts with banners around the plaza edge.
  const pole = mat('#1d2e5c', { roughness: 0.4, metalness: 0.4 })
  const lampLit = mat('#fff3c4', { emissive: '#ffd98a', emissiveIntensity: 1.6 })
  const banners = [new MeshStandardMaterial({ map: bannerTex('#2f8fe0', '#ffffff', 'SWIM'), side: DoubleSide }), new MeshStandardMaterial({ map: bannerTex('#ff8a3d', '#fff2a8', 'SCRUB'), side: DoubleSide }), new MeshStandardMaterial({ map: bannerTex('#27a86b', '#ffffff', 'SHINE'), side: DoubleSide })]
  const lampSpots = []
  for (const z of [-26, -8, 10, 28]) lampSpots.push([PLAZA.minX + 1.2, z], [PLAZA.maxX - 1.2, z])
  for (const x of [-16, 0, 16]) lampSpots.push([x, PLAZA.maxZ - 1.2])
  lampSpots.forEach(([x, z], i) => {
    add(s, cyl(0.14, 0.2, 6, 8), pole, x, 3, z)
    add(s, cyl(0.35, 0.35, 0.3, 8), pole, x, 0.15, z)
    const side = Math.abs(x) > 30
    const ox = side ? 0 : 0.55
    const oz = side ? 0.55 : 0
    add(s, box(0.5, 0.6, 0.5), lampLit, x, 6.2, z)
    add(s, cyl(0.38, 0.32, 0.18, 4), pole, x, 6.55, z, Math.PI / 4)
    add(s, BANNER, banners[i % banners.length], x + ox, 4.6, z + oz, side ? Math.PI / 2 : 0)
    add(s, BANNER, banners[(i + 1) % banners.length], x - ox, 4.6, z - oz, side ? Math.PI / 2 : 0)
    add(s, box(1.3, 0.08, 0.08), pole, x, 5.55, z, side ? Math.PI / 2 : 0)
    lights.add(x, 6.2, z, '#ffd98a', 0)
    solidPole(0.25, 6, x, z)
  })
  // Benches along the south edge.
  for (const x of [-26, -16, 16, 26]) {
    const bx = x
    const bz = PLAZA.maxZ - 0.5
    add(s, box(4.6, 0.3, 1.4), mat('#2747a3', { roughness: 0.4 }), bx, 0.8, bz)
    add(s, box(4.6, 1.4, 0.3), mat('#2747a3', { roughness: 0.4 }), bx, 1.5, bz + 0.65)
    add(s, box(4.7, 0.25, 0.4), mat('#f6c431'), bx, 2.25, bz + 0.65)
    for (const sx of [-2, 2]) add(s, box(0.3, 0.8, 1.2), mat('#cfd6e3', { metalness: 0.5 }), bx + sx, 0.4, bz)
    add(s, box(4.6, 0.2, 1.4), SNOW(), bx, 1.05, bz)
    solidBox(2.3, 0.6, 0.8, bx, 0.6, bz + 0.1)
  }
  // Snow drifts round the edges.
  for (let i = 0; i < 46; i++) {
    const side = i % 4
    let x
    let z
    if (side === 0) [x, z] = [PLAZA.minX + r() * 1.5, PLAZA.minZ + 2 + r() * (PLAZA.maxZ - PLAZA.minZ - 4)]
    else if (side === 1) [x, z] = [PLAZA.maxX - r() * 1.5, PLAZA.minZ + 2 + r() * (PLAZA.maxZ - PLAZA.minZ - 4)]
    else if (side === 2) [x, z] = [PLAZA.minX + r() * (PLAZA.maxX - PLAZA.minX), PLAZA.maxZ - r() * 1.5]
    else [x, z] = [PLAZA.minX + r() * (PLAZA.maxX - PLAZA.minX), PLAZA.maxZ + 1 + r() * 2]
    const d = add(s, LUMP, snow, x, 0, z, r() * 3)
    d.scale.set(1 + r() * 1.6, 0.25 + r() * 0.3, 0.8 + r() * 1.2)
  }
  const baked = bake(freeze(s), true)
  baked.traverse((o) => {
    if (o.isMesh) o.receiveShadow = true
  })
  root.add(baked)
}

function bannerTex(bg, fg, word) {
  return canvasTexture(64, 128, (ctx, w, h) => {
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = fg
    ctx.fillRect(0, 6, w, 4)
    ctx.fillRect(0, h - 10, w, 4)
    ctx.save()
    ctx.translate(w / 2, h / 2)
    ctx.rotate(-Math.PI / 2)
    outlined(ctx, word, 0, 0, 26, fg, null)
    ctx.restore()
  })
}

// --- Assemble ------------------------------------------------------------------------------------------
export function buildPlaza(scene, lights) {
  const root = new Group()
  root.name = 'plaza'
  scene.add(root)
  const decor = { spinners: [] }

  const stalls = STALLS.map((st) => stall(root, st, lights, decor))
  const boards = Object.fromEntries(BOARDS.map((b) => [b.id, board(root, b)]))
  boards.top = topBoard(root, decor)
  const reward = chest(root, decor)
  const prize = wheel(root, lights, decor)
  const pedestals = PEDESTALS.map((p) => pedestal(root, p, decor))
  const dailyPads = DAILY_PADS.map((p, i) => dailyPad(root, p, i))

  // Spawn ring.
  const spawn = groundGlow('#5dff8a', SPAWN_RING.r, 'ring', 0.95)
  spawn.position.set(SPAWN_RING.x, 0.04, SPAWN_RING.z)
  const spawnFill = groundGlow('#3fdc6c', SPAWN_RING.r, 'soft', 0.35)
  spawnFill.position.set(SPAWN_RING.x, 0.035, SPAWN_RING.z)
  root.add(spawn, spawnFill)

  trees(root, lights, [
    [-30, -27, 1],
    [30, -27, 1],
    [-21, 10, 0.8],
    [-31, 32, 1.1],
    [31, 14, 0.9],
    [21, -10, 0.8],
    [-17, 30, 0.85],
    [17, 31, 0.85],
    [-5, 37, 0.7],
    [5, 37, 0.7],
    [31, 38, 1],
    [-31, -1, 0.75],
    [-16, -24, 0.8],
    [16, -24, 0.8],
  ])
  decorations(root, lights)
  // Merge every static piece (world transforms kept) into one mesh per material.
  root.updateMatrixWorld(true)
  const all = new Group()
  root.add(all)
  for (const o of statics) all.attach(o)
  statics = []
  const merged = bake(all, true)
  merged.traverse((o) => {
    if (o.isMesh) o.receiveShadow = true
  })
  root.remove(all)
  root.add(freeze(merged))
  return { root, decor, stalls, boards, reward, prize, pedestals, dailyPads, spawn }
}

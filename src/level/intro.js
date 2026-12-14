// First-play intro cutscene, shown once to new players between the lobby launch
// and the tutorial job. It plays in the pool level's own backyard:
//   Phase 1 (night): friends arrive for a snowy pool party, the host waves
//     them in, everyone jumps in and swims, a beach ball knocks the snack
//     table's cups into the water, "we'll get it in the morning".
//   Phase 2 (morning): the pool is green and full of trash, the host calls the
//     pool cleaners, the crew truck is outside, the camera walks up its ramp
//     into the cargo bay, and the job starts right there.
// The level builds everything (yard, pool, trash, FX) and hands this module the
// pieces; main.js gives it the camera while `playing`. SKIP ends it at once.
import { BoxGeometry, CanvasTexture, ConeGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial, PlaneGeometry, SphereGeometry, SRGBColorSpace, Vector3 } from 'three'
import * as analytics from '../analytics.js'
import { INTRO_SKY, TIME_OF_DAY } from '../config.js'
import { makeAnimator } from '../avatar/animator.js'
import { person } from '../lobby/plaza.js'
import { santaHat } from '../lobby/npcs.js'
import { INTRO_LINES, POOL } from './data.js'
import { trashGeometry } from './models.js'
import './intro.css'

const WATER = POOL.water
const SWIM_Y = WATER - 0.22
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v)
const smooth = (t) => t * t * (3 - 2 * t)
const lerp = (a, b, t) => a + (b - a) * t
const PHASE1 = 26
const BLACK = 3
const PHASE2 = 24

// --- Characters --------------------------------------------------------------------------
const MAT = {}
const m = (c) => (MAT[c] ||= new MeshStandardMaterial({ color: c, roughness: 0.8 }))
// A simple drawn face (eyes + mouth) on the front of the head.
const FACES = {}
function face(model, kind = 'smile') {
  const neck = model.nodes?.Neck1
  if (!neck) return
  if (!FACES[kind]) {
    const c = document.createElement('canvas')
    c.width = c.height = 128
    const g = c.getContext('2d')
    g.fillStyle = '#141414'
    for (const x of [44, 84]) {
      g.beginPath()
      g.ellipse(x, 52, 8, 12, 0, 0, Math.PI * 2)
      g.fill()
    }
    g.strokeStyle = '#141414'
    g.lineWidth = 6
    g.lineCap = 'round'
    g.beginPath()
    if (kind === 'smile') g.arc(64, 70, 22, 0.25 * Math.PI, 0.75 * Math.PI)
    else (g.moveTo(48, 92), g.lineTo(80, 90))
    g.stroke()
    const t = new CanvasTexture(c)
    t.colorSpace = SRGBColorSpace
    FACES[kind] = new MeshStandardMaterial({ map: t, transparent: true, roughness: 0.9, depthWrite: false })
  }
  const f = new Mesh((FACES.geo ||= new PlaneGeometry(1.25, 1.25)), FACES[kind])
  f.position.set(0, 0.8, 0.81)
  neck.add(f)
}
function beanie(model, color) {
  const neck = model.nodes?.Neck1
  if (!neck) return
  const g = new Group()
  g.position.set(0, 1.5, -0.05)
  const band = new Mesh(new CylinderGeometry(0.9, 0.92, 0.75, 16), m(color))
  const top = new Mesh(new SphereGeometry(0.9, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), m(color))
  top.position.y = 0.37
  const fold = new Mesh(new CylinderGeometry(0.95, 0.95, 0.3, 16), m(color))
  fold.position.y = -0.25
  g.add(band, top, fold)
  neck.add(g)
}
function cap(model, color) {
  const neck = model.nodes?.Neck1
  if (!neck) return
  const g = new Group()
  g.position.set(0, 1.55, 0)
  const crown = new Mesh(new SphereGeometry(0.9, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), m(color))
  crown.scale.y = 0.75
  const brim = new Mesh(new BoxGeometry(1.5, 0.1, 1.0), m(color))
  brim.position.set(0, 0.02, 0.95)
  for (const s of [-1, 1]) {
    const ear = new Mesh(new ConeGeometry(0.3, 0.7, 4), m('#dadde3'))
    ear.position.set(s * 0.55, 0.75, -0.1)
    ear.rotation.z = -s * 0.3
    g.add(ear)
  }
  g.add(crown, brim)
  neck.add(g)
}

// The shared procedural character is slim (thin torso, arms hanging out at the
// shoulder pivots), which reads as a stick figure in close-up shots. Fill the
// cast out to a full blocky body: torso wide enough to meet the shoulders,
// thicker limbs, plus hands and shoes. Rig units; the model is scaled to metres.
const HAND = new BoxGeometry(1.04, 0.5, 1.04)
const SHOE = new BoxGeometry(1.2, 0.42, 1.4)
function bulk(model, look) {
  const n = model.nodes
  const scaleKids = (node, x, z) => node?.children.forEach((o) => o.isMesh && o.scale.set(x, 1, z))
  scaleKids(n.Spine1, 3.0 / 1.35, 1.25 / 0.68) // torso: 3.0 wide, flush with the arms at x = ±2
  for (const a of [n.ArmL1, n.ArmR1]) {
    scaleKids(a, 1.0 / 0.64, 1.0 / 0.64)
    const hand = new Mesh(HAND, m(look.skin || '#f2c79a'))
    hand.position.set(0, -2.18, -0.4)
    hand.castShadow = true
    a?.add(hand)
  }
  for (const l of [n.LegL1, n.LegR1]) {
    scaleKids(l, 1.18 / 0.66, 1.15 / 0.68) // legs meet in the middle
    const shoe = new Mesh(SHOE, m(look.shoes || '#2a2a33'))
    shoe.position.set(0, -2.22, 0.1)
    shoe.castShadow = true
    l?.add(shoe)
  }
}

// A keyframed cast member. keys: [t, x, z, mode, face?] — the mode says how the
// actor gets to that key: 'stand' (teleport/hold), 'walk', 'run', 'jump' (arc into
// the water) or 'swim'. gest: [t0, t1, name] arm gestures layered on top.
class Actor {
  constructor(parent, look, keys, gest = []) {
    this.g = new Group()
    this.tilt = new Group()
    this.g.add(this.tilt)
    this.model = person(look)
    this.tilt.add(this.model)
    this.model.traverse((o) => {
      if (o.isMesh) o.castShadow = true
    })
    face(this.model, look.face)
    if (look.pants) for (const leg of [this.model.nodes.LegL1, this.model.nodes.LegR1]) leg?.traverse((o) => o.isMesh && (o.material = m(look.pants)))
    bulk(this.model, look)
    if (look.hat === 'santa') santaHat(this.model)
    else if (look.hat === 'beanie') beanie(this.model, look.hatColor)
    else if (look.hat === 'cap') cap(this.model, look.hatColor)
    this.anim = makeAnimator(this.model)
    this.n = this.model.nodes
    this.keys = keys
    this.gest = gest
    this.facing = keys[0][4] ?? 0
    this.pos = new Vector3(keys[0][1], 0, keys[0][2])
    this.wet = false
    this.mode = 'stand'
    parent.add(this.g)
    // A phone the host holds to their ear (hidden unless the 'phone' gesture plays).
    this.phone = new Mesh(new BoxGeometry(0.75, 1.3, 0.2), m('#1b2a3a'))
    const screen = new Mesh(new BoxGeometry(0.62, 1.1, 0.05), new MeshStandardMaterial({ color: '#5fd3ff', emissive: '#3aa8d8', emissiveIntensity: 0.6 }))
    screen.position.z = 0.12
    this.phone.add(screen)
    this.phone.visible = false
    this.n.Neck1?.add(this.phone)
    this.phone.position.set(-0.95, 0.9, 0.25)
    this.phone.rotation.set(0, -1.2, 0.15)
  }

  // Where the script puts this actor at time t: { x, y, z, mode, face, moving }.
  sample(t, out) {
    const k = this.keys
    if (t <= k[0][0]) return Object.assign(out, { x: k[0][1], z: k[0][2], y: this.groundY(k[0][3]), mode: k[0][3], face: k[0][4], moving: false })
    for (let i = 0; i < k.length - 1; i++) {
      const a = k[i]
      const b = k[i + 1]
      if (t >= b[0]) continue
      const s = clamp01((t - a[0]) / (b[0] - a[0] || 1))
      const mode = b[3]
      if (mode === 'stand') return Object.assign(out, { x: a[1], z: a[2], y: this.groundY(a[3]), mode: a[3] === 'swim' || a[3] === 'jump' ? 'swim' : 'stand', face: a[4], moving: false })
      const e = mode === 'jump' ? s : mode === 'swim' ? smooth(s) : s
      const y0 = this.groundY(a[3])
      const y = mode === 'jump' ? lerp(y0, SWIM_Y, s) + 4 * 1.5 * s * (1 - s) : this.groundY(mode)
      return Object.assign(out, { x: lerp(a[1], b[1], e), z: lerp(a[2], b[2], e), y, mode, face: b[4], moving: true })
    }
    const l = k[k.length - 1]
    return Object.assign(out, { x: l[1], z: l[2], y: this.groundY(l[3]), mode: l[3] === 'jump' ? 'swim' : l[3], face: l[4], moving: false })
  }
  groundY(mode) {
    return mode === 'swim' || mode === 'jump' ? SWIM_Y : 0
  }

  update(t, dt, cb) {
    const s = this.sample(t, Actor._s)
    const dx = s.x - this.pos.x
    const dz = s.z - this.pos.z
    const dy = s.y - this.pos.y
    const dist = Math.hypot(dx, dz)
    const teleport = dist > 0.9 // cuts between shots move people instantly
    if (s.moving && dist > 0.002 && !teleport) this.facing = turnTo(this.facing, Math.atan2(dx, dz), dt * 10)
    else if (s.face !== undefined) this.facing = teleport ? s.face : turnTo(this.facing, s.face, dt * 6)
    if (teleport && s.face === undefined && s.moving) this.facing = Math.atan2(dx, dz)
    const speed = teleport || !(dt > 0) ? 0 : dist / dt
    const vy = teleport || !(dt > 0) ? 0 : dy / dt
    this.pos.set(s.x, s.y, s.z)
    this.g.position.copy(this.pos)
    this.g.rotation.y = this.facing
    // Splash on landing in the water, back to dry once out.
    const inWater = s.mode === 'swim' || (s.mode === 'jump' && s.y <= SWIM_Y + 0.05 && vy < 0)
    if (inWater && !this.wet && !teleport) cb.splash(s.x, WATER, s.z, 1.4)
    this.wet = inWater
    // Lie flat to swim.
    const lying = s.mode === 'swim' || (s.mode === 'jump' && vy < 0)
    this.tilt.rotation.x = lerp(this.tilt.rotation.x, lying ? Math.PI / 2 - 0.15 : 0, Math.min(1, dt * (lying ? 6 : 12)))
    const ground = s.mode !== 'jump'
    this.anim?.update(dt, { grounded: ground, speed: s.mode === 'swim' ? 0 : ground ? Math.min(speed, 8) : 0, verticalVelocity: vy, turn: 0 })
    this.mode = s.mode
    this.pose(t, s.mode)
  }

  // Arm/leg overrides after the animator (procedural rig: bones rest at identity).
  pose(t, mode) {
    const n = this.n
    if (!n.ArmR1) return
    if (mode === 'swim') {
      const r = t * 4.2
      n.ArmR1.rotation.set(-r, 0, 0)
      n.ArmL1.rotation.set(-r - Math.PI, 0, 0)
      n.LegL1?.rotation.set(Math.sin(t * 9) * 0.35, 0, 0)
      n.LegR1?.rotation.set(-Math.sin(t * 9) * 0.35, 0, 0)
    }
    let phone = false
    for (const [t0, t1, name] of this.gest) {
      if (t < t0 || t >= t1) continue
      const k = smooth(clamp01((t - t0) / 0.3)) // ease in
      if (name === 'wave') {
        n.ArmR1.rotation.set(0, 0, -k * (2.75 + Math.sin(t * 9) * 0.3))
      } else if (name === 'cheer') {
        const b = Math.sin(t * 7) * 0.15
        n.ArmR1.rotation.set(-0.3 * k, 0, -k * (2.5 + b))
        n.ArmL1.rotation.set(-0.3 * k, 0, k * (2.5 + b))
      } else if (name === 'hold') {
        n.ArmR1.rotation.set(-1.3 * k, 0, 0.35 * k)
        n.ArmL1.rotation.set(-1.3 * k, 0, -0.35 * k)
      } else if (name === 'throw') {
        const s = clamp01((t - t0) / (t1 - t0))
        n.ArmR1.rotation.set(lerp(-3.0, -1.0, smooth(s)), 0, 0)
      } else if (name === 'shrug') {
        n.ArmR1.rotation.set(-0.7 * k, 0, -0.55 * k)
        n.ArmL1.rotation.set(-0.7 * k, 0, 0.55 * k)
        n.Neck1?.rotation.set(0, 0, Math.sin(t * 2) * 0.08)
      } else if (name === 'phone') {
        phone = true
        n.ArmR1.rotation.set(-2.55 * k, 0, 0.55 * k)
        n.Neck1?.rotation.set(0, 0, -0.12 * k + Math.sin(t * 1.5) * 0.04)
      } else if (name === 'look') {
        n.Neck1?.rotation.set(0.35 * k, Math.sin(t * 0.9) * 0.4, 0)
      }
    }
    this.phone.visible = phone
  }

  handWorld(out) {
    // In front of the chest, at shoulder height (good enough for the ball).
    return out.set(this.pos.x + Math.sin(this.facing) * 0.55, this.pos.y + 1.55, this.pos.z + Math.cos(this.facing) * 0.55)
  }
}
Actor._s = {}
function turnTo(a, b, k) {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI
  if (d < -Math.PI) d += Math.PI * 2
  return a + d * Math.min(1, k)
}

// --- Props ----------------------------------------------------------------------------------
function partyTable(parent, x, z) {
  const g = new Group()
  g.position.set(x, 0, z)
  const wood = m('#6b3a2a')
  const top = new Mesh(new BoxGeometry(1.5, 0.1, 1.1), wood)
  top.position.y = 0.95
  const cloth = new Mesh(new BoxGeometry(1.35, 0.05, 0.95), m('#e0628f'))
  cloth.position.y = 1.02
  g.add(top, cloth)
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const leg = new Mesh(new BoxGeometry(0.1, 0.95, 0.1), wood)
    leg.position.set(sx * 0.62, 0.47, sz * 0.43)
    g.add(leg)
  }
  // Snacks: two gingerbread-ish plates and a teal box.
  for (const [sx, sz, c] of [[-0.35, -0.2, '#d9a95a'], [0.3, 0.15, '#cf9a4f'], [-0.2, 0.25, '#2ba3a8']]) {
    const s = new Mesh(new BoxGeometry(0.28, 0.12, 0.22), m(c))
    s.position.set(sx, 1.1, sz)
    s.rotation.y = sx * 2
    g.add(s)
  }
  g.traverse((o) => {
    if (o.isMesh) o.castShadow = o.receiveShadow = true
  })
  parent.add(g)
  return g
}
function beachBall() {
  const geo = new SphereGeometry(0.42, 16, 10)
  const cols = ['#e8333a', '#ffffff', '#2b7bff', '#ffffff', '#ffd23f', '#ffffff']
  const g = new Group()
  // Six gores as separate wedges (one material each, tiny).
  for (let i = 0; i < 6; i++) {
    const w = new Mesh(new SphereGeometry(0.42, 4, 10, (i / 6) * Math.PI * 2, Math.PI / 3), m(cols[i]))
    w.castShadow = true
    g.add(w)
  }
  geo.dispose()
  const capTop = new Mesh(new CylinderGeometry(0.1, 0.1, 0.04, 10), m('#ffffff'))
  capTop.position.y = 0.42
  g.add(capTop)
  return g
}

// --- The cutscene ---------------------------------------------------------------------------
export function createIntro({ root, camera, lighting, sfx, setTrack, OX, OZ, level }) {
  let playing = false
  let finish = null
  let t = 0 // time since start
  let phase = 0
  let group = null
  let cast = null
  let ball = null
  let cups = []
  let table = null
  let lifted = false // the morning fade-in has started
  const focus = new Vector3()
  const camP = new Vector3()
  const camL = new Vector3()
  const tmp = new Vector3()
  const ballPos = new Vector3()
  const lookS = new Vector3()

  // --- Overlay: subtitles, SKIP, fade ---
  const ov = document.createElement('div')
  ov.className = 'cs'
  ov.innerHTML = `<div class="cs-fade"><div class="cs-card"></div></div><div class="cs-sub"></div><button class="cs-skip" type="button">SKIP</button>`
  document.body.appendChild(ov)
  const subEl = ov.querySelector('.cs-sub')
  const fadeEl = ov.querySelector('.cs-fade')
  const cardEl = ov.querySelector('.cs-card')
  const skipBtn = ov.querySelector('.cs-skip')
  skipBtn.addEventListener('pointerdown', (e) => e.stopPropagation())
  skipBtn.addEventListener('click', (e) => {
    e.stopPropagation()
    if (!playing) return
    sfx.click?.()
    analytics.design('Intro:Skipped')
    stop()
  })
  let subText = ''
  const subtitle = (s) => {
    if (s === subText) return
    subText = s
    subEl.textContent = s
    subEl.classList.toggle('on', !!s)
  }
  let fadeOn = null
  const fade = (on, card = '') => {
    if (fadeOn === on && cardEl.textContent === card) return
    fadeOn = on
    cardEl.textContent = card
    fadeEl.classList.toggle('on', on)
  }

  // --- Cast + props (built per play, removed after) ---
  function setup() {
    group = new Group()
    root.add(group)
    const host = new Actor(
      group,
      { suit: '#2e55b8', hair: '#1d3fd8', skin: '#f2c79a', pants: '#16161c' },
      [
        // Phase 1 (night).
        [0, 1.4, 4.6, 'stand', Math.PI],
        [7.2, 1.4, 4.6, 'stand', Math.PI],
        [8.3, 1.1, 6.3, 'run'],
        [9.2, 0.9, 9.0, 'jump'],
        [16.5, 2.6, 11.5, 'swim'],
        [17, 2.1, 5.0, 'stand', 1.9],
        [21.2, 2.1, 5.0, 'stand', 1.9],
        [21.2, 1.4, 5.7, 'stand', Math.PI],
        [PHASE1, 1.4, 5.7, 'stand', Math.PI],
      ],
      [
        [3.6, 7.2, 'wave'],
        [17, 18.5, 'hold'],
        [18.5, 19.0, 'throw'],
        [22.0, PHASE1, 'shrug'],
      ],
    )
    const friend = new Actor(
      group,
      { suit: '#3557d6', hair: '#141414', skin: '#f5d6b8', hat: 'beanie', hatColor: '#d94a1f', pants: '#232129' },
      [
        [0, -1.2, 0.2, 'stand', 0],
        [3.6, -0.6, 4.3, 'walk'],
        [7.6, -0.6, 4.3, 'stand'],
        [8.6, -0.9, 6.3, 'run'],
        [9.6, -1.7, 9.0, 'jump'],
        [16.5, -3.6, 12.6, 'swim'],
        [17, 0.9, 6.1, 'stand', 2.0],
        [21.2, 0.9, 6.1, 'stand', 2.0],
        [21.2, 2.7, 6.1, 'stand', Math.PI - 0.3],
        [PHASE1, 2.7, 6.1, 'stand', Math.PI - 0.3],
      ],
      [
        [4.0, 7.4, 'cheer'],
        [17.2, 21, 'cheer'],
      ],
    )
    const white = new Actor(
      group,
      { suit: '#eceff4', hair: '#ffffff', skin: '#f2c79a', hat: 'cap', hatColor: '#c9ced6', face: 'flat', pants: '#dfe3ea' },
      [
        [0, -3.4, 0.6, 'stand', 0.3],
        [4.2, -4.4, 5.0, 'walk'],
        [8.6, -4.6, 6.3, 'run'],
        [9.9, -5.2, 9.0, 'jump'],
        [16.5, -6.4, 12.8, 'swim'],
        [PHASE1, -5.4, 12.2, 'swim'],
      ],
    )
    const purple = new Actor(
      group,
      { suit: '#8f72d8', hair: '#1b1b1b', skin: '#8d5a3b', hat: 'santa', face: 'flat', pants: '#24346e' },
      [
        [0, 6.6, 1.6, 'stand', -0.8],
        [4.4, 5.6, 5.5, 'walk'],
        [8.9, 5.6, 6.3, 'run'],
        [10.3, 5.8, 9.0, 'jump'],
        [16.5, 6.3, 12.4, 'swim'],
        [PHASE1, 5.0, 13.1, 'swim'],
      ],
    )
    const orange = new Actor(
      group,
      { suit: '#f08a3a', hair: '#e0b050', skin: '#f2c79a', hat: 'santa', pants: '#2b48a8' },
      [
        [0, -6.8, 2.8, 'stand', 0.4],
        [5.0, -7.0, 5.9, 'walk'],
        [9.3, -7.0, 6.3, 'run'],
        [10.7, -7.2, 9.0, 'jump'],
        [16.5, -1.2, 13.8, 'swim'],
        [PHASE1, 0.6, 13.4, 'swim'],
      ],
    )
    // Morning: the host alone, out of the back door to the pool, then on the phone.
    const morningHost = new Actor(
      group,
      { suit: '#2e55b8', hair: '#1d3fd8', skin: '#f2c79a', pants: '#16161c' },
      [
        [0, 0.3, -2.4, 'stand', 0],
        [1.0, 0.3, -2.4, 'stand', 0],
        [5.0, 0.9, 5.4, 'walk'],
        [8.1, 0.9, 5.4, 'stand', 0],
        [8.1, 0.9, 5.4, 'stand', Math.PI],
        [PHASE2, 0.9, 5.4, 'stand', Math.PI],
      ],
      [
        [5.2, 8.1, 'look'],
        [8.4, PHASE2, 'phone'],
      ],
    )
    morningHost.g.visible = false
    cast = { host, friend, white, purple, orange, morningHost, night: [host, friend, white, purple, orange] }
    // Party props.
    table = partyTable(group, 4.3, 4.6)
    ball = { mesh: beachBall(), state: 'held', t: 0, from: new Vector3(), to: new Vector3(), h: 1 }
    group.add(ball.mesh)
    const cupGeo = trashGeometry('cup')
    const cupMat = new MeshStandardMaterial({ vertexColors: true, roughness: 0.55, flatShading: true })
    cups = []
    const onTable = [[-0.45, 0.05], [0.0, -0.3], [0.4, -0.05], [0.15, 0.35]]
    for (const [dx, dz] of onTable) {
      const c = new Mesh(cupGeo, cupMat)
      c.castShadow = true
      c.position.set(table.position.x + dx, 1.17, table.position.z + dz)
      c.rotation.set(0, Math.random() * 6, Math.PI / 2) // standing up
      c.scale.setScalar(0.6)
      group.add(c)
      cups.push({ mesh: c, state: 'table', from: new Vector3(), to: new Vector3(4.6 + dx * 4 - 1.5, WATER, 9.0 + dz * 3 + Math.random()), t: 0, ph: Math.random() * 6 })
    }
    for (const [x, z] of [[-2.5, 10.5], [3.8, 12.5], [-6.0, 14.2]]) {
      const c = new Mesh(cupGeo, cupMat)
      c.position.set(x, WATER, z)
      group.add(c)
      cups.push({ mesh: c, state: 'float', from: new Vector3(), to: new Vector3(x, WATER, z), t: 0, ph: Math.random() * 6 })
    }
  }

  function teardown() {
    if (!group) return
    root.remove(group)
    group.traverse((o) => {
      if (o.isMesh) o.geometry?.dispose?.()
    })
    group = null
    cast = null
    cups = []
    ball = null
  }

  // --- Phases ---
  function enterNight() {
    phase = 1
    lighting.setMoods({ day: INTRO_SKY.morning, night: INTRO_SKY.night })
    lighting.setNight(true)
    level.introWater(1) // party-clear water, no trash yet
  }
  function enterMorning() {
    phase = 2
    lighting.setNight(false)
    level.introWater(0) // murky, the full trash load
    for (const a of cast.night) a.g.visible = false
    for (const c of cups) c.mesh.visible = false
    ball.mesh.visible = false
    table.visible = false // tidied away overnight
    cast.morningHost.g.visible = true
  }

  function play(done) {
    finish = done
    setup()
    t = 0
    phase = 0
    lifted = false
    playing = true
    document.body.classList.add('in-cutscene')
    ov.classList.add('on')
    fadeOn = null
    fade(true)
    subtitle('')
    enterNight()
    setTrack('pool')
    setTimeout(() => playing && t < 1 && fade(false), 150)
  }

  function stop() {
    if (!playing) return
    playing = false
    subtitle('')
    fade(true)
    // Let the black land before handing over (no visible pop of the world swap).
    setTimeout(() => {
      teardown()
      lighting.setMoods(TIME_OF_DAY)
      lighting.setNight(false)
      document.body.classList.remove('in-cutscene')
      ov.classList.remove('on')
      fade(false)
      const f = finish
      finish = null
      f?.()
    }, 450)
  }

  // --- Camera helpers ---
  const P = (x, y, z) => camP.set(x, y, z)
  const L = (x, y, z) => camL.set(x, y, z)
  function dolly(s, a, b, la, lb) {
    const e = smooth(clamp01(s))
    P(lerp(a[0], b[0], e), lerp(a[1], b[1], e), lerp(a[2], b[2], e))
    L(lerp(la[0], lb[0], e), lerp(la[1], lb[1], e), lerp(la[2], lb[2], e))
  }
  const span = (x, a, b) => (x - a) / (b - a)

  // --- Ball + cups ---
  function updateBall(lt, dt) {
    const host = cast.host
    if (lt < 17) {
      ball.mesh.visible = false
      return
    }
    ball.mesh.visible = true
    if (lt < 18.75) {
      host.handWorld(ballPos)
      ballPos.y += lt < 18.5 ? 0.25 : 0.9
      ball.state = 'held'
    } else if (lt < 19.45) {
      if (ball.state === 'held') {
        ball.state = 'fly1'
        ball.from.copy(ballPos)
        sfx.whoosh?.()
      }
      const s = span(lt, 18.75, 19.45)
      ballPos.set(lerp(ball.from.x, 4.3, s), lerp(ball.from.y, 1.45, s) + 4 * 1.2 * s * (1 - s), lerp(ball.from.z, 4.6, s))
    } else if (lt < 20.5) {
      if (ball.state === 'fly1') {
        ball.state = 'fly2'
        sfx.squeak?.()
        for (const c of cups) if (c.state === 'table') {
          c.state = 'fly'
          c.t = 0
          c.from.copy(c.mesh.position)
        }
      }
      const s = span(lt, 19.45, 20.5)
      ballPos.set(lerp(4.3, 3.0, s), lerp(1.45, WATER + 0.3, s) + 4 * 1.4 * s * (1 - s), lerp(4.6, 9.6, s))
    } else {
      if (ball.state === 'fly2') {
        ball.state = 'float'
        level.introSplash(3.0, WATER, 9.6, 1.2)
        sfx.splash?.(1)
      }
      ballPos.set(3.0 + Math.sin(lt * 0.4) * 0.3, WATER + 0.3 + Math.sin(lt * 1.8) * 0.04, 9.6 + (lt - 20.5) * 0.15)
    }
    ball.mesh.position.copy(ballPos)
    ball.mesh.rotation.x += dt * (ball.state === 'float' ? 0.3 : 6)
    ball.mesh.rotation.z += dt * (ball.state === 'float' ? 0.2 : 4)
  }
  function updateCups(lt, dt) {
    for (const c of cups) {
      const mesh = c.mesh
      if (c.state === 'fly') {
        c.t += dt / 0.85
        const s = Math.min(1, c.t)
        mesh.position.set(lerp(c.from.x, c.to.x, s), lerp(c.from.y, c.to.y, s) + 4 * 1.1 * s * (1 - s), lerp(c.from.z, c.to.z, s))
        mesh.rotation.x += dt * 9
        mesh.rotation.y += dt * 5
        if (s >= 1) {
          c.state = 'float'
          level.introSplash(c.to.x, WATER, c.to.z, 0.5)
        }
      } else if (c.state === 'float') {
        mesh.position.y = WATER + 0.03 + Math.sin(lt * 1.6 + c.ph) * 0.04
        mesh.rotation.set(Math.sin(lt + c.ph) * 0.1, mesh.rotation.y + dt * 0.2, Math.cos(lt * 1.3 + c.ph) * 0.1)
      }
    }
  }

  // --- Per frame ---
  function update(dt, elapsed) {
    if (!playing) return
    t += dt
    let lt = t
    let sub = ''
    if (t < PHASE1) {
      // ---------------- Phase 1: the party ----------------
      for (const a of cast.night) a.update(lt, dt, { splash: level.introSplash })
      updateBall(lt, dt)
      updateCups(lt, dt)
      if (lt < 3.6) dolly(span(lt, 0, 3.6), [-3.4, 1.8, -0.9], [-2.4, 1.9, 0.3], [0.5, 1.0, 8], [0.8, 1.1, 8])
      else if (lt < 7.4) dolly(span(lt, 3.6, 7.4), [1.75, 1.95, 1.2], [1.6, 1.85, 2.3], [1.4, 1.75, 4.6], [1.4, 1.7, 4.6])
      else if (lt < 12) dolly(span(lt, 7.4, 12), [-12.5, 7.8, -1.0], [-10.5, 6.6, 1.2], [0, 0, 9.5], [0, -0.2, 10.5])
      else if (lt < 17) dolly(span(lt, 12, 17), [7.6, 0.9, 7.4], [5.6, 0.8, 8.4], [-1, -0.3, 12.5], [-2, -0.3, 12.8])
      else if (lt < 18.75) dolly(span(lt, 17, 18.75), [6.2, 1.7, 2.6], [6.0, 1.75, 2.9], [2.0, 1.5, 5.0], [2.2, 1.6, 5.0])
      else if (lt < 21.2) {
        P(6.0, 1.75, 2.9)
        lookS.lerp(ballPos, Math.min(1, dt * 6))
        camL.copy(lookS)
      } else dolly(span(lt, 21.2, PHASE1), [1.6, 1.9, 2.4], [1.55, 1.85, 3.0], [1.6, 1.7, 5.7], [1.6, 1.68, 5.7])
      if (lt < 18.75) lookS.set(2.0, 1.5, 5.0)
      if (lt > 3.9 && lt < 7.2) sub = INTRO_LINES.welcome
      else if (lt > 17.3 && lt < 19.8) sub = INTRO_LINES.headsUp
      else if (lt > 21.8 && lt < PHASE1 - 0.6) sub = INTRO_LINES.later
      if (lt > PHASE1 - 0.6) fade(true)
      // Party splashes now and then while they swim.
      if (lt > 10 && lt < 17 && Math.random() < dt * 3) {
        const a = cast.night[(Math.random() * 5) | 0]
        if (a.mode === 'swim') level.introSplash(a.pos.x + Math.sin(a.facing) * 1.6, WATER, a.pos.z + Math.cos(a.facing) * 1.6, 0.35)
      }
    } else if (t < PHASE1 + BLACK) {
      // ---------------- Black card ----------------
      if (phase === 1) enterMorning()
      fade(true, INTRO_LINES.morning)
      dolly(0, [-8.5, 7.2, 1.0], [-8.5, 7.2, 1.0], [0, -0.3, 12], [0, -0.3, 12])
    } else {
      // ---------------- Phase 2: the morning after ----------------
      lt = t - PHASE1 - BLACK
      if (phase === 1) enterMorning()
      if (!lifted) {
        lifted = true
        fade(false, INTRO_LINES.morning)
      }
      cast.morningHost.update(lt, dt, { splash: level.introSplash })
      if (lt < 4.8) dolly(span(lt, 0, 4.8), [-8.5, 7.2, 1.0], [-3.0, 6.4, 2.6], [0, -0.3, 12], [1, -0.3, 11.5])
      else if (lt < 8.1) dolly(span(lt, 4.8, 8.1), [-0.6, 2.7, 1.4], [-0.1, 2.5, 2.9], [1.4, 0.4, 10], [1.4, 0.3, 10.5])
      else if (lt < 15.9) dolly(span(lt, 8.1, 15.9), [0.95, 1.95, 2.3], [0.92, 1.9, 2.9], [0.9, 1.78, 5.4], [0.9, 1.75, 5.4])
      else if (lt < 19.6) dolly(span(lt, 15.9, 19.6), [11, 3.4, -42], [9.5, 2.9, -30.5], [0, 1.9, -37], [0, 1.9, -33.5])
      else dolly(span(lt, 19.6, PHASE2 - 0.3), [0, 2.4, -20.5], [0, 2.55, -34.6], [0, 2.3, -40], [0, 2.4, -42])
      if (lt > 15.9 && lt - dt <= 15.9) sfx.engine?.()
      if (lt > 19.8 && lt - dt <= 19.8) sfx.door?.()
      if (lt > 5.6 && lt < 8.1) sub = INTRO_LINES.help
      else if (lt > 8.8 && lt < 12.1) sub = INTRO_LINES.call1
      else if (lt > 12.3 && lt < 15.8) sub = INTRO_LINES.call2
      if (lt > PHASE2 - 0.7) fade(true)
      if (lt >= PHASE2) {
        subtitle('')
        stop()
        return
      }
    }
    subtitle(sub)
    // Camera (level-local -> world).
    camera.position.set(camP.x + OX, camP.y, camP.z + OZ)
    tmp.set(camL.x + OX, camL.y, camL.z + OZ)
    camera.lookAt(tmp)
    focus.set(camL.x + OX, 0, camL.z + OZ)
    level.introTick(dt, elapsed, phase === 2)
  }

  return {
    play,
    update,
    skip: stop,
    seek: (s) => (t = s), // dev: jump the timeline
    get time() {
      return t
    },
    focus,
    get playing() {
      return playing
    },
  }
}

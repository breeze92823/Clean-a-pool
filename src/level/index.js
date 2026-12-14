// The pool level. The truck pulls up, you hop out of its cargo bay and clean
// the backyard pool in three stages:
//   1. Trash   - skim the floating litter with the net (hold to scoop, the net
//                fills up), empty it into the wheelie bin (hold E) for Coins.
//   2. Drain   - open the drain valve in the pump shed; the water runs out.
//   3. Scrub   - climb in and scrub every algae section with the sponge; it
//                gets dirty, so rinse it in the bucket (hold E), which you can
//                carry around (hold F). Rented/owned spray tools clean at range.
// Then the pool refills with sparkling water and the job pays out. New players
// get a step-by-step tutorial (arrows, highlights, prompts) on their first job.
// Everything is built once, lives far from the plaza (OFFSET) and is reused.
import * as bloxity from '../bloxity.js'
import * as analytics from '../analytics.js'
import { CanvasTexture, CircleGeometry, Color, Euler, Group, Mesh, MeshStandardMaterial, Quaternion, SRGBColorSpace, Vector3 } from 'three'
import { bake } from '../bake.js'
import { isLocked } from '../input.js'
import { lockMode, setMode } from '../modes.js'
import { addFixed, RAPIER, world } from '../physics.js'
import { player, resetPlayer } from '../player.js'
import { getPitch, syncYawToPlayer } from '../camera.js'
import { COARSE_POINTER, PHYSICS, TIME_OF_DAY } from '../config.js'
import { label } from '../propkit.js'
import { ambience, hum, loop as soundLoop, scrubSound, toolScrub, setPoolIntensity, setSpace, setTrack, sfx } from '../lobby/audio.js'
import { itemModel, thumbnail } from '../lobby/items.js'
import { rng } from '../lobby/kit.js'
import { contractById, CONTRACTS, COSMETICS, LOCATIONS, TOOLS } from '../lobby/data.js'
import { createSnow, Particles, Shockwaves, TEX } from '../lobby/fx.js'
import { fmt } from '../lobby/hud.js'
import * as S from '../lobby/state.js'
import { plazaMoods } from '../lobby/district.js'
import { createHazards } from './hazards.js'
import {
  BIN, BRUSH, BUCKET, FOAM, ROBOT, SCRUBBERS, BUCKET_RINSES, DRAIN_TIME, ITEM_COINS, MURAL_COINS, NET_BASE, NET_PER_LEVEL, OFFSET, PAR_TIME, POOL, REACH, REFILL_TIME, RENTALS,
  SCRUB_TEXEL, SECTION_COINS, SHED, setPoolShape, SPAWN, SPONGE_CAPACITY, SPONGE_SOAK, STAIN_COINS, STEPS, STREAK, STREAK_GAP, TAP, TREASURES, TUT_SCRUB, VARIANTS, variantFor,
} from './data.js'
import { buildTap, createLeaves, createTreasures, treasureModel } from './extras.js'
import { createGuide } from './guide.js'
import { createLevelHud } from './hud.js'
import { buildGround, buildSnow, buildShed, buildTruck, TRUCK_PAINT, FENCE_SEGS, gadgetModel, makeBin, makeBucket, pedestal, SHED_SNOW } from './models.js'
import { buildScenery, sceneFor, setGround } from './scenery.js'
import { createPool, MURALS, muralIndex, muralThumb } from './pool.js'
import { createTrash } from './trash.js'
import { createViewmodel } from './viewmodel.js'
import { createIntro } from './intro.js'

// Interactions the others see acted out, and for how long after they finish (s).
const GESTURES = { empty: 0.9, rinse: 0.6, refill: 0.4, pick: 0.4, valve: 1 }
import { createCoop, seedFor, STAMP_LEN } from './coop.js'
import { city, onCity, rankOf, reportJob } from '../lobby/cityboard.js'

const OX = OFFSET.x
const OZ = OFFSET.z
const v1 = new Vector3()
const v2 = new Vector3()
const v3 = new Vector3()
const eyeO = new Vector3()
const eyeD = new Vector3()
const qq = new Quaternion()
const ee = new Euler()
const vq = new Vector3()
const vs = new Vector3()
const ease = (t) => 1 - Math.pow(1 - t, 3)
const WORDS = ['SHINY!', 'SQUEAKY!', 'SPARKLY!', 'FRESH!', 'SO CLEAN!', 'WOW!', 'GLEAMING!']
const LEAF_FX = ['#8a5a26', '#a8692a', '#9a7a2a', '#5d6a2a']
// Short vibration on phones that support it (Android); silently nothing elsewhere.
const buzz = (ms) => {
  try {
    if (COARSE_POINTER && navigator.vibrate) navigator.vibrate(ms)
  } catch {
    // Blocked (iframe policy / no user gesture yet).
  }
}

export function createLevel({ scene, camera, renderer, preset, lobby, lobbyObjects, lighting }) {
  const P = Math.max(0.3, preset.particles ?? 1)
  const ui = lobby.hud
  let built = false
  let active = false
  let job = null
  let finish = null

  // --- Scene graph -----------------------------------------------------------------------
  const root = new Group()
  root.position.set(OX, 0, OZ)
  root.visible = false
  scene.add(root)
  if (!camera.parent) scene.add(camera)
  const vm = createViewmodel(camera)
  vm.root.visible = false

  let pool = null
  let trash = null
  let guide = null
  let valve = null
  let bin = null
  let bucket = null
  let rentals = []
  let bot = null
  let treasures = null
  let leaves = null
  const thumbs = {}
  let barrier = []
  const solidsKeep = []
  let snow = null
  let fx = null
  let hazards = null

  function build() {
    built = true
    const statics = new Group()
    const solids = []
    buildGround(statics)
    buildTruck(statics, solids)
    // The house, fences and yard props are per location (useScenery); their lines are shared.
    const fences = FENCE_SEGS
    const shed = buildShed(statics, solids)
    valve = shed.valve
    root.add(valve)
    for (const r of RENTALS) pedestal(statics, solids, r.x, r.z, r.color)
    buildTap(statics, solids)
    // Merge the static set per material (draw calls). The pool itself is a per-shape kit (usePoolKit).
    const merged = bake(statics, preset.shadows)
    merged.traverse((o) => {
      if (o.isMesh) o.receiveShadow = true
      if (o.material === SHED_SNOW) shedSnow = o
    })
    root.add(merged)
    usePoolKit(POOL.shape)
    treasures = createTreasures(root)
    leaves = createLeaves(root, 140)
    // Colliders.
    for (const [hx, hy, hz, x, y, z, yaw, pitch] of solids) {
      qq.setFromEuler(ee.set(pitch || 0, yaw || 0, 0, 'YXZ'))
      solidsKeep.push(addFixed(RAPIER.ColliderDesc.cuboid(hx, hy, hz), { x: x + OX, y, z: z + OZ }, qq))
    }
    // Bin + bucket (animated / movable).
    bin = makeBin()
    bin.position.set(BIN.x, 0, BIN.z)
    bin.rotation.y = Math.PI
    root.add(bin)
    addFixed(RAPIER.ColliderDesc.cuboid(0.55, 0.8, 0.55), { x: BIN.x + OX, y: 0.8, z: BIN.z + OZ })
    bucket = makeBucket()
    root.add(bucket)
    // Rental gadgets hovering over their pedestals, with labels.
    rentals = RENTALS.map((r) => {
      const m = gadgetModel(r.id)
      m.position.set(r.x, 1.7, r.z)
      root.add(m)
      const title = label(r.name.toUpperCase(), 0.55, { color: r.color })
      title.position.set(r.x, 3.4, r.z)
      const sub = label(`${r.desc} · ${fmt(r.price)} Coins`, 0.32, { color: '#ffffff' })
      sub.position.set(r.x, 2.95, r.z)
      root.add(title, sub)
      return { ...r, model: m, sub }
    })
    // Skimmer bot (rental).
    bot = gadgetModel('bot')
    bot.visible = false
    root.add(bot)
    guide = createGuide(root, fences)
    // Effects.
    snow = createSnow(scene, Math.floor(1800 * P))
    snow.points.visible = false
    fx = {
      splash: new Particles(root, Math.floor(420 * P) + 60, { texture: TEX.dot, additive: false, floor: -3 }),
      bubble: new Particles(root, Math.floor(260 * P) + 40, { texture: TEX.bubble, additive: false, floor: -3 }),
      glow: new Particles(root, Math.floor(500 * P) + 80, { texture: TEX.star, additive: true, floor: -3 }),
      bits: new Particles(root, 360, { texture: TEX.square, additive: false, floor: -3 }),
      coins: new Particles(root, 140, { texture: TEX.coin, additive: false, floor: 0.05 }),
      puff: new Particles(root, 120, { texture: TEX.dot, additive: false }),
      foam: new Particles(root, Math.floor(260 * P) + 60, { texture: TEX.bubble, additive: false, floor: -3 }),
      drip: new Particles(root, Math.floor(160 * P) + 40, { texture: TEX.dot, additive: false, floor: -1.99 }),
      waves: new Shockwaves(root, 8),
    }
    for (const k of FX_KEYS) fx[k].points.frustumCulled = false
    // Collection book pictures, rendered once.
    for (const t of TREASURES) thumbs[t.id] = thumbnail(renderer, 'tr:' + t.id, scene.environment, 128, () => treasureModel(t.id))
    MURALS.forEach((m, i) => (thumbs['mural:' + m.id] = muralThumb(i)))
  }
  // --- Pool kits: one basin (+ snow around its hole, colliders) per pool shape, built on first use
  // and kept, so switching pool types between jobs is just a swap.
  const kits = new Map()
  let kit = null
  function usePoolKit(shape) {
    setPoolShape(shape)
    if (kit?.shape === POOL.shape) return
    if (kit) {
      root.remove(kit.group)
      for (const c of kit.colliders) world.removeCollider(c, false)
      kit.colliders = []
    }
    let k = kits.get(POOL.shape)
    if (!k) {
      const st = new Group()
      const solids = []
      buildSnow(st)
      // Grime atlas: 16 texels/m on desktop, 12 on phones / low presets; uploads capped at 30 Hz on touch.
      const p = createPool(st, solids, VARIANTS[0], { density: COARSE_POINTER || P < 0.7 ? 12 : 16, upload: COARSE_POINTER ? 1 / 30 : 1 / 60 })
      p.U.uBox.value.x += OX // the basin shader works in world space
      p.U.uBox.value.y += OZ
      st.remove(p.waterMesh) // animated: never baked
      const group = new Group()
      const m = bake(st, preset.shadows)
      m.traverse((o) => {
        if (o.isMesh) o.receiveShadow = true
      })
      group.add(m, p.waterMesh, p.dyn)
      // Every local stamp (any tool) is also sent to co-op partners; stampRaw applies theirs.
      const raw = p.grime.stamp
      p.grime.stampRaw = raw
      p.grime.stamp = (pt, n, radius, amount, opt) => {
        coop.stamp(pt, n, radius, amount, opt)
        const r = raw(pt, n, radius, amount, opt)
        for (const c of r.cleared) coop.clear(c.i)
        return r
      }
      k = { shape: POOL.shape, pool: p, group, solids, colliders: [] }
      kits.set(POOL.shape, k)
    }
    for (const [hx, hy, hz, x, y, z, yaw, pitch] of k.solids) {
      qq.setFromEuler(ee.set(pitch || 0, yaw || 0, 0, 'YXZ'))
      k.colliders.push(addFixed(RAPIER.ColliderDesc.cuboid(hx, hy, hz), { x: x + OX, y, z: z + OZ }, qq))
    }
    root.add(k.group)
    kit = k
    pool = k.pool
    guide?.rebuild()
  }
  // --- Scenery kits: each location's house, fences, yard props and backdrop (scenery.js), built on
  // first use and kept; the ground texture, sky, snowfall and the shed's snow follow the location.
  const sceneKits = new Map()
  let sceneKit = null
  let shedSnow = null
  function useScenery(id) {
    const sc = sceneFor(id)
    if (sceneKit?.id !== sc.id) {
      if (sceneKit) {
        root.remove(sceneKit.group)
        for (const c of sceneKit.colliders) world.removeCollider(c, false)
        sceneKit.colliders = []
      }
      let k = sceneKits.get(sc.id)
      if (!k) {
        const st = new Group()
        const solids = []
        buildScenery(sc, st, solids)
        const group = bake(st, preset.shadows)
        group.traverse((o) => {
          if (o.isMesh) o.receiveShadow = true
        })
        k = { id: sc.id, group, solids, colliders: [] }
        sceneKits.set(sc.id, k)
      }
      for (const [hx, hy, hz, x, y, z, yaw, pitch] of k.solids) {
        qq.setFromEuler(ee.set(pitch || 0, yaw || 0, 0, 'YXZ'))
        k.colliders.push(addFixed(RAPIER.ColliderDesc.cuboid(hx, hy, hz), { x: x + OX, y, z: z + OZ }, qq))
      }
      root.add(k.group)
      sceneKit = k
    }
    setGround(sc.ground)
    if (shedSnow) shedSnow.visible = !!sc.snow
    lighting.setMoods(sc.sky ? { day: sc.sky, night: TIME_OF_DAY.night } : TIME_OF_DAY)
    return sc
  }
  const FX_KEYS = ['splash', 'bubble', 'glow', 'bits', 'coins', 'puff', 'foam', 'drip']

  // Invisible walls around the water while the pool is full.
  function setBarrier(on) {
    for (const c of barrier) world.removeCollider(c, false)
    barrier = []
    if (!on) return
    const h = 3
    const t = 0.25
    const mid = (POOL.x0 + POOL.x1) / 2
    const midz = (POOL.z0 + POOL.z1) / 2
    for (const [hx, hz, x, z] of [
      [(POOL.x1 - POOL.x0) / 2, t, mid, POOL.z0 + t],
      [(POOL.x1 - POOL.x0) / 2, t, mid, POOL.z1 - t],
      [t, (POOL.z1 - POOL.z0) / 2, POOL.x0 + t, midz],
      [t, (POOL.z1 - POOL.z0) / 2, POOL.x1 - t, midz],
    ])
      barrier.push(addFixed(RAPIER.ColliderDesc.cuboid(hx, h, hz), { x: x + OX, y: h - 0.4, z: z + OZ }))
  }

  // Lobby shop/upgrade screens (exposed as lobby.screens, older builds as lobby.panels).
  const openScreen = (id) => {
    const src = lobby.screens || lobby.panels
    if (id === 'shop') src?.shop?.('passes')
    else src?.[id]?.()
  }

  // --- HUD ------------------------------------------------------------------------------------
  // --- Co-op (coop.js): party members share this pool's grime, trash and drain valve -------------
  const rp = new Vector3()
  const rn = new Vector3()
  const coop = createCoop({
    stamps(d) {
      if (!active || !pool?.grime.stampRaw || G.phase === 'done') return
      for (let i = 0; i + STAMP_LEN <= d.length; i += STAMP_LEN) {
        rp.set(d[i], d[i + 1], d[i + 2])
        rn.set(d[i + 3], d[i + 4], d[i + 5])
        const r = pool.grime.stampRaw(rp, rn, d[i + 6], d[i + 7], { power: d[i + 8], algae: d[i + 9] })
        for (const st of r.broke) {
          pool.grime.toLocal(st.k, st.u, st.v, vs)
          burst(vs.x, vs.y + 0.2, vs.z, 8, ['#ffffff', '#ffd84a'], 2, 'glow')
        }
        for (const c of r.cleared) teamSection(c)
        if (rn.y > 0.5 && rp.y < pool.floorY + 0.1) leaves.sweep(rp.x, rp.z, d[i + 6] * 1.25)
      }
    },
    clear(list) {
      if (!active || !pool || G.phase === 'done') return
      for (const i of list) {
        const c = pool.cells[i]
        if (!c || c.clean) continue
        pool.grime.finishCell(i)
        teamSection(c)
      }
    },
    trash(list) {
      if (!active || !trash) return
      for (const i of list) trash.vanish(trash.items[i])
    },
    phase(code) {
      if (!active || code !== 1) return
      if (G.phase === 'trash' || G.phase === 'drain') {
        G.phase = 'drain'
        openValve(true)
      }
    },
    roster(names, joined) {
      if (!active) return
      for (const n of joined) ui.toast(`${n} is scrubbing with you! Team combo on.`, '#7dffb0')
      hud.team?.(names)
    },
  })
  // A section a partner finished: counts for the pool, sparkles here, no Coins (they earned them).
  function teamSection(c) {
    G.sectionsDone++
    burst(c.center.x + c.normal.x * 0.2, c.center.y + 0.3, c.center.z + c.normal.z * 0.2, 10, ['#bff6ff', '#ffffff', '#7dffb0'], 2, 'glow')
    fx.waves.fire(c.center.x, c.kind === 'floor' ? c.center.y + 0.03 : c.center.y, c.center.z, '#7dffb0', 1.4, 0.4)
    revealMural(c.center)
  }
  lobby.teammates = () => coop.partnerIds // the plaza draws them in the pool
  // Team combo: +10 % scrub Coins per partner scrubbing right now (shared streak keeps going too).
  const teamMult = () => 1 + 0.1 * coop.activeWithin(1.5)

  const hud = createLevelHud({
    sfx,
    onShop: () => openScreen('shop'),
    onUpgrades: () => openScreen('upgrades'),
    onBook: () => openBook(),
    onScan: () => scan(),
    onSlot: (i) => equipSlot(i),
    onUse: (on) => (useTouch = on),
    onCard: (id, on) => {
      if (id === 'pick' || id === 'drop') holdF = on
      else holdE = on
      if (!on) latch = false
    },
  })
  // Leave-the-job button under the menus.
  const leave = document.createElement('button')
  leave.className = 'lv-menu'
  leave.innerHTML = '<span class="lbl stroke" style="grid-column:1/span 2;font-size:15px;opacity:.9">◀ LEAVE JOB</span>'
  leave.addEventListener('pointerdown', (e) => e.stopPropagation())
  leave.addEventListener('click', (e) => {
    e.stopPropagation()
    sfx.click()
    ui.open({
      title: 'LEAVE THIS JOB?',
      accent: '#ff6b6b',
      render(body) {
        const c = ui.el('div', 'card', `<div class="c-desc" style="font-size:18px">You keep every Coin you have earned so far, but the pool stays dirty.</div>`)
        c.style.margin = '0 auto'
        c.style.maxWidth = '360px'
        const b = ui.el('button', 'buy', '<span>Back to the plaza</span>')
        ui.tap(b, () => {
          ui.close()
          end(false)
        })
        c.appendChild(b)
        body.appendChild(c)
      },
    })
  })
  hud.root.querySelector('.lv-left').appendChild(leave)

  // --- Input ---------------------------------------------------------------------------------------
  let useMouse = false
  let useTouch = false
  let holdE = false
  let holdF = false
  let latch = false // a finished hold needs a release before the next
  const canvas = renderer.domElement
  window.addEventListener('pointerdown', (e) => {
    if (!active || e.button !== 0 || e.pointerType !== 'mouse') return
    if (e.target === canvas || isLocked()) useMouse = true
  })
  window.addEventListener('pointerup', (e) => {
    if (e.button === 0) useMouse = false
  })
  window.addEventListener('blur', () => {
    useMouse = useTouch = holdE = holdF = false
  })
  window.addEventListener('keydown', (e) => {
    if (!active || e.target instanceof HTMLInputElement) return
    if (e.code === 'Tab') e.preventDefault()
    if (e.repeat) return
    if (ui.isOpen()) {
      if (e.code === 'Tab' || e.code === 'KeyB') ui.close()
      return
    }
    if (e.code === 'Digit1') equipSlot(0)
    else if (e.code === 'Digit2') equipSlot(1)
    else if (e.code === 'Digit3') equipSlot(2)
    else if (e.code === 'Digit4') equipSlot(3)
    else if (e.code === 'Digit5') equipSlot(4)
    else if (e.code === 'KeyB') openScreen('shop')
    else if (e.code === 'Tab') openScreen('upgrades')
    else if (e.code === 'KeyH') scan()
    else if (e.code === 'KeyK') openBook()
    else if (e.code === 'KeyE') holdE = true
    else if (e.code === 'KeyF') holdF = true
  })
  window.addEventListener('keyup', (e) => {
    if (e.code === 'KeyE') holdE = false
    if (e.code === 'KeyF') holdF = false
    if (e.code === 'KeyE' || e.code === 'KeyF') latch = false
  })

  // --- Job state -------------------------------------------------------------------------------------
  const G = {
    phase: 'trash', // trash | drain | draining | scrub | refill | done
    tut: 0, // tutorial step (0 = walk to pool .. 4 = done), -1 = no tutorial
    netItems: 0,
    netSize: 0,
    collected: 0,
    sponge: 0, // sponge dirt 0..1
    water: 1, // 0..1 of full
    time: 0,
    clock: false,
    earned: 0,
    coinAcc: 0,
    combo: 0,
    comboT: 0,
    pickT: 0,
    magnetT: 0,
    scanT: 0,
    scanShow: 0,
    carrying: false,
    rented: {},
    slots: [],
    slot: -1,
    holdT: 0,
    sectionsDone: 0,
    fullWarned: false,
    refillT: 0,
    drainT: 0,
    stepAcc: 0,
    botTarget: null,
    hiCell: null,
    // Scrubbing feel.
    streakT: 0, // seconds of unbroken scrubbing
    streakGap: 9,
    tier: 0,
    maxTier: 0,
    clearIdx: 0, // sections finished in this streak (pentatonic climb)
    foam: 0,
    contact: false,
    tough: false,
    lastOk: false,
    lastP: new Vector3(),
    lastN: new Vector3(),
    aimSpeed: 0,
    bucketDirt: 0,
    wring: 0,
    punch: 0,
    stainsBroken: 0,
    found: [],
    muralDone: false,
    toughTip: false,
    hiPoint: new Vector3(),
    hiT: 0,
    cineT: -1,
    li: 0,
    stars: 0,
  }
  // Lobby bonuses (fractions): upgrades and the chosen class.
  const bonus = (id) => (typeof S.upgradeBonus === 'function' ? S.upgradeBonus(id) || 0 : 0)
  const clsBonus = () => (typeof S.cls === 'function' ? S.cls()?.bonus || {} : {})
  // The strongest equipped tool (rules.js gearPower) with the bonuses. A pool's grime is `G.hard`
  // as tough (grime.js), so at its Recommended Power every tool cleans at the base speed.
  const toolPower = () => (typeof S.gearPower === 'function' ? S.gearPower() * S.franchisePower() : 1) * (1 + bonus('power')) * (1 + (clsBonus().area || 0))
  const capacity = () => Math.round((NET_BASE + Math.round(bonus('collect') / 0.12) * NET_PER_LEVEL) * (1 + (clsBonus().capacity || 0))) + (G.rented.bag ? 20 : 0)

  // --- Cosmetics (lobby/data.js COSMETICS, state.look): tool skin, suds trail, truck paint, cheer ---
  const lookOf = (kind) => COSMETICS.find((c) => c.id === S.state.look?.[kind]) || null
  const skinColor = new Color()
  function applyLook() {
    TRUCK_PAINT.color.set(lookOf('truck')?.color || '#f2f5f9')
    // Tool skin: each viewmodel material is tinted towards the skin colour (originals kept).
    const skin = lookOf('skin')
    if (skin) skinColor.set(skin.color)
    vm.root.traverse((o) => {
      // Own copies (once), so a tint never leaks into materials shared with the yard.
      if (!o.isMesh || vm.noSkin.has(o.material) || Array.isArray(o.material) || o.material.userData.own) return
      o.material = o.material.clone()
      o.material.userData = { own: true }
    })
    vm.root.traverse((o) => {
      if (!o.isMesh || vm.noSkin.has(o.material) || Array.isArray(o.material)) return
      const m = o.material
      if (!m.color) return
      m.userData.skinBase ||= { color: m.color.clone(), emissive: m.emissive?.clone(), ei: m.emissiveIntensity }
      const b = m.userData.skinBase
      m.color.copy(b.color)
      if (m.emissive) m.emissive.copy(b.emissive)
      m.emissiveIntensity = b.ei
      if (!skin) return
      m.color.lerp(skinColor, 0.6)
      if (skin.glow && m.emissive) {
        m.emissive.copy(skinColor)
        m.emissiveIntensity = 0.35
      }
    })
  }
  // Suds colour for scrub foam (the trail cosmetic, else white / pale blue).
  const sudsColor = () => {
    const tr = lookOf('trail')
    if (tr) return tr.colors[Math.floor(Math.random() * tr.colors.length)]
    return Math.random() < 0.7 ? '#ffffff' : '#e3f7ff'
  }
  const powText = (p) => (p >= 10 ? Math.round(p).toString() : p.toFixed(1))
  const SLOT_LABEL = { poleBrush: 'POLE', scraper: 'SCRAPER', powerScrubber: 'POWER', foamCannon: 'FOAM' }
  function buildSlots() {
    const brush = !!S.state.tools.brush
    G.slots = [
      { id: 'net', key: '1', label: 'NET', icon: 'net' },
      { id: 'sponge', key: '2', label: brush ? 'TURBO' : 'SPONGE', icon: 'sponge' },
    ]
    const owned = S.state.tools || {}
    if (owned.magnet && S.state.tool === 'magnet') G.slots.push({ id: 'magnet', key: '3', label: 'MAGNET', icon: 'magnet' })
    else if (G.rented.gun || owned.steamLance || owned.minigun || owned.golden || owned.watergun) G.slots.push({ id: 'gun', key: '3', label: 'BLASTER', icon: 'gun' })
    else if (owned.magnet) G.slots.push({ id: 'magnet', key: '3', label: 'MAGNET', icon: 'magnet' })
    // Scrubber slot (equipped tool of the 'scrubber' group) + the robot cleaner's remote.
    const gear = S.state.gear || {}
    const sc = gear.scrubber && owned[gear.scrubber] && SLOT_LABEL[gear.scrubber]
    if (sc) G.slots.push({ id: gear.scrubber, key: String(G.slots.length + 1), label: sc, icon: gear.scrubber })
    if (owned.roboCleaner) G.slots.push({ id: 'roboCleaner', key: String(G.slots.length + 1), label: 'ROBOT', icon: 'roboCleaner' })
    if (G.slot >= G.slots.length) {
      G.slot = -1
      vm.setTool(null)
      vm.root.visible = false
    } else if (G.slot >= 0) vm.setTool(G.slots[G.slot].id) // a swapped scrubber keeps its slot
    hud.slots(G.slots)
    hud.activeSlot(G.slots[G.slot]?.id)
  }
  function equipSlot(i) {
    if (!active || i >= G.slots.length) return
    if (G.slot === i) {
      G.slot = -1
      vm.setTool(null)
      vm.root.visible = false
    } else {
      G.slot = i
      vm.root.visible = true
      vm.setTool(G.slots[i].id)
      sfx.join()
    }
    hud.activeSlot(G.slots[G.slot]?.id)
  }
  const toolId = () => G.slots[G.slot]?.id || null

  // --- Start / end ---------------------------------------------------------------------------------------
  function start(j, done) {
    job = j
    S.jobStart(j.location?.id || null, j.kind, j.contract || 'normal')
    if (!S.state.tutorialDone) analytics.ftue('JobStarted')
    finish = done
    if (!built) build()
    const li = Math.max(0, LOCATIONS.findIndex((l) => l.id === j.location?.id))
    const variant = variantFor(j.location?.id)
    usePoolKit(variant.shape)
    const scenery = useScenery(j.location?.id)
    // Party members all build the same pool from the jobId (co-op), solo jobs a random one.
    const seed = j.jobId ? seedFor(String(j.jobId)) : (Date.now() & 0xffff) + 1
    coop.start(j)
    const rand = rng(seed)
    for (const c of pool.cells) c.dirt = c.dirt0 = Math.min(1, 0.75 + rand() * 0.25)
    // How tough this job's grime is: the pool tier's Recommended Power.
    // Contract (difficulty): tougher grime, a deadline on timed ones.
    const contract = contractById(j.contract)
    // A new player's first job: softer grime (TUT_SCRUB).
    const hard = (typeof S.poolHard === 'function' ? S.poolHard(LOCATIONS.find((l) => l.id === j.location?.id)) : 1) * contract.hard * (S.state.tutorialDone ? 1 : TUT_SCRUB.hard)
    const limit = contract.timer ? Math.round(variant.par * contract.timer) : 0
    pool.reset({ grime: variant.grime, stains: variant.stains, seed, mural: muralIndex(variant.mural), hard, crust: j.kind === 'tutorial' ? 0 : variant.crust || 0 })
    pool.WU.uMurky.value.set(variant.water)
    pool.U.uAlgae.value.set(variant.water).multiplyScalar(0.75)
    treasures.reset(variant.treasures, rand)
    leaves.reset(variant.leaves, rand, variant.leafTint)
    trash?.dispose()
    trash = createTrash(root, variant.trash, seed, scenery.trash)
    {
      const collect = trash.collect
      const items = trash.items
      trash.collect = (it) => {
        coop.trash(items.indexOf(it))
        return collect(it)
      }
    }
    Object.assign(G, {
      phase: 'trash', tut: S.state.tutorialDone ? -1 : 0, netItems: 0, collected: 0, sponge: 0, water: 1, time: 0, clock: false, earned: 0, coinAcc: 0,
      carrying: false, rinsed: 0, rented: {}, slot: -1, sectionsDone: 0, fullWarned: false, refillT: 0, drainT: 0, scanT: 0, scanShow: 0, hiCell: null,
      streakT: 0, streakGap: 9, tier: 0, maxTier: 0, clearIdx: 0, foam: 0, contact: false, tough: false, lastOk: false, aimSpeed: 0, bucketDirt: 0, wring: 0,
      punch: 0, stainsBroken: 0, gesture: '', gestureT: 0, using: false, found: [], muralDone: false, toughTip: false, hiT: 0, cineT: -1, li, stars: 0, variant, hard, contract, limit, lateWarned: false, crustTip: false,
      autoT: -1, scrubMark: 0,
    })
    // Special dirt + hazards for this pool tier / contract.
    hazards ||= createHazards({
      root,
      pool,
      trash: () => trash,
      leaves,
      fx,
      sfx,
      ui,
      P,
      coopOn: () => coop.on,
      earn: (what, x, y, z, color) => earn(what, {}, x, y, z, color),
      setHardMul: (k) => pool.grime.setHard(G.hard * k),
      rainSound: (on) => soundLoop('rain', on, { freq: 3200, q: 0.4, vol: 0.09, type: 'highpass' }),
    })
    hazards.reset({ variant, tier: typeof S.poolTier === 'function' ? S.poolTier(LOCATIONS.find((l) => l.id === j.location?.id)) : 0, contract, tutorial: j.kind === 'tutorial' })
    applyLook()
    setBucketWater()
    clearPatches()
    robotOff()
    pool.setLights(false)
    hud.root.classList.remove('cine')
    hud.streak(null)
    hud.edgeGlow(0)
    ambience(true)
    setPoolIntensity(0)
    setSpace(0)
    pool.setWater(POOL.water)
    pool.highlight(null)
    setBarrier(true)
    bucket.position.set(BUCKET.x, 0, BUCKET.z)
    bucket.visible = true
    bot.visible = false
    valve.rotation.z = 0
    vm.setCarrying(false)
    vm.setTool(null)
    vm.root.visible = false
    buildSlots()
    // Swap worlds: hide the plaza, show the yard, first person only.
    for (const o of lobbyObjects) o.visible = false
    root.visible = true
    snow.points.visible = !!scenery.snow
    lobby.away = true
    hud.show(true)
    lockMode('player')
    resetPlayer({ x: SPAWN.x + OX, y: SPAWN.y, z: SPAWN.z + OZ }, SPAWN.facing)
    syncYawToPlayer()
    // A new player's first job (after their team pick in the lobby) opens with the intro
    // cutscene, once; then the job starts in the truck.
    if (!S.state.introSeen && !S.state.tutorialDone) {
      hud.show(false)
      intro.play(() => {
        S.flag('introSeen')
        analytics.ftue('IntroDone')
        pool.WU.uClean.value = 0
        trash.setVisible(true)
        hud.show(true)
        begin()
      })
      setTimeout(() => ui.fade(false), 300) // the plaza's "heading to..." fade, under the cutscene
      return true
    }
    if (!S.state.tutorialDone) analytics.ftue('IntroDone') // seen on an earlier, unfinished try
    begin()
    return true
  }

  // Control goes to the player: in the truck's cargo bay, clock not yet running.
  function begin() {
    resetPlayer({ x: SPAWN.x + OX, y: SPAWN.y, z: SPAWN.z + OZ }, SPAWN.facing)
    syncYawToPlayer()
    active = true
    setTrack('pool')
    setTimeout(() => {
      ui.fade(false)
      sfx.engine()
      ui.toast(`${job.location?.name || 'Backyard Pool'}: let's get cleaning!`, '#7dd8ff')
      // Soft gate: weaker tools still clean, just slower.
      if (toolPower() < G.hard * 0.95) setTimeout(() => ui.toast(`Tough grime! Recommended Power ${powText(G.hard)}, yours is ${powText(toolPower())}. Stronger tools clean faster.`, '#ffb36b'), 2600)
    }, 900)
  }

  // --- Intro cutscene hooks (intro.js drives the camera; the level lends it the yard) ---
  const farHead = new Vector3(0, -50, 0)
  const intro = createIntro({
    root,
    camera,
    lighting,
    sfx,
    setTrack,
    OX,
    OZ,
    level: {
      introWater(clean) {
        pool.WU.uClean.value = clean
        pool.setWater(POOL.water)
        trash.setVisible(!clean)
      },
      introSplash: (x, y, z, k) => splash(x, y, z, k),
      introTick(dt, t, withTrash) {
        if (withTrash) trash.update(dt, t, POOL.water, pool.floorY, farHead)
        snow.follow(camera.position.x, camera.position.z)
        for (const k of ['splash', 'bubble', 'glow', 'bits', 'coins', 'puff']) fx[k].update(dt)
        fx.waves.update(dt)
        pool.update(dt, t)
      },
    },
  })

  function end(finished) {
    if (!active) return
    active = false
    coop.stop()
    hazards?.stop()
    G.cineT = -1
    useMouse = useTouch = holdE = holdF = false
    scrubSound(false)
    soundLoop('spray', false)
    soundLoop('drain', false)
    scrubberSoundsOff()
    robotOff()
    ambience(false)
    setSpace(0)
    hud.root.classList.remove('cine')
    hud.streak(null)
    hud.edgeGlow(0)
    setTrack('plaza')
    root.visible = false
    snow.points.visible = false
    vm.root.visible = false
    hud.show(false)
    lighting.setMoods(plazaMoods(S.state.franchise || 0)) // back to the plaza's (district's) sky
    for (const o of lobbyObjects) o.visible = true
    lockMode(null)
    setMode('character')
    S.jobLeave() // nothing left to earn (a finished job is already closed)
    finish?.({ finished })
  }

  // --- Helpers -----------------------------------------------------------------------------------------------
  const local = (out) => out.set(player.renderPosition.x - OX, player.renderPosition.y, player.renderPosition.z - OZ)
  const toWorld = (v) => v.set(v.x + OX, v.y, v.z + OZ)
  function screenOf(x, y, z) {
    v3.set(x + OX, y, z + OZ).project(camera)
    return { x: (v3.x * 0.5 + 0.5) * window.innerWidth, y: (-v3.y * 0.5 + 0.5) * window.innerHeight, behind: v3.z > 1 }
  }
  // Coins for something done in the pool (`what`, see rules.js jobEarn). Returns the Coins.
  function earn(what, args, x, y, z, color = '#ffe56b') {
    const r = S.jobEarn(what, args)
    if (!r) return 0
    const got = r.coins
    G.earned += got
    const s = screenOf(x, y, z)
    if (!s.behind) hud.popup(s.x, s.y, `+${fmt(got)}`, color)
    return got
  }
  const waterY = () => pool.floorY + (POOL.water - pool.floorY) * G.water
  const drained = () => G.water < 0.02

  function burst(x, y, z, n, colors, power = 4, kind = 'bits') {
    for (let i = 0; i < n * P; i++) {
      const a = Math.random() * Math.PI * 2
      const s = power * (0.4 + Math.random() * 0.8)
      fx[kind].spawn({ x, y, z, vx: Math.cos(a) * s, vy: 3 + Math.random() * 5, vz: Math.sin(a) * s, life: 1 + Math.random() * 0.8, size: kind === 'bits' ? 0.16 : 0.3, color: colors[i % colors.length], gravity: -14, drag: 1 })
    }
  }
  function splash(x, y, z, k = 1) {
    for (let i = 0; i < 10 * k * P; i++) {
      const a = Math.random() * Math.PI * 2
      const s = 0.8 + Math.random() * 2.2
      fx.splash.spawn({ x, y: y + 0.05, z, vx: Math.cos(a) * s, vy: 2 + Math.random() * 3.5, vz: Math.sin(a) * s, life: 0.7 + Math.random() * 0.4, size: 0.18 + Math.random() * 0.18, color: '#e8fbff', gravity: -14, drag: 0.8 })
    }
    for (let i = 0; i < 4 * k * P; i++) fx.bubble.spawn({ x: x + (Math.random() - 0.5) * 0.8, y: y + 0.03, z: z + (Math.random() - 0.5) * 0.8, vy: 0.2, life: 0.9, size: 0.14 + Math.random() * 0.12, color: '#ffffff', drag: 1 })
    fx.waves.fire(x, y + 0.02, z, '#bff6ff', 1.6 * k, 0.6)
  }

  // --- Scan (H) -------------------------------------------------------------------------------------------------
  function scan() {
    if (!active || G.scanT > 0) return
    G.scanT = 8
    G.scanShow = 5
    sfx.scan()
    const p = local(v1)
    fx.waves.fire(p.x, p.y + 0.1, p.z, '#5fe0ff', 30, 1.4)
    hud.flash('rgba(95,224,255,0.25)')
    if (G.phase === 'scrub') {
      const left = pool.cells.filter((c) => !c.clean).length
      ui.toast(`${left} dirty section${left === 1 ? '' : 's'} left`, '#7dd8ff')
    } else ui.toast(`${trash.remaining} pieces of trash left`, '#7dd8ff')
  }

  // --- Interactables -------------------------------------------------------------------------------------------
  // Each frame: the nearest one in reach decides the cards shown.
  function nearInteract(p) {
    const list = []
    const d2 = (x, z) => Math.hypot(p.x - x, p.z - z)
    if (G.netItems > 0 && d2(BIN.x, BIN.z) < 2.8) list.push({ d: d2(BIN.x, BIN.z), cards: [{ id: 'empty', key: 'E', hold: true, label: 'EMPTY', icon: 'bin', time: 0.55 }] })
    const vx = SHED.x + 0.95
    if (G.phase === 'drain' && d2(vx, SHED.z) < 2.6) list.push({ d: d2(vx, SHED.z), cards: [{ id: 'valve', key: 'E', hold: false, label: 'DRAIN POOL', icon: 'valve', time: 0 }] })
    const bp = bucket.position
    const filthy = G.bucketDirt >= 0.999
    // At the tap: refill the bucket (carried, or standing beside the tap).
    const atTap = d2(TAP.x, TAP.z + 0.4) < 2.2
    const bucketAtTap = G.carrying || Math.hypot(bp.x - TAP.x, bp.z - TAP.z) < 2.4
    if (atTap && bucketAtTap && G.bucketDirt > 0.01) list.push({ d: 0.1, cards: [{ id: 'refill', key: 'E', hold: true, label: 'REFILL', icon: 'tap', time: 1.0 }].concat(G.carrying ? [{ id: 'drop', key: 'F', hold: false, label: 'PUT DOWN', icon: 'bucket', time: 0 }] : []) })
    const rinseCard = () =>
      filthy && G.rinsed <= 0
        ? { id: 'filthy', key: 'E', hold: false, label: 'DIRTY WATER', icon: 'tap', time: 0, done: false }
        : { id: 'rinse', key: 'E', hold: true, label: G.rinsed > 0 ? 'RINSED' : 'RINSE', icon: 'rinse', time: 0.8, done: G.rinsed > 0 }
    if (!G.carrying && d2(bp.x, bp.z) < 2.6 && Math.abs(p.y - bp.y) < 1.6) {
      const cards = []
      if (G.sponge > 0.01 || G.rinsed > 0) cards.push(rinseCard())
      cards.push({ id: 'pick', key: 'F', hold: true, label: 'PICK UP', icon: 'pick', time: 0.4 })
      list.push({ d: d2(bp.x, bp.z), cards })
    }
    if (G.carrying) {
      const cards = []
      if (G.sponge > 0.01 || G.rinsed > 0) cards.push(rinseCard())
      cards.push({ id: 'drop', key: 'F', hold: false, label: 'PUT DOWN', icon: 'bucket', time: 0 })
      list.push({ d: 0.5, cards })
    }
    for (const r of rentals) {
      if (G.rented[r.id] || d2(r.x, r.z) > 2.8) continue
      list.push({ d: d2(r.x, r.z), cards: [{ id: 'rent:' + r.id, key: 'E', hold: false, label: `RENT ${fmt(r.price)}`, icon: r.id === 'gun' ? 'gun' : r.id === 'bot' ? 'rent' : 'net', time: 0 }] })
    }
    list.sort((a, b) => a.d - b.d)
    return list[0]?.cards || []
  }

  function act(card) {
    const id = card.id
    if (id === 'empty') emptyNet()
    else if (id === 'valve') openValve()
    else if (id === 'rinse') rinse()
    else if (id === 'refill') refillBucket()
    else if (id === 'filthy') {
      sfx.error()
      ui.toast('The bucket water is filthy! Refill it at the garden tap.', '#ff6b6b')
    } else if (id === 'pick') {
      G.carrying = true
      bucket.visible = false
      vm.setCarrying(true)
      sfx.join()
    } else if (id === 'drop') {
      const p = local(v1)
      const fx_ = -Math.sin(player.facing + Math.PI) * 0
      void fx_
      bucket.position.set(p.x - Math.sin(player.facing + Math.PI) * 1.2, p.y, p.z - Math.cos(player.facing + Math.PI) * 1.2)
      bucket.visible = true
      G.carrying = false
      vm.setCarrying(false)
      sfx.door()
    } else if (id.startsWith('rent:')) {
      const r = rentals.find((x) => 'rent:' + x.id === id)
      if (!S.rent(r.id)) {
        sfx.error()
        ui.toast(`Need ${fmt(r.price - S.state.coins)} more Coins`, '#ff6b6b')
        return
      }
      G.rented[r.id] = true
      sfx.buy()
      burst(r.x, 1.8, r.z, 40, [r.color, '#ffffff', '#ffd84a'], 5)
      fx.waves.fire(r.x, 0.7, r.z, r.color, 6)
      ui.toast(`${r.name} rented for this job!`, '#7dffb0')
      r.model.visible = false
      r.sub.visible = false
      if (r.id === 'gun') {
        buildSlots()
        equipSlot(G.slots.findIndex((s) => s.id === 'gun'))
      }
      if (r.id === 'bot') {
        bot.visible = true
        bot.position.set(POOL.x0 + 1, waterY(), POOL.z0 + 1)
      }
    }
  }

  // What the others see us doing for a moment (avatar/held.js).
  function gesture(id, seconds) {
    G.gesture = id
    G.gestureT = seconds
  }

  function emptyNet() {
    const n = G.netItems
    if (!n) return
    G.netItems = 0
    G.fullWarned = false
    sfx.dump()
    bin.userData.open = 1
    for (let i = 0; i < Math.min(18, n) * P; i++) {
      const c = ['#d92b35', '#e6b84a', '#3f8f4a', '#1f9fa6', '#ffd23f'][i % 5]
      fx.bits.spawn({ x: BIN.x + (Math.random() - 0.5) * 0.6, y: 2.6, z: BIN.z + (Math.random() - 0.5) * 0.6, vx: (Math.random() - 0.5) * 1.5, vy: 1 + Math.random() * 2, vz: (Math.random() - 0.5) * 1.5, life: 0.6, size: 0.22, color: c, gravity: -18 })
    }
    for (let i = 0; i < 16; i++) {
      const a = Math.random() * Math.PI * 2
      fx.coins.spawn({ x: BIN.x, y: 1.9, z: BIN.z, vx: Math.cos(a) * 2, vy: 6 + Math.random() * 3, vz: Math.sin(a) * 2, life: 1.2, size: 0.4, gravity: -16, drag: 0.4 })
    }
    fx.waves.fire(BIN.x, 0.1, BIN.z, '#ffd84a', 4)
    const got = earn('items', { n }, BIN.x, 2.4, BIN.z)
    ui.fly(window.innerWidth / 2, window.innerHeight * 0.55, Math.min(14, 4 + Math.floor(n / 3)), 'coin')
    ui.toast(`Emptied ${n} items: +${fmt(got)} Coins`, '#ffe56b')
    if (G.tut === 3) setTut(4)
  }

  // remote = a co-op partner opened it (don't echo it back).
  function openValve(remote = false) {
    if (G.phase !== 'drain') return
    if (!remote) coop.phase(1)
    G.phase = 'draining'
    G.drainT = 0
    sfx.valve()
    setTimeout(() => sfx.splash(1.5), 400)
    ui.toast('Draining the pool...', '#7dd8ff')
  }

  function rinse() {
    if (G.sponge <= 0.01 || G.bucketDirt >= 0.999) return
    // Every rinse muddies the bucket a little more.
    G.bucketDirt = Math.min(1, G.bucketDirt + (G.sponge / SPONGE_CAPACITY) / BUCKET_RINSES)
    setBucketWater()
    G.sponge = 0
    G.foam = 0
    G.rinsed = 1.2
    G.dripClean = 3
    sfx.squelch()
    sfx.splash(0.8)
    setTimeout(() => sfx.sparkle(), 180)
    buzz(20)
    const bp = G.carrying ? local(v1).add(v2.set(0, 1, 0)) : bucket.position
    for (let i = 0; i < 24 * P; i++) {
      const a = Math.random() * Math.PI * 2
      fx.bubble.spawn({ x: bp.x + Math.cos(a) * 0.3, y: bp.y + 0.8, z: bp.z + Math.sin(a) * 0.3, vx: Math.cos(a) * 0.6, vy: 1 + Math.random() * 1.5, vz: Math.sin(a) * 0.6, life: 1.2, size: 0.12 + Math.random() * 0.12, color: '#ffffff', drag: 1.5 })
    }
    burst(bp.x, bp.y + 0.8, bp.z, 14, ['#bff6ff', '#ffffff'], 2, 'glow')
    if (G.bucketDirt >= 0.999) ui.toast('That water is filthy now. Refill the bucket at the garden tap!', '#ffb36b')
  }

  // Bucket water colour: clear blue -> murky brown.
  const waterClean = new Vector3(0x6f / 255, 0xd6 / 255, 1)
  function setBucketWater() {
    const k = G.bucketDirt
    for (const m of [bucket.userData.water.material, vm.bucketWater]) {
      m.color.setRGB(0.44 + (0.36 - 0.44) * k, waterClean.y + (0.27 - waterClean.y) * k, 1 + (0.12 - 1) * k).convertSRGBToLinear()
      m.emissiveIntensity = 0.25 * (1 - k)
    }
  }

  function refillBucket() {
    G.bucketDirt = 0
    setBucketWater()
    sfx.pour()
    sfx.join()
    buzz(15)
    for (let i = 0; i < 30 * P; i++) fx.splash.spawn({ x: TAP.x + (Math.random() - 0.5) * 0.1, y: 0.8, z: TAP.z + 0.3, vx: (Math.random() - 0.5) * 0.6, vy: -1 - Math.random() * 2, vz: (Math.random() - 0.5) * 0.6, life: 0.6, size: 0.1 + Math.random() * 0.08, color: '#bff0ff', gravity: -10 })
    fx.waves.fire(TAP.x, 0.05, TAP.z + 0.4, '#5fe0ff', 2, 0.5)
    ui.toast('Fresh water in the bucket!', '#7dd8ff')
  }

  // --- Collection book ---------------------------------------------------------------------------------
  function openBook() {
    if (!active || ui.isOpen()) return
    sfx.open()
    const col = S.state.collection || {}
    ui.open({
      title: 'COLLECTION BOOK',
      accent: '#ff8a3d',
      render(body) {
        const n = Object.keys(col).length
        const total = TREASURES.length + MURALS.length
        const head = ui.el('div', 'lv-book-head', `Scrub pools to uncover hidden treasures, rescue critters and reveal murals.<br><b>${n}/${total}</b> found · every new find gives <b>+1% scrub Coins</b> (now <b>+${n}%</b>)`)
        const grid = ui.el('div', 'lv-book')
        for (const t of TREASURES) {
          const got = col[t.id] || 0
          grid.appendChild(ui.el('div', `bk ${got ? '' : 'no'} ${t.critter ? 'crit' : ''}`, `<img alt="" src="${thumbs[t.id] || ''}"/><div class="n">${got ? t.name : '???'}</div>${got ? `<div class="c">x${got}</div>` : ''}`))
        }
        for (const m of MURALS) {
          const got = col['mural:' + m.id] || 0
          grid.appendChild(ui.el('div', `bk ${got ? '' : 'no'}`, `<img alt="" src="${thumbs['mural:' + m.id] || ''}"/><div class="n">${got ? m.name : '??? Mural'}</div>${got ? `<div class="c">x${got}</div>` : ''}`))
        }
        body.append(head, grid)
      },
    })
  }

  // --- Tools in use ----------------------------------------------------------------------------------------------
  function aim() {
    camera.getWorldPosition(eyeO)
    camera.getWorldDirection(eyeD)
    eyeO.x -= OX
    eyeO.z -= OZ
  }
  // Aimed point on the water surface (level-local), or null.
  function aimWater(reach) {
    if (drained() || eyeD.y > -0.02) return null
    const t = (waterY() - eyeO.y) / eyeD.y
    if (t < 0 || t > reach) return null
    const x = eyeO.x + eyeD.x * t
    const z = eyeO.z + eyeD.z * t
    if (!pool.inside(x, z, 0.3)) return null
    return v2.set(x, waterY(), z)
  }

  const headLocal = new Vector3()
  const hzAim = { ok: false, v: new Vector3() }
  function useNet(dt, t, using) {
    const target = aimWater(REACH.net)
    const target3 = target ? v1.copy(target) : null
    if (using && target3) {
      G.pickT -= dt
      const cap = capacity()
      if (Math.random() < dt * 14) splash(target3.x, target3.y, target3.z, 0.3)
      if (Math.random() < dt * 3) sfx.splash(0.4)
      trash.push(target3.x, target3.z, 2, dt * 0.6)
      if (G.pickT <= 0) {
        G.pickT = 0.11 / Math.min(2.5, toolPower())
        const r = 1.2 + Math.min(2.5, toolPower()) * 0.15 // reach is capped: power is for grime
        const it = trash.nearest(target3.x, target3.z, r, hazards?.covers)
        if (it) {
          if (G.netItems + it.size > cap) {
            if (!G.fullWarned) {
              G.fullWarned = true
              sfx.full()
              ui.toast('Your net is full!', '#ff6b6b')
            }
          } else {
            trash.collect(it)
            G.netItems += it.size
            G.collected++
            G.combo = G.comboT > 0 ? G.combo + 1 : 0
            G.comboT = 1
            sfx.pickup(G.combo)
            splash(it.x, it.y, it.z, 0.8)
            fx.glow.spawn({ x: it.x, y: it.y + 0.3, z: it.z, vy: 1.5, life: 0.6, size: 0.6, color: trash.colorOf(it) })
            if (G.tut === 2 && G.collected >= 3) setTut(3)
          }
        }
      }
    }
    return { target: target3 ? toWorld(v3.copy(target3)) : null }
  }

  // --- Scrubbing ----------------------------------------------------------------------------------
  const streakInfo = { tier: 0, mult: 1, word: '', k: 0, live: false }
  const collectionMult = () => 1 + 0.01 * (S.foundCount?.() || 0)
  const brushRadius = (base) => Math.min(1.1, base * (1 + (Math.sqrt(toolPower()) - 1) * 0.6))

  // Paint the grime away under the tool. Stamps are spread along the path since the
  // last frame so fast swipes leave a continuous clean stripe. o: { radius, rate, soak, power }
  function scrubAt(hit, dt, o) {
    const p = hit.point
    let n = 1
    const same = G.lastOk && G.lastN.equals(hit.normal) && G.lastP.distanceTo(p) < 2.5
    if (same) n = Math.min(8, Math.max(1, Math.ceil(G.lastP.distanceTo(p) / (o.radius * 0.5))))
    G.aimSpeed += ((same ? G.lastP.distanceTo(p) / Math.max(dt, 1e-3) : 0) - G.aimSpeed) * Math.min(1, dt * 10)
    const amount = (o.rate * dt) / n
    let removed = 0
    let dirt = 0
    let tough = false
    let crust = false
    let wall = false
    for (let i = 0; i < n; i++) {
      if (n === 1) vq.copy(p)
      else vq.lerpVectors(G.lastP, p, (i + 1) / n)
      const r = pool.grime.stamp(vq, hit.normal, o.radius, amount, { power: o.power, algae: o.algae ?? 1 })
      removed += r.removed
      dirt = Math.max(dirt, r.dirt)
      tough = tough || r.tough
      crust = crust || r.crust
      wall = r.wall
      for (const st of r.broke) stainBroke(st)
      for (const c of r.cleared) sectionCleared(c, vq)
    }
    G.lastP.copy(p)
    G.lastN.copy(hit.normal)
    G.lastOk = true
    G.tough = tough
    // Leaves on the floor get flicked away.
    if (hit.normal.y > 0.5 && p.y < pool.floorY + 0.1) {
      const k = leaves.sweep(p.x, p.z, o.radius * 1.25, (l) => {
        const a = Math.random() * Math.PI * 2
        fx.bits.spawn({ x: l.x, y: p.y + 0.05, z: l.z, vx: Math.cos(a) * 2.5, vy: 2 + Math.random() * 2.5, vz: Math.sin(a) * 2.5, life: 0.9, size: 0.2, color: l.col, gravity: -9, drag: 1.5 })
      })
      if (k) sfx.rustle()
    }
    // Coins, scaled so the whole pool pays the same as before, x streak, x collection.
    const share = (removed * pool.cells.length) / (pool.grime.totalAll || 1) // in "sections"
    G.coinAcc += share * SECTION_COINS * 0.5 * streakInfo.mult * collectionMult() * teamMult()
    if (G.coinAcc >= 1) {
      const c = Math.floor(G.coinAcc)
      G.coinAcc -= c
      earn('scrub', { n: c }, p.x, p.y + 0.3, p.z)
    }
    // Particles: suds that cling to the tiles, grime bits, dirty dribbles down the walls.
    const off = 0.04
    if (removed > 0) {
      if (Math.random() < dt * 26 * P) {
        const s = 0.05 + Math.random() * 0.1
        fx.foam.spawn({ x: p.x + hit.normal.x * off + (Math.random() - 0.5) * o.radius * 1.6, y: p.y + hit.normal.y * off + (wall ? (Math.random() - 0.5) * o.radius * 1.4 : 0.02), z: p.z + hit.normal.z * off + (Math.random() - 0.5) * o.radius * 1.6, vy: wall ? -0.06 : 0.02, life: 1.6 + Math.random() * 2, size: s, color: sudsColor(), drag: 2 })
      }
      if (Math.random() < dt * 16 * P) {
        const col = tough ? (Math.random() < 0.5 ? '#1a1f16' : '#3a3a2a') : Math.random() < 0.5 ? '#4f7a3a' : '#6a8a4a'
        fx.bits.spawn({ x: p.x + hit.normal.x * 0.05, y: p.y + 0.1, z: p.z + hit.normal.z * 0.05, vx: hit.normal.x * 2 + (Math.random() - 0.5) * 2, vy: 1.5 + Math.random() * 2, vz: hit.normal.z * 2 + (Math.random() - 0.5) * 2, life: 0.7, size: tough ? 0.08 : 0.1, color: col, gravity: -12 })
      }
      if (wall && Math.random() < dt * 8 * P) fx.drip.spawn({ x: p.x + hit.normal.x * 0.03, y: p.y - o.radius * 0.6, z: p.z + hit.normal.z * 0.03, vy: -0.25, life: 1.4, size: 0.07, color: '#6b6a3a', gravity: -1.2, drag: 0.5 })
      if (tough && Math.random() < dt * 5) sfx.tough()
      if (tough && !G.toughTip) {
        G.toughTip = true
        ui.toast('Tough grime! Keep scrubbing to crack it.', '#ffb36b')
      }
      if (crust && !G.crustTip && toolId() === 'sponge') {
        G.crustTip = true
        ui.toast('Calcium crust! A Scraper or Power Scrubber cracks it much faster.', '#ffb36b')
      }
    }
    return { removed, dirt }
  }

  function revealMural(at) {
    // The whole floor picture uncovered?
    if (!G.muralDone && pool.muralCells.length && pool.muralCells.every((m) => m.clean)) {
      G.muralDone = true
      const m = MURALS[muralIndex(G.variant?.mural)]
      const r = S.jobEarn('mural')
      const first = r?.first
      const got = r?.coins || 0
      G.earned += got
      hud.find({ img: thumbs['mural:' + m.id], tag: 'MURAL REVEALED!', name: m.name, sub: `+${fmt(got)} Coins${first ? ' · NEW!' : ''}` })
      sfx.treasure()
      hud.flash('rgba(255,216,74,0.35)')
      buzz([20, 40, 20])
    }
  }

  function sectionCleared(c, at) {
    G.sectionsDone++
    sfx.clearNote(G.clearIdx++)
    buzz(12)
    G.punch = Math.min(1, G.punch + 0.6)
    earn('section', { tier: G.tier }, at.x, at.y + 0.5, at.z, '#7dffb0')
    burst(at.x, at.y + 0.3, at.z, 18, ['#bff6ff', '#ffffff', '#7dffb0'], 2.5, 'glow')
    fx.waves.fire(c.center.x, c.kind === 'floor' ? c.center.y + 0.03 : at.y, c.center.z, '#7dffb0', 1.8, 0.5)
    const s = screenOf(at.x, at.y + 0.6, at.z)
    if (!s.behind) hud.word(s.x, s.y - 30, WORDS[Math.floor(Math.random() * WORDS.length)], ['#7dffb0', '#5fe0ff', '#ffd84a', '#ffffff'][G.tier] || '#7dffb0')
    revealMural(at)
  }

  function stainBroke(st) {
    G.stainsBroken++
    pool.grime.toLocal(st.k, st.u, st.v, vs)
    sfx.crack()
    buzz(28)
    G.punch = Math.min(1, G.punch + 0.4)
    // Big flakes peel off and bounce.
    for (let i = 0; i < 22 * P; i++) {
      const a = Math.random() * Math.PI * 2
      const sp = 1 + Math.random() * 2.5
      fx.bits.spawn({ x: vs.x + Math.cos(a) * st.r * 0.6, y: vs.y + 0.1, z: vs.z + Math.sin(a) * st.r * 0.6, vx: Math.cos(a) * sp, vy: 2.5 + Math.random() * 3, vz: Math.sin(a) * sp, life: 1.1, size: 0.12 + Math.random() * 0.1, color: Math.random() < 0.6 ? '#1a1f16' : '#3d4030', gravity: -14, drag: 0.6 })
    }
    burst(vs.x, vs.y + 0.2, vs.z, 10, ['#ffffff', '#ffd84a'], 2, 'glow')
    fx.waves.fire(vs.x, vs.y + 0.03, vs.z, '#ffd84a', 1.4, 0.4)
    earn('stain', { tier: G.tier }, vs.x, vs.y + 0.5, vs.z, '#ffd84a')
    const s = screenOf(vs.x, vs.y + 0.6, vs.z)
    if (!s.behind) hud.word(s.x, s.y - 40, 'CRACKED!', '#ffd84a')
  }

  // Streak bookkeeping, every frame (scrubbing = grime came off this frame).
  function updateStreak(dt, scrubbing) {
    // Shared streak: a partner scrubbing keeps the team's streak alive (and climbing).
    if (!scrubbing && coop.on && G.phase === 'scrub' && coop.activeWithin(0.5) > 0) scrubbing = true
    if (scrubbing) {
      G.streakGap = 0
      G.streakT += dt
    } else {
      G.streakGap += dt
      if (G.streakGap > STREAK_GAP && G.streakT > 0) {
        if (G.tier > 0) sfx.streakLost()
        G.streakT = 0
        G.clearIdx = 0
      }
    }
    let tier = 0
    for (let i = 0; i < STREAK.length; i++) if (G.streakT >= STREAK[i].t) tier = i
    if (tier > G.tier) {
      sfx.streak(tier)
      buzz(18)
      hud.word(window.innerWidth / 2, window.innerHeight * 0.38, STREAK[tier].word, ['#ffffff', '#7dffb0', '#5fe0ff', '#ffd84a'][tier])
    }
    G.tier = tier
    G.maxTier = Math.max(G.maxTier, tier)
    const next = STREAK[tier + 1]
    streakInfo.tier = tier
    streakInfo.mult = STREAK[tier].mult
    streakInfo.word = STREAK[tier].word
    streakInfo.k = next ? (G.streakT - STREAK[tier].t) / (next.t - STREAK[tier].t) : 1
    streakInfo.live = G.streakGap < 0.3
    hud.streak(G.streakT > 0.4 ? streakInfo : null)
    hud.edgeGlow(tier >= 2 && streakInfo.live ? (tier === 3 ? 0.9 : 0.5) : 0, tier === 3 ? '#ffd84a' : '#5fe0ff')
  }

  function useSponge(dt, t, using) {
    const reach = REACH.sponge
    const hit = pool.raycast(eyeO, eyeD, reach)
    let target = null
    let scrubbing = false
    let res = null
    if (hit) target = toWorld(v3.copy(hit.point))
    if (using && hit && hit.cell) {
      if (!drained()) {
        if (!G.warnWater) {
          G.warnWater = true
          ui.toast('Drain the pool first!', '#ff6b6b')
          sfx.error()
        }
      } else if (G.sponge >= SPONGE_CAPACITY - 0.001) {
        if (!G.warnDirty) {
          G.warnDirty = true
          sfx.error()
        }
      } else {
        if (!G.contact) {
          sfx.slap()
          vm.slap()
        }
        const turbo = !!S.state.tools.brush
        const soak = ((SPONGE_SOAK * 0.5) / (1 + (clsBonus().tank || 0) + bonus('power') * 0.3)) * (G.tut >= 0 ? TUT_SCRUB.soak : 1)
        res = scrubAt(hit, dt, { radius: brushRadius(turbo ? BRUSH.turbo : BRUSH.sponge), rate: SCRUB_TEXEL * toolPower() * (turbo ? 1.3 : 1), power: Math.min(2.5, toolPower()) })
        G.sponge = Math.min(SPONGE_CAPACITY, G.sponge + ((res.removed * pool.cells.length) / (pool.grime.totalAll || 1)) * soak)
        // Only real progress keeps the streak going (not rubbing an already clean spot).
        scrubbing = (res.removed * pool.cells.length) / (pool.grime.totalAll || 1) > dt * 0.012
        G.contact = true
        if (scrubbing && Math.random() < dt * (3 + (1 - Math.min(1, res.dirt)) * 6)) sfx.squeak()
      }
    }
    if (!scrubbing && !(using && hit && drained())) G.contact = false
    if (!using || !hit) G.lastOk = false
    if (!using) G.warnWater = G.warnDirty = false
    G.foam = Math.max(0, Math.min(1, G.foam + (scrubbing ? dt * 0.45 : -dt * 0.08)))
    scrubSound(scrubbing, { speed: Math.min(1, G.aimSpeed / 3), dirt: res ? res.dirt : 0, power: Math.min(3, toolPower() / Math.max(1, G.hard)) })
    // Drips: brown when the sponge is dirty, clear for a moment after a rinse.
    if (vm.root.visible && (G.sponge > 0.25 || G.dripClean > 0) && Math.random() < dt * (G.dripClean > 0 ? 5 : 2.5 * G.sponge) * P) {
      vm.spongeWorld(vq)
      fx.drip.spawn({ x: vq.x - OX, y: vq.y - 0.05, z: vq.z - OZ, vy: -0.5, life: 1.2, size: 0.06, color: G.dripClean > 0 ? '#bff0ff' : '#6b5a2a', gravity: -9 })
    }
    return { target, scrubbing }
  }

  function useGun(dt, t, using) {
    let sprayed = false
    aim()
    const hit = pool.raycast(eyeO, eyeD, REACH.gun)
    let target = hit ? toWorld(v3.copy(hit.point)) : null
    const wtr = aimWater(REACH.gun)
    if (wtr && (!hit || wtr.distanceTo(eyeO) < hit.dist)) target = toWorld(v3.copy(wtr))
    if (using) {
      vm.headWorld(v1)
      // Spray particles from the nozzle toward the target (or straight ahead).
      const tx = target ? target.x : v1.x + eyeD.x * 8
      const ty = target ? target.y : v1.y + eyeD.y * 8
      const tz = target ? target.z : v1.z + eyeD.z * 8
      for (let i = 0; i < 3 * P + 1; i++) {
        const k = 0.9 + Math.random() * 0.3
        fx.splash.spawn({ x: v1.x - OX, y: v1.y, z: v1.z - OZ, vx: (tx - v1.x) * k * 2.2 + (Math.random() - 0.5), vy: (ty - v1.y) * k * 2.2 + 1.5, vz: (tz - v1.z) * k * 2.2 + (Math.random() - 0.5), life: 0.45, size: 0.12, color: '#bff0ff', gravity: -6 })
      }
      soundLoop('spray', true, { freq: 3500, q: 0.6, vol: 0.12, type: 'highpass' })
      if (hit && drained() && (!wtr || wtr.distanceTo(eyeO) >= hit.dist)) {
        const r = scrubAt(hit, dt, { radius: brushRadius(BRUSH.gun), rate: SCRUB_TEXEL * 0.75 * toolPower(), power: Math.min(2.5, toolPower()) })
        sprayed = (r.removed * pool.cells.length) / (pool.grime.totalAll || 1) > dt * 0.012
        // Mist where the jet hits + a fine spray off the tiles.
        if (Math.random() < dt * 30 * P) fx.puff.spawn({ x: hit.point.x + hit.normal.x * 0.1, y: hit.point.y + 0.1, z: hit.point.z + hit.normal.z * 0.1, vx: (Math.random() - 0.5) * 1.2, vy: 0.4 + Math.random() * 0.6, vz: (Math.random() - 0.5) * 1.2, life: 0.7, size: 0.35, color: '#e8fbff', drag: 2, grow: 1.6 })
        if (Math.random() < dt * 20 * P) fx.splash.spawn({ x: hit.point.x, y: hit.point.y + 0.05, z: hit.point.z, vx: hit.normal.x * 2 + (Math.random() - 0.5) * 2, vy: 1 + Math.random() * 2, vz: hit.normal.z * 2 + (Math.random() - 0.5) * 2, life: 0.5, size: 0.09, color: '#bff0ff', gravity: -12 })
      } else G.lastOk = false
      if (wtr) {
        trash.push(wtr.x, wtr.z, 2.5, dt * 3)
        if (Math.random() < dt * 10) splash(wtr.x, wtr.y, wtr.z, 0.4)
      }
    } else {
      soundLoop('spray', false)
      G.lastOk = false
    }
    return { target, scrubbing: sprayed }
  }

  function useMagnet(dt, t, using) {
    const target = aimWater(9)
    const tw = target ? toWorld(v3.copy(target)) : null
    if (using && target) {
      G.magnetT -= dt
      if (G.magnetT <= 0) {
        G.magnetT = 1.1
        sfx.scan()
        fx.waves.fire(target.x, target.y + 0.03, target.z, '#ff5a4e', 5, 0.6)
        let n = 0
        for (let i = 0; i < 10; i++) {
          const it = trash.nearest(target.x, target.z, 4.5, hazards?.covers)
          if (!it || G.netItems + it.size > capacity()) break
          trash.collect(it)
          G.netItems += it.size
          G.collected++
          n++
        }
        if (n) sfx.pickup(Math.min(7, n))
        else if (G.netItems >= capacity()) ui.toast('Your net is full!', '#ff6b6b')
      }
    }
    return { target: tw }
  }

  // --- Scrubber slot: pole brush, scraper, power scrubber ---------------------------------------------------
  const slotPower = (id) => (TOOLS.find((x) => x.id === id)?.power || 1) * (typeof S.franchisePower === 'function' ? S.franchisePower() : 1) * (1 + bonus('power')) * (1 + (clsBonus().area || 0))
  const slotRadius = (base, pw) => Math.min(1.2, base * (1 + (Math.sqrt(pw) - 1) * 0.6))
  const shareOf = (removed) => (removed * pool.cells.length) / (pool.grime.totalAll || 1)
  function scrubberSoundsOff() {
    toolScrub(null, false)
    hum('motor', false, { freq: 60 })
    hum('robot', false)
    soundLoop('foamHiss', false)
    soundLoop('rinse', false)
  }
  function useScrubber(dt, t, using, id) {
    const f = SCRUBBERS[id]
    const hit = pool.raycast(eyeO, eyeD, REACH[id])
    const target = hit ? toWorld(v3.copy(hit.point)) : null
    let scrubbing = false
    let res = null
    let normal = null
    let touching = false
    if (using && hit && hit.cell) {
      if (!drained()) {
        if (!G.warnWater) {
          G.warnWater = true
          ui.toast('Drain the pool first!', '#ff6b6b')
          sfx.error()
        }
      } else {
        if (!G.contact) sfx.slap()
        const pw = slotPower(id)
        res = scrubAt(hit, dt, { radius: slotRadius(BRUSH[id], pw), rate: SCRUB_TEXEL * f.rate * pw, power: Math.min(10, f.tough * Math.min(2.5, pw)), algae: f.algae })
        scrubbing = shareOf(res.removed) > dt * 0.012
        touching = true
        normal = hit.normal
        const p = hit.point
        const n = hit.normal
        // Per-tool flavour: bristle flicks, calcium chips, flung foam.
        if (id === 'poleBrush' && Math.random() < dt * 14 * P) fx.splash.spawn({ x: p.x + n.x * 0.1, y: p.y + 0.1, z: p.z + n.z * 0.1, vx: n.x * 1.5 + (Math.random() - 0.5) * 2, vy: 1.5 + Math.random() * 1.5, vz: n.z * 1.5 + (Math.random() - 0.5) * 2, life: 0.5, size: 0.06, color: '#bff0ff', gravity: -12 })
        if (id === 'scraper' && G.tough && Math.random() < dt * 30 * P) fx.bits.spawn({ x: p.x + n.x * 0.06, y: p.y + 0.08, z: p.z + n.z * 0.06, vx: n.x * 2 + (Math.random() - 0.5) * 2.5, vy: 1 + Math.random() * 2.5, vz: n.z * 2 + (Math.random() - 0.5) * 2.5, life: 0.8, size: 0.035 + Math.random() * 0.035, color: Math.random() < 0.6 ? '#f2efe6' : '#cfc8b4', gravity: -14 })
        if (id === 'powerScrubber' && Math.random() < dt * 40 * P) {
          // Flung tangentially off the spinning disc.
          vs.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5)
          vs.addScaledVector(n, -vs.dot(n)).normalize()
          const sp = 3 + Math.random() * 2.5
          const r = slotRadius(BRUSH[id], pw) * 0.8
          fx.foam.spawn({ x: p.x + vs.x * r + n.x * 0.08, y: p.y + vs.y * r + n.y * 0.08, z: p.z + vs.z * r + n.z * 0.08, vx: vs.x * sp + n.x * 1.5, vy: vs.y * sp + 1.5 + n.y, vz: vs.z * sp + n.z * 1.5, life: 1.2 + Math.random(), size: 0.06 + Math.random() * 0.08, color: sudsColor(), gravity: -7, drag: 1.2 })
        }
        if (scrubbing && id === 'poleBrush' && Math.random() < dt * 2) sfx.squeak()
      }
    }
    G.contact = touching
    if (!using || !hit) G.lastOk = false
    if (!using) G.warnWater = false
    toolScrub(id, touching, { speed: Math.min(1, G.aimSpeed / 3), dirt: res ? res.dirt : 0 })
    if (id === 'powerScrubber') {
      // Motor whine: free-spinning high, bogs down under load (more on thick grime).
      const load = touching ? 0.6 + Math.min(1, res ? res.dirt : 0) * 0.4 : 0
      hum('motor', using, { freq: using ? 210 - load * 70 + Math.sin(t * 30) * 3 : 60, vol: 0.045 + load * 0.015, cutoff: 1400 + (1 - load) * 1400 })
    }
    return { target, scrubbing, normal }
  }

  // --- Foam cannon: coat a patch, let it soak, one rinse sweep washes the whole patch -----------------
  const patches = []
  const patchGeo = new CircleGeometry(1, 28)
  let foamTex = null
  function foamTexture() {
    if (foamTex) return foamTex
    const c = document.createElement('canvas')
    c.width = c.height = 128
    const g = c.getContext('2d')
    for (let i = 0; i < 260; i++) {
      const a = Math.random() * Math.PI * 2
      const r = Math.pow(Math.random(), 0.6) * 54
      const x = 64 + Math.cos(a) * r
      const y = 64 + Math.sin(a) * r
      const s = 3 + Math.random() * 9 * (1 - r / 70)
      g.fillStyle = `rgba(255,255,255,${0.55 + Math.random() * 0.45})`
      g.beginPath()
      g.arc(x, y, s, 0, Math.PI * 2)
      g.fill()
      g.strokeStyle = 'rgba(190,225,245,0.8)'
      g.lineWidth = 1
      g.stroke()
    }
    foamTex = new CanvasTexture(c)
    foamTex.colorSpace = SRGBColorSpace
    return foamTex
  }
  function patchAt(p, n) {
    let best = null
    let bd = FOAM.radius * 0.95
    for (const pt of patches) {
      if (pt.n.dot(n) < 0.9) continue
      const d = pt.p.distanceTo(p)
      if (d < bd) {
        bd = d
        best = pt
      }
    }
    return best
  }
  function newPatch(p, n) {
    const m = new Mesh(patchGeo, new MeshStandardMaterial({ map: foamTexture(), transparent: true, depthWrite: false, roughness: 0.4, emissive: '#d8f2ff', emissiveIntensity: 0.15, polygonOffset: true, polygonOffsetFactor: -2 }))
    m.renderOrder = 2
    root.add(m)
    return newPatchFrom({ p: new Vector3(), n: new Vector3(), coat: 0, soak: 0, mesh: m, spin: Math.random() * 6 }, p, n)
  }
  function clearPatches() {
    for (const pt of patches) {
      pt.mesh.visible = false
      spare.push(pt)
    }
    patches.length = 0
  }
  function updatePatches(dt, t) {
    for (let i = patches.length - 1; i >= 0; i--) {
      const pt = patches[i]
      if (pt.coat >= 1 && !pt.rinsing) pt.soak += dt
      const ripe = pt.coat >= 1 && pt.soak >= FOAM.soak
      const k = pt.rinsing ? Math.max(0, pt.coat) : 0.25 + 0.75 * Math.min(1, pt.coat)
      pt.mesh.scale.setScalar(FOAM.radius * k * (ripe ? 1 + Math.sin(t * 4 + pt.spin) * 0.025 : 1))
      pt.mesh.material.opacity = pt.rinsing ? Math.max(0, pt.coat) : 0.55 + 0.45 * Math.min(1, pt.coat)
      if (ripe && !pt.rinsing && Math.random() < dt * 3 * P) fx.glow.spawn({ x: pt.p.x + pt.n.x * 0.15 + (Math.random() - 0.5) * FOAM.radius, y: pt.p.y + pt.n.y * 0.15 + 0.1, z: pt.p.z + pt.n.z * 0.15 + (Math.random() - 0.5) * FOAM.radius, vy: 0.5, life: 0.6, size: 0.35, color: '#e6d8ff' })
      if (pt.rinsing && pt.coat <= 0) {
        pt.mesh.visible = false
        patches.splice(i, 1)
        spare.push(pt) // reused by the next patch
      }
    }
  }
  const spare = []
  function useFoam(dt, t, using) {
    const hit = pool.raycast(eyeO, eyeD, REACH.foamCannon)
    const target = hit ? toWorld(v3.copy(hit.point)) : null
    let scrubbing = false
    let mode = null
    if (using) {
      if (hit && hit.cell && !drained() && !G.warnWater) {
        G.warnWater = true
        ui.toast('Drain the pool first!', '#ff6b6b')
        sfx.error()
      }
      if (hit && hit.cell && drained()) {
        let pt = patchAt(hit.point, hit.normal)
        if (pt && pt.coat >= 1 && pt.soak >= FOAM.soak) {
          // Rinse: the jet washes the whole soaked patch at once.
          mode = 'rinse'
          if (!pt.rinsing) {
            pt.rinsing = true
            sfx.splash(0.6)
          }
          G.lastOk = false
          const pw = slotPower('foamCannon')
          const res = scrubAt({ point: pt.p, normal: pt.n }, dt, { radius: FOAM.radius * 1.15, rate: FOAM.rinse * pw, power: Math.min(10, FOAM.tough * Math.min(2.5, pw)) })
          G.lastOk = false
          scrubbing = shareOf(res.removed) > dt * 0.012 || pt.coat > 0
          pt.coat -= dt * FOAM.fade
          for (let i = 0; i < 3 * P; i++) {
            const a = Math.random() * Math.PI * 2
            fx.splash.spawn({ x: pt.p.x + pt.n.x * 0.05 + Math.cos(a) * FOAM.radius * 0.7, y: pt.p.y + 0.05, z: pt.p.z + pt.n.z * 0.05 + Math.sin(a) * FOAM.radius * 0.7, vx: Math.cos(a) * 2 + pt.n.x * 2, vy: 1 + Math.random() * 2, vz: Math.sin(a) * 2 + pt.n.z * 2, life: 0.5, size: 0.1, color: '#bff0ff', gravity: -12 })
          }
        } else {
          // Coat: build (or thicken) a patch where it lands.
          mode = 'foam'
          if (!pt) pt = spare.length ? newPatchFrom(spare.pop(), hit.point, hit.normal) : newPatch(hit.point, hit.normal)
          if (pt.coat < 1) {
            pt.coat = Math.min(1, pt.coat + dt / FOAM.coat)
            if (pt.coat >= 1) sfx.pop()
          }
        }
      } else mode = 'foam'
      // Stream from the nozzle: fat foam blobs, or a clear rinse jet.
      vm.headWorld(v1)
      const tx = target ? target.x : v1.x + eyeD.x * 8
      const ty = target ? target.y : v1.y + eyeD.y * 8
      const tz = target ? target.z : v1.z + eyeD.z * 8
      const pool_ = mode === 'rinse' ? fx.splash : fx.foam
      for (let i = 0; i < (mode === 'rinse' ? 3 : 2) * P + 1; i++) {
        const k = 0.9 + Math.random() * 0.3
        pool_.spawn({ x: v1.x - OX, y: v1.y, z: v1.z - OZ, vx: (tx - v1.x) * k * 2 + (Math.random() - 0.5), vy: (ty - v1.y) * k * 2 + 1.4, vz: (tz - v1.z) * k * 2 + (Math.random() - 0.5), life: 0.5, size: mode === 'rinse' ? 0.12 : 0.12 + Math.random() * 0.1, color: mode === 'rinse' ? '#bff0ff' : '#ffffff', gravity: -6 })
      }
    }
    soundLoop('foamHiss', mode === 'foam', { freq: 900, q: 0.6, vol: 0.11, type: 'lowpass', rate: 0.7 })
    soundLoop('rinse', mode === 'rinse', { freq: 3200, q: 0.6, vol: 0.14, type: 'highpass' })
    if (!using) {
      G.lastOk = false
      G.warnWater = false
    }
    return { target, scrubbing }
  }
  function newPatchFrom(pt, p, n) {
    if (patches.length >= FOAM.max) {
      const old = patches.shift()
      old.mesh.visible = false
      spare.push(old)
    }
    pt.p.copy(p)
    pt.n.copy(n)
    pt.coat = 0
    pt.soak = 0
    pt.rinsing = false
    pt.mesh.position.copy(p).addScaledVector(n, 0.025)
    pt.mesh.quaternion.setFromUnitVectors(v2.set(0, 0, 1), n)
    pt.mesh.rotateZ(pt.spin)
    pt.mesh.visible = true
    patches.push(pt)
    return pt
  }

  // --- Auto robot cleaner: crawls the drained floor and scrubs on its own --------------------------------------
  const robo = { on: false, model: null, x: 0, z: 0, heading: 0, goal: null, tgt: null, retarget: 0, coinAcc: 0, stuck: 0 }
  const UP = new Vector3(0, 1, 0)
  const roboDown = new Vector3(0, -1, 0)
  const roboO = new Vector3()
  // Is (x, z) plain basin floor (not a step, not outside)?
  function floorAt(x, z) {
    if (!pool.inside(x, z, -0.45)) return false
    roboO.set(x, -0.3, z)
    const h = pool.raycast(roboO, roboDown, 5)
    return !!h && h.normal.y > 0.5 && h.point.y < pool.floorY + 0.05
  }
  function robotOff() {
    robo.on = false
    robo.goal = null
    robo.tgt = null
    if (robo.model) robo.model.visible = false
    hum('robot', false)
  }
  function robotDeploy() {
    if (!robo.model) {
      robo.model = itemModel('roboCleaner')
      robo.model.scale.setScalar(0.9)
      root.add(robo.model)
    }
    // Start on the floor point nearest the player (else the middle of the basin).
    const p = local(v2)
    let x = Math.max(POOL.x0 + 1, Math.min(POOL.x1 - 1, p.x))
    let z = Math.max(POOL.z0 + 1, Math.min(POOL.z1 - 1, p.z))
    if (!floorAt(x, z)) {
      x = (POOL.x0 + POOL.x1) / 2
      z = (POOL.z0 + POOL.z1) / 2
    }
    Object.assign(robo, { on: true, x, z, heading: Math.random() * 6.28, goal: null, tgt: null, retarget: 0, stuck: 0 })
    robo.model.visible = true
    fx.waves.fire(x, pool.floorY + 0.05, z, '#5fe0a8', 2, 0.5)
    burst(x, pool.floorY + 0.4, z, 14, ['#5fe0a8', '#ffffff'], 2.5, 'glow')
    sfx.join()
    ui.toast('Robot Cleaner deployed! It scrubs the floor on its own.', '#7dffb0')
  }
  function pickRobotTarget() {
    let best = null
    let bd = Infinity
    for (const c of pool.cells) {
      if (c.clean || c.kind !== 'floor') continue
      let d = (c.center.x - robo.x) ** 2 + (c.center.z - robo.z) ** 2
      d += (d < 2 ? 40 : 0) + Math.random() * 12 // not the one it is sitting on
      if (d < bd) {
        bd = d
        best = c
      }
    }
    if (!best) return null
    return { x: best.center.x + (Math.random() - 0.5) * 1.2, z: best.center.z + (Math.random() - 0.5) * 1.2, cell: best }
  }
  function updateRobot(dt, t) {
    const owned = !!(S.state.tools || {}).roboCleaner
    if (!robo.on) {
      if (owned && G.phase === 'scrub' && drained()) robotDeploy()
      return
    }
    if (G.phase !== 'scrub' || !drained()) return robotOff()
    // Like a real pool robot: long straight runs, a new heading (toward some dirty floor
    // section) whenever it bumps a wall or the steps. A spot picked with the remote wins.
    let want = null
    if (robo.goal) {
      const dx = robo.goal.x - robo.x
      const dz = robo.goal.z - robo.z
      if (Math.hypot(dx, dz) < 0.4) robo.goal = null
      else want = Math.atan2(dx, dz)
    } else if (robo.tgt) want = robo.tgt.h
    let speed = 0
    if (want !== null) {
      let diff = want - robo.heading
      diff = Math.atan2(Math.sin(diff), Math.cos(diff))
      robo.heading += Math.max(-1, Math.min(1, diff * 3)) * ROBOT.turn * dt
      speed = ROBOT.speed * Math.max(0.2, Math.cos(Math.min(Math.PI / 2, Math.abs(diff))))
    }
    robo.retarget -= dt
    if (!robo.goal && (!robo.tgt || robo.retarget <= 0)) {
      const c = pickRobotTarget()
      robo.tgt = c ? { h: Math.atan2(c.x - robo.x, c.z - robo.z) } : null
      robo.retarget = 8 + Math.random() * 6
    }
    if (!robo.goal && !robo.tgt) robo.heading += dt * 0.8 // nothing left on the floor: a happy spin
    const nx = robo.x + Math.sin(robo.heading) * speed * dt
    const nz = robo.z + Math.cos(robo.heading) * speed * dt
    if (speed > 0 && floorAt(nx + Math.sin(robo.heading) * 0.45, nz + Math.cos(robo.heading) * 0.45)) {
      robo.x = nx
      robo.z = nz
      robo.stuck = 0
    } else if (speed > 0 && robo.stuck <= 0) {
      // Bumped: back off a touch and head for another dirty patch (or just turn around).
      robo.stuck = 0.6
      const c = pickRobotTarget()
      const h = c ? Math.atan2(c.x - robo.x, c.z - robo.z) : robo.heading + Math.PI * (0.6 + Math.random() * 0.6)
      robo.tgt = { h }
      robo.retarget = 8 + Math.random() * 6
      if (robo.goal) robo.goal = null
    }
    robo.stuck = Math.max(0, robo.stuck - dt)
    const fy = pool.floorY
    robo.model.position.set(robo.x, fy + 0.17 + Math.abs(Math.sin(t * 9)) * 0.01, robo.z)
    robo.model.rotation.set(0, robo.heading - Math.PI / 2, Math.sin(t * 13) * 0.01)
    // Scrub under the brush roller at its nose.
    vs.set(robo.x + Math.sin(robo.heading) * 0.3, fy, robo.z + Math.cos(robo.heading) * 0.3)
    const r = pool.grime.stamp(vs, UP, BRUSH.robot, SCRUB_TEXEL * ROBOT.rate * Math.sqrt(toolPower()) * dt, { power: 1.5 })
    const removed = r.removed
    const broke = r.broke.slice()
    const cleared = r.cleared.slice()
    for (const st of broke) stainBroke(st)
    for (const c of cleared) sectionCleared(c, vs)
    robo.coinAcc += shareOf(removed) * SECTION_COINS * 0.5 * ROBOT.coins * collectionMult()
    if (robo.coinAcc >= 1) {
      const c = Math.floor(robo.coinAcc)
      robo.coinAcc -= c
      earn('scrub', { n: c }, robo.x, fy + 0.7, robo.z, '#7dffb0')
    }
    leaves.sweep(vs.x, vs.z, BRUSH.robot * 1.2, (l) => fx.bits.spawn({ x: l.x, y: fy + 0.05, z: l.z, vx: (Math.random() - 0.5) * 2, vy: 1.5 + Math.random(), vz: (Math.random() - 0.5) * 2, life: 0.8, size: 0.18, color: l.col, gravity: -9, drag: 1.5 }))
    if (removed > 0 && Math.random() < dt * 10 * P) fx.foam.spawn({ x: vs.x + (Math.random() - 0.5) * 0.6, y: fy + 0.03, z: vs.z + (Math.random() - 0.5) * 0.6, vy: 0.02, life: 1.5 + Math.random(), size: 0.05 + Math.random() * 0.06, color: '#ffffff', drag: 2 })
    // Motor hum, louder the closer you are.
    const p = local(v2)
    const near = Math.max(0, 1 - Math.hypot(p.x - robo.x, p.z - robo.z, p.y - fy) / 14)
    hum('robot', near > 0.01, { freq: 95 + speed * 30 + Math.sin(t * 6) * 2, vol: 0.035 * near, cutoff: 700 })
  }
  function useRobotRemote(dt, t, using) {
    const hit = pool.raycast(eyeO, eyeD, REACH.roboCleaner)
    const onFloor = hit && hit.normal.y > 0.5 && hit.point.y < pool.floorY + 0.05
    const target = onFloor ? toWorld(v3.copy(hit.point)) : null
    if (using) {
      if (!drained()) {
        if (!G.warnWater) {
          G.warnWater = true
          ui.toast('Drain the pool first: the robot works on the dry floor.', '#ff6b6b')
          sfx.error()
        }
      } else if (onFloor) {
        if (!robo.on) robotDeploy()
        const gx = hit.point.x
        const gz = hit.point.z
        if (!robo.goal || Math.hypot(robo.goal.x - gx, robo.goal.z - gz) > 0.6) {
          robo.goal = { x: gx, z: gz }
          fx.waves.fire(gx, pool.floorY + 0.04, gz, '#5fe0a8', 1.2, 0.4)
          sfx.scan()
        }
      }
    } else G.warnWater = false
    return { target }
  }

  // --- Phase logic + objective text -------------------------------------------------------------------------------
  const nearestDirty = (p) => {
    let best = null
    let bd = Infinity
    for (const c of pool.cells) {
      if (c.clean) continue
      const d = (c.center.x - p.x) ** 2 + (c.center.z - p.z) ** 2 + (c.center.y - p.y) ** 2 * 0.3
      if (d < bd) {
        bd = d
        best = c
      }
    }
    return best
  }
  const touch = () => document.body.classList.contains('touch-ui')

  // The tutorial's steps (the first job only), each one a step of the FTUE funnel.
  const TUT_STEPS = [null, 'AtPool', 'NetEquipped', 'TrashScooped', 'BinEmptied', 'TrashCleared']
  function setTut(n) {
    G.tut = n
    if (TUT_STEPS[n]) analytics.ftue(TUT_STEPS[n])
  }

  function objective(p) {
    // -> { text, goal: {x, z, y?, icon} | null, pulse }
    const full = G.netItems >= capacity()
    const tool = toolId()
    if (G.phase === 'trash') {
      if (G.tut === 0) {
        if (pool.inside(p.x, p.z, 4.5)) setTut(1)
        else return { text: 'Follow the arrows to the pool.', goal: { x: 0, z: POOL.z0 - 2.6, icon: 'drop' } }
      }
      if (G.tut === 1) {
        if (tool === 'net') setTut(2)
        else return { text: touch() ? 'Tap the Net to equip it.' : 'Press 1 to equip your Net.', pulse: 'net' }
      }
      if (full) return { text: `Your net is full. Follow the arrows to the trash bin. ${touch() ? 'Hold EMPTY' : 'Hold E'} to empty your net.`, goal: { x: BIN.x, z: BIN.z + 1.4, y: 1.7, icon: 'bin' } }
      if (G.tut === 2) {
        const it = trash.nearest(p.x, p.z, 50)
        return { text: `${touch() ? 'Hold USE' : 'Hold the left mouse button'} while aiming at litter. ${Math.min(3, G.collected)}/3 collected.`, mark: it ? { x: it.x, y: it.y + 0.8, z: it.z, icon: 'bag' } : null, pulse: tool !== 'net' ? 'net' : null }
      }
      if (G.tut === 3) return { text: `Take your litter to the trash bin. ${touch() ? 'Hold EMPTY' : 'Hold E'} to empty it.`, goal: { x: BIN.x, z: BIN.z + 1.4, y: 1.7, icon: 'bin' } }
      if (trash.remaining === 0) {
        if (G.netItems > 0) return { text: 'All the trash is out! Empty your net at the trash bin.', goal: { x: BIN.x, z: BIN.z + 1.4, y: 1.7, icon: 'bin' } }
        G.phase = 'drain'
        sfx.win(false)
        hud.flash('rgba(125,255,176,0.3)')
        ui.toast('Trash cleared! Time to drain the pool.', '#7dffb0')
      } else return { text: G.tut === 4 ? 'Great! Keep scooping until every piece of trash is gone.' : 'Scoop up all the floating trash!', goal: null, pulse: tool ? null : 'net' }
    }
    if (G.phase === 'drain') {
      if (G.tut >= 0 && G.tut < 5) setTut(5)
      const nearValve = Math.hypot(p.x - (SHED.x + 0.95), p.z - SHED.z) < 2.6
      if (nearValve) return { text: `${touch() ? 'Tap DRAIN POOL' : 'Press E'} to open the drain valve.`, mark: { x: SHED.x + 0.95, y: 1.9, z: SHED.z, icon: 'drop' } }
      return { text: 'Open the water valve beside the pool to drain it.', goal: { x: SHED.x + 0.4, z: SHED.z, y: 1.4, icon: 'drop' } }
    }
    if (G.phase === 'draining') return { text: 'Draining the pool...' }
    if (G.phase === 'scrub') {
      if (tool !== 'sponge' && tool !== 'gun') return { text: touch() ? 'Tap the Sponge to equip it.' : 'Press 2 to equip your Sponge.', pulse: 'sponge' }
      if (tool === 'sponge' && G.sponge >= SPONGE_CAPACITY - 0.001) {
        const bp = bucket.position
        if (G.bucketDirt >= 0.999) {
          const near = Math.hypot(p.x - TAP.x, p.z - TAP.z - 0.4) < 2.2
          if (!G.carrying && Math.hypot(p.x - bp.x, p.z - bp.z) > 2.6) return { text: 'The bucket water is filthy. Grab the bucket and take it to the garden tap.', goal: { x: bp.x, z: bp.z, y: bp.y + 1.3, icon: 'bucket' } }
          if (near) return { text: `${touch() ? 'Hold REFILL' : 'Hold E'} to refill the bucket with fresh water.` }
          return { text: `${G.carrying ? 'Carry' : 'Hold F to pick up'} the bucket to the garden tap and refill it.`, goal: { x: TAP.x, z: TAP.z + 0.6, y: 1.4, icon: 'tap' } }
        }
        if (G.carrying) return { text: `${touch() ? 'Hold RINSE' : 'Hold E'} to rinse your sponge.` }
        if (Math.hypot(p.x - bp.x, p.z - bp.z) < 2.6) return { text: `${touch() ? 'Hold RINSE' : 'Hold E'} to rinse your sponge.` }
        return { text: 'Your sponge is dirty. Follow the arrows to the water bucket.', goal: { x: bp.x, z: bp.z, y: bp.y + 1.3, icon: 'bucket' } }
      }
      if (G.autoT >= 0) return { text: 'Great job! The rest of the pool is sparkling clean on its own...' }
      const c = nearestDirty(p)
      G.hiCell = c
      if (!c) return { text: '' }
      const left = scrubGoal() - G.sectionsDone
      const tip =
        G.sectionsDone < 2 && G.tut >= 0
          ? `${touch() ? 'Hold USE' : 'Hold the left mouse button'} on the highlighted dirt to clean it.`
          : G.tut >= 0
            ? `Scrub ${left} more section${left === 1 ? '' : 's'}, then the rest sparkle clean on their own!`
            : G.sponge > 0.6 && !G.carrying
              ? 'Tip: hold F at the bucket to carry it with you.'
              : 'Scrub every dirty section of the pool!'
      const inPool = pool.inside(p.x, p.z) && p.y < -0.3
      // Point the marker at the grime still left in that section (refreshed a few times a second).
      if (G.hiT <= 0 || G.hiCellId !== c.i) {
        G.hiT = 0.4
        G.hiCellId = c.i
        if (!pool.grime.dirtiest(c.i, G.hiPoint)) G.hiPoint.copy(c.center)
      }
      const hp = G.hiPoint
      return { text: tip, mark: { x: hp.x + c.normal.x * 0.3, y: hp.y + (c.kind === 'floor' ? 0.6 : 0.2), z: hp.z + c.normal.z * 0.3, icon: 'sponge' }, goal: inPool ? null : { x: POOL.x0 - 1.2, z: (STEPS.z0 + STEPS.z1) / 2 + 0.5, icon: 'sponge', y: 0.8 } }
    }
    if (G.phase === 'refill') return { text: 'Sparkling clean! Refilling the pool...' }
    return { text: '' }
  }

  // Sections the player scrubs themselves: all of them, but only TUT_SCRUB.goal on the first job.
  const scrubGoal = () => (G.tut >= 0 ? Math.min(pool.cells.length, Math.ceil(pool.cells.length * TUT_SCRUB.goal)) : pool.cells.length)
  // First job: funnel marks inside the scrub step (first section, 25/50/75 % of the goal), and once
  // the goal is reached the remaining sections sparkle clean one after another (no Coins for them;
  // co-op partners get them too, so the team finishes together).
  const SCRUB_MARKS = [
    [0, 'Scrub01'],
    [0.25, 'Scrub25'],
    [0.5, 'Scrub50'],
    [0.75, 'Scrub75'],
  ]
  function tutorialScrub(dt) {
    const goal = scrubGoal()
    while (G.scrubMark < SCRUB_MARKS.length && G.sectionsDone >= Math.max(1, Math.ceil(goal * SCRUB_MARKS[G.scrubMark][0]))) analytics.ftueSub('Drained', SCRUB_MARKS[G.scrubMark++][1])
    if (G.sectionsDone < goal) return
    if (G.autoT < 0) {
      G.autoT = 0.6
      sfx.win(false)
      hud.flash('rgba(125,255,176,0.3)')
      ui.toast('Amazing scrubbing! The rest of the pool sparkles clean.', '#7dffb0')
      pool.highlight(null)
      G.hiCell = null
      return
    }
    G.autoT -= dt
    while (G.autoT <= 0) {
      G.autoT += TUT_SCRUB.autoEvery
      const i = pool.cells.findIndex((c) => !c.clean)
      if (i < 0) return
      pool.grime.finishCell(i)
      coop.clear(i)
      teamSection(pool.cells[i])
    }
  }

  function startRefill() {
    G.phase = 'refill'
    if (G.tut >= 0) analytics.ftue('Scrubbed')
    G.refillT = 0
    G.cineT = 0
    pool.highlight(null)
    pool.setLights(true)
    G.hiCell = null
    scrubSound(false)
    soundLoop('spray', false)
    hud.streak(null)
    hud.edgeGlow(0)
    hud.root.classList.add('cine')
    vm.root.visible = false
    setSpace(0)
    // Anyone still inside climbs out first.
    const p = local(v1)
    if (pool.inside(p.x, p.z, 0.2) && p.y < -0.2) {
      resetPlayer({ x: POOL.x0 - 1.6 + OX, y: 0.1, z: (POOL.z0 + POOL.z1) / 2 + OZ }, Math.PI / 2)
      syncYawToPlayer()
    }
    setBarrier(true)
    sfx.win(true)
    hud.flash('rgba(255,255,255,0.7)')
    // The finish celebration (cheer cosmetics: more, bigger and higher bursts).
    const cheer = lookOf('cheer')?.id
    const bursts = cheer === 'cheer:fireworks' ? 14 : cheer === 'cheer:confetti' ? 10 : 6
    for (let i = 0; i < bursts; i++) setTimeout(() => {
      const x = POOL.x0 + Math.random() * (POOL.x1 - POOL.x0)
      const z = POOL.z0 + Math.random() * (POOL.z1 - POOL.z0)
      const up = cheer === 'cheer:fireworks' ? 4 + Math.random() * 4 : 0.5
      burst(x, up, z, cheer ? 45 : 30, ['#ff4d6d', '#ffd84a', '#4dd8ff', '#7dff8a', '#c77dff', '#ffffff'], cheer === 'cheer:fireworks' ? 9 : 6)
      if (cheer === 'cheer:confetti') burst(x, 2.5, z, 40, ['#ff9bd2', '#ffe27a', '#9fe8ff'], 4, 'bits')
      sfx.sparkle()
    }, 250 * i)
  }

  const STAR_SVG = '<svg class="star" viewBox="0 0 100 100"><path d="M50 6 L62 36 L94 38 L69 59 L78 91 L50 73 L22 91 L31 59 L6 38 L38 36 Z" fill="#ffd23f" stroke="#0d1b3d" stroke-width="6" stroke-linejoin="round"/><path d="M50 20 L57 38 L40 40 Z" fill="#fff7c2"/></svg>'
  function complete() {
    if (G.phase === 'done') return
    G.phase = 'done'
    G.completions = (G.completions || 0) + 1
    const li = Math.max(0, LOCATIONS.findIndex((l) => l.id === job.location?.id))
    // Stars: clean (always), speed (under par), streak (reached x3).
    const par = G.variant?.par ?? PAR_TIME[Math.min(li, PAR_TIME.length - 1)]
    const starSpeed = G.time <= par
    const starStreak = G.maxTier >= 3
    const stars = 1 + (starSpeed ? 1 : 0) + (starStreak ? 1 : 0)
    G.stars = stars
    // Finishing together: +20 % of the job pay per partner still in the pool.
    const team = coop.on ? coop.partners : 0
    const friends = coop.on ? coop.partnerAccounts : []
    const teamNames = team ? coop.partnerNames.join(', ') : ''
    // Pays the job, records it and unlocks the next pool (rules.js jobFinish).
    const paid = S.jobFinish({ time: G.time, maxTier: G.maxTier }, team) || { bonus: 0, teamBonus: 0 }
    const { bonus, teamBonus, wins = 0, firstWin = false, dailyBonus = false, late = false, mastery = null } = paid
    const contract = G.contract || CONTRACTS[0]
    const mastLine = mastery?.gained?.length ? `<div class="lv-res-row lv-mastery"><span>★ Mastery +${mastery.gained.length} <span class="why">(${mastery.stars}/10)</span></span><b>${mastery.reward ? `+${fmt(mastery.reward.wins)} Wins` : ''}</b></div>` : ''
    G.earned += bonus + teamBonus
    // Weekly city leaderboard (not the tutorial). A server keeping the player records it itself.
    const reported = G.tut < 0 && job.location?.id ? (S.serverRun() ? true : reportJob(job.location.id, G.time, stars)) : false
    const firstTime = G.tut >= 0
    if (firstTime) analytics.ftue('JobComplete')
    sfx.levelUp()
    ui.fly(window.innerWidth / 2, window.innerHeight * 0.5, 18, 'coin')
    const mm = String(Math.floor(G.time / 60)).padStart(2, '0')
    const ss = String(Math.floor(G.time % 60)).padStart(2, '0')
    const pm = `${Math.floor(par / 60)}:${String(par % 60).padStart(2, '0')}`
    const earned = G.earned
    ui.open({
      title: 'POOL SPARKLING!',
      accent: '#2fc6ff',
      leave: () => end(true),
      render(body) {
        const c = ui.el('div', 'card')
        c.style.margin = '0 auto'
        c.style.maxWidth = '440px'
        c.innerHTML = `<div class="c-name" style="font-size:26px;text-align:center">${job.location?.name || 'Backyard Pool'}</div>
          <div class="lv-stars">${STAR_SVG}${STAR_SVG}${STAR_SVG}</div>
          <div class="lv-res-row"><span>⭐ Clean pool</span><b>✔</b></div>
          <div class="lv-res-row"><span>⏱ ${mm}:${ss} <span class="why">(par ${pm})</span></span><b>${starSpeed ? '⭐' : '—'}</b></div>
          <div class="lv-res-row"><span>🔥 Best streak x${STREAK[G.maxTier].mult} <span class="why">(reach x3)</span></span><b>${starStreak ? '⭐' : '—'}</b></div>
          <div class="lv-res-row"><span>🗑 Trash collected</span><b>${G.collected}</b></div>
          <div class="lv-res-row"><span>🧽 Sections · stains cracked</span><b>${G.sectionsDone} · ${G.stainsBroken}</b></div>
          <div class="lv-res-row"><span>🎁 Job bonus${stars > 1 ? ` (x${[1, 1.25, 1.5][stars - 1]} stars)` : ''}${dailyBonus ? ' <span class="why">(Daily Pool bonus)</span>' : ''}</span><b>+${fmt(bonus)}</b></div>
          ${contract.id !== 'normal' ? `<div class="lv-res-row"><span>📜 ${contract.name} contract</span><b>${late ? 'too slow · x1' : `x${contract.pay} pay`}</b></div>` : ''}
          ${mastLine}
          ${firstWin ? '<div class="lv-res-row lv-first"><span>🌅 First win of the day</span><b>x2 pay</b></div>' : ''}
          ${wins ? `<div class="lv-res-row"><span>🏆 Wins earned</span><b>+${fmt(wins)}</b></div>` : ''}
          ${team ? `<div class="lv-res-row"><span>🤝 Finished together <span class="why">(${teamNames})</span></span><b>+${fmt(teamBonus)}</b></div>` : ''}
          ${reported ? '<div class="lv-res-row lv-city"><span>🏙 City this week</span><b class="city-rank">…</b></div>' : ''}
          <div class="lv-res-big">💰 <span class="cnt">0</span> Coins</div>
          ${G.found.length ? `<div class="lv-res-finds">${G.found.map((id) => `<img alt="" src="${thumbs[id] || ''}"/>`).join('')}</div>` : ''}
          ${firstTime ? '<div class="c-desc" style="color:#2f8f4a;font-weight:700;text-align:center">Tutorial complete! Join a party at the depot for your next job.</div>' : ''}`
        body.appendChild(c)
        // "Add friend" for the players who were in the pool with you.
        if (bloxity.canAddFriends()) {
          for (const p of friends) {
            const b = ui.el('button', 'buy lv-friend')
            b.textContent = `+ Add ${p.name}`
            ui.tap(b, async () => {
              b.disabled = true
              const r = await bloxity.sendFriendRequest(p.id)
              b.textContent = r.success ? (r.status === 'accepted' ? `${p.name} is now your friend` : 'Request sent') : r.error || 'Could not send'
              b.disabled = !!r.success
            })
            c.appendChild(b)
          }
        }
        // City rank arrives with the server's fresh board.
        const cr = c.querySelector('.city-rank')
        if (cr) {
          const show = (b) => {
            if (!cr.isConnected) return off()
            const f = rankOf(b.fastest)
            const st = rankOf(b.stars)
            cr.textContent = f || st ? `${f ? `#${f} fastest` : ''}${f && st ? ' · ' : ''}${st ? `#${st} stars` : ''}` : 'posted!'
          }
          const off = onCity(show)
          if (city.board && Date.now() - city.at < 1500) show(city.board)
        }
        // Stars pop in one by one, then the coin total counts up.
        const els = c.querySelectorAll('.star')
        for (let i = 0; i < stars; i++)
          setTimeout(() => {
            els[i].classList.add('on')
            sfx.star(i)
            buzz(15)
          }, 350 + i * 380)
        const cnt = c.querySelector('.cnt')
        const t0 = performance.now() + 350 + stars * 380
        const tick = (now) => {
          if (!cnt.isConnected) return
          const k = Math.min(1, Math.max(0, (now - t0) / 1100))
          cnt.textContent = fmt(Math.round(earned * ease(k)))
          if (k > 0 && k < 1 && Math.random() < 0.3) sfx.tick()
          if (k < 1) requestAnimationFrame(tick)
        }
        requestAnimationFrame(tick)
      },
    })
  }

  // Hidden treasures and critters: pop out once the grime over them is gone.
  function updateTreasures(dt, t) {
    const eye = local(vs).add(v2.set(0, 1.5, 0))
    for (const it of treasures.list) {
      if (it.state === 'hidden') {
        if (G.phase !== 'scrub') continue
        // A teasing glint now and then while it is still buried.
        it.hint -= dt
        if (it.hint <= 0) {
          it.hint = 2.5 + Math.random() * 3
          fx.glow.spawn({ x: it.x, y: pool.floorY + 0.15, z: it.z, vy: 0.3, life: 0.6, size: 0.35, color: '#ffe27a' })
        }
        const g = pool.grime
        if (g.valueAt('floor', it.u, it.v) + g.valueAt('floor', it.u + 0.12, it.v) + g.valueAt('floor', it.u - 0.12, it.v) < 0.3) {
          it.state = it.def.critter ? 'hop' : 'pop'
          it.t = 0
          it.model.visible = true
          it.model.scale.setScalar(0.01)
          if (it.def.critter) sfx.ribbit()
          else sfx.treasure()
          buzz([15, 30, 15])
          burst(it.x, pool.floorY + 0.3, it.z, 20, ['#ffd84a', '#ffffff', '#fff1a8'], 3, 'glow')
          fx.waves.fire(it.x, pool.floorY + 0.03, it.z, '#ffd84a', 2.2, 0.6)
          const sc = screenOf(it.x, pool.floorY + 0.8, it.z)
          if (!sc.behind) hud.word(sc.x, sc.y, it.def.critter ? 'RIBBIT!' : 'TREASURE!', '#ffd84a')
        }
        continue
      }
      if (it.state === 'done') continue
      it.t += dt
      const m = it.model
      if (it.state === 'pop') {
        // Bounce up, spin, hang a moment, then fly to the player.
        const k = Math.min(1, it.t / 0.5)
        m.scale.setScalar(Math.max(0.01, 1.6 * (1 + Math.sin(k * Math.PI) * 0.3) * k))
        m.position.y = pool.floorY + 0.1 + Math.sin(Math.min(1, it.t / 0.6) * Math.PI * 0.5) * 0.9
        m.rotation.y += dt * 4
        if (Math.random() < dt * 20 * P) fx.glow.spawn({ x: m.position.x + (Math.random() - 0.5) * 0.5, y: m.position.y, z: m.position.z + (Math.random() - 0.5) * 0.5, vy: 0.6, life: 0.6, size: 0.3, color: '#ffe27a' })
        if (it.t > 1.3) {
          const f = Math.min(1, (it.t - 1.3) / 0.45)
          m.position.lerp(eye, f * f)
          m.scale.setScalar(1.6 * (1 - f * 0.7))
          if (f >= 1) collectFind(it)
        }
      } else if (it.state === 'hop') {
        // Three hops toward the nearest side, then out over the coping.
        m.scale.setScalar(Math.min(1.5, it.t * 5))
        const dir = it.z - POOL.z0 < POOL.z1 - it.z ? -1 : 1
        const ph = it.t / 0.55
        const hop = Math.floor(ph)
        const f = ph - hop
        m.position.z = it.z + dir * (Math.min(4, hop + f) * 1.4)
        m.position.y = pool.floorY + 0.08 + Math.sin(f * Math.PI) * (0.6 + hop * 0.35) + (hop >= 3 ? (hop - 2 + f) * 0.8 : 0)
        m.rotation.y = dir > 0 ? -Math.PI / 2 : Math.PI / 2
        if (f < dt / 0.55 && hop < 4) sfx.ribbit()
        if (it.t > 2.4) {
          m.scale.multiplyScalar(Math.max(0, 1 - dt * 6))
          if (it.t > 2.8) collectFind(it)
        }
      }
    }
  }
  function collectFind(it) {
    it.state = 'done'
    it.model.visible = false
    const r = S.jobEarn('treasure', { id: it.def.id })
    const first = r?.first
    G.found.push(it.def.id)
    const got = r?.coins || 0
    G.earned += got
    sfx.coin(4)
    hud.find({ img: thumbs[it.def.id], tag: it.def.critter ? 'CRITTER RESCUED!' : 'TREASURE FOUND!', name: it.def.name, sub: `+${fmt(got)} Coins${first ? ' · NEW! +1% scrub Coins' : ''}` })
  }

  // Refill + results: the camera circles the sparkling pool.
  const cineAt = new Vector3()
  function cinematic(dt) {
    if (G.cineT < 0) return
    G.cineT += dt
    const cx = (POOL.x0 + POOL.x1) / 2 + OX
    const cz = (POOL.z0 + POOL.z1) / 2 + OZ
    const a = -Math.PI / 2 + G.cineT * 0.22
    const rad = 14 - Math.min(1, G.cineT / 4) * 2
    camera.position.set(cx + Math.cos(a) * rad, 5.2 - Math.min(1, G.cineT / 5) * 1.2, cz + Math.sin(a) * rad)
    camera.lookAt(cineAt.set(cx, -0.8, cz))
  }

  // --- Per-frame -----------------------------------------------------------------------------------------------------
  const cardState = { id: null }
  function update(dt, t) {
    coop.update(dt)
    if (!active) return
    const p = local(v1)
    const pp = { x: p.x, y: p.y, z: p.z }
    const using = (useMouse && (isLocked() || COARSE_POINTER === false)) || useTouch
    const busy = ui.isOpen()

    // Clock starts once you step off the truck.
    if (!G.clock && pp.z > -31) G.clock = true
    if (G.clock && G.phase !== 'done') G.time += dt
    G.comboT -= dt
    G.scanT = Math.max(0, G.scanT - dt)
    G.scanShow = Math.max(0, G.scanShow - dt)
    if (G.rinsed > 0) G.rinsed -= dt
    G.dripClean = Math.max(0, (G.dripClean || 0) - dt)
    G.hiT -= dt
    G.punch = Math.max(0, G.punch - dt * 3)

    // Phases with timers.
    if (G.phase === 'draining') {
      G.drainT += dt
      G.water = Math.max(0, 1 - G.drainT / DRAIN_TIME)
      soundLoop('drain', true, { freq: 420, q: 0.7, vol: 0.18 * (0.4 + G.water), type: 'lowpass' })
      // Whirlpool over the drain + bubbles.
      const cx = (POOL.x0 + POOL.x1) / 2
      const cz = (POOL.z0 + POOL.z1) / 2
      for (let i = 0; i < 6 * P; i++) {
        const a = t * 4 + Math.random() * 6.28
        const r = 0.3 + Math.random() * 3
        fx.bubble.spawn({ x: cx + Math.cos(a) * r, y: waterY() + 0.02, z: cz + Math.sin(a) * r, vx: -Math.sin(a) * 2, vz: Math.cos(a) * 2, life: 0.6, size: 0.12 + Math.random() * 0.12, color: '#ffffff', drag: 2 })
      }
      if (G.water <= 0) {
        G.phase = 'scrub'
        if (G.tut >= 0) analytics.ftue('Drained')
        G.water = 0
        soundLoop('drain', false)
        setBarrier(false)
        sfx.win(false)
        ui.toast('Drained! Climb down the steps and scrub.', '#7dffb0')
      }
      pool.setWater(waterY())
      valve.rotation.z += dt * 2
    }
    if (G.phase === 'scrub') {
      if (G.tut >= 0) tutorialScrub(dt)
      if (G.sectionsDone >= pool.cells.length) startRefill()
    }
    if (G.phase === 'refill') {
      G.refillT += dt
      const k = Math.min(1, G.refillT / REFILL_TIME)
      G.water = ease(k)
      pool.WU.uClean.value = 1
      pool.setWater(waterY())
      soundLoop('drain', k < 1, { freq: 900, q: 0.6, vol: 0.14, type: 'bandpass' })
      for (let i = 0; i < 8 * P; i++) fx.glow.spawn({ x: POOL.x0 + Math.random() * (POOL.x1 - POOL.x0), y: waterY() + 0.1, z: POOL.z0 + Math.random() * (POOL.z1 - POOL.z0), vy: 1 + Math.random() * 2, life: 1, size: 0.4, color: Math.random() < 0.5 ? '#bff6ff' : '#ffffff' })
      if (k >= 1 && G.refillT > REFILL_TIME + 1) complete()
    }
    // Water clears as trash comes out and sections get scrubbed.
    if (G.phase !== 'refill' && G.phase !== 'done') pool.WU.uClean.value = 0.45 * (1 - trash.remaining / trash.total) + 0.4 * (G.sectionsDone / pool.cells.length)

    // Tools.
    aim()
    const tool = toolId()
    let out = { target: null }
    const use = using && !busy && G.cineT < 0
    G.using = use
    G.gestureT -= dt
    if (tool === 'net') out = useNet(dt, t, use)
    else if (tool === 'sponge') out = useSponge(dt, t, use)
    else if (tool === 'gun') out = useGun(dt, t, use)
    else if (tool === 'magnet') out = useMagnet(dt, t, use)
    else if (SCRUBBERS[tool]) out = useScrubber(dt, t, use, tool)
    else if (tool === 'foamCannon') out = useFoam(dt, t, use)
    else if (tool === 'roboCleaner') out = useRobotRemote(dt, t, use)
    if (tool !== 'sponge') {
      scrubSound(false)
      if (!SCRUBBERS[tool]) G.contact = false
      G.foam = Math.max(0, G.foam - dt * 0.08)
    }
    if (!SCRUBBERS[tool]) toolScrub(null, false)
    if (tool !== 'powerScrubber') hum('motor', false, { freq: 60 })
    if (tool !== 'foamCannon') {
      soundLoop('foamHiss', false)
      soundLoop('rinse', false)
    }
    updatePatches(dt, t)
    updateRobot(dt, t)
    // Hazards: aimed at the water (within the tool's reach) or the basin.
    {
      const w = aimWater(tool === 'net' ? REACH.net : REACH.gun)
      hzAim.ok = !!w
      if (w) hzAim.v.copy(w)
      const fl = G.phase === 'scrub' ? pool.raycast(eyeO, eyeD, REACH.net) : null
      hazards.update(dt, t, {
        phase: G.phase,
        tool,
        using: use,
        aim: hzAim.ok ? hzAim.v : null,
        aimFloor: fl,
        waterY: waterY(),
        floorY: pool.floorY,
        power: toolPower() / Math.max(0.1, G.hard),
        drained: drained(),
        progress: G.sectionsDone / pool.cells.length,
      })
    }
    if (tool !== 'gun') soundLoop('spray', false)
    if (G.phase === 'scrub') updateStreak(dt, !!out.scrubbing)
    vm.headWorld(headLocal)
    trash.update(dt, t, waterY(), pool.floorY, headLocal.sub(v2.set(OX, 0, OZ)))
    vm.update(dt, { using: use, target: out.target, fill: Math.min(1.15, G.netItems / capacity()), dirt: G.sponge, speed: Math.hypot(player.velocity.x, player.velocity.z), t, contact: G.contact, tough: G.tough, foam: G.foam, wring: G.wring, normal: out.normal || null })
    // Sound space + music: echo inside the empty basin, more music layers as it gets cleaner.
    setSpace(drained() && pool.inside(pp.x, pp.z) && pp.y < -0.6 ? 1 : 0)

    // Skimmer bot.
    if (bot.visible) {
      const wy = waterY()
      if (!drained() && trash.remaining > 0) {
        if (!G.botTarget || G.botTarget.state !== 'float') G.botTarget = trash.nearest(bot.position.x, bot.position.z, 40, hazards?.covers)
        const it = G.botTarget
        if (it) {
          const dx = it.x - bot.position.x
          const dz = it.z - bot.position.z
          const d = Math.hypot(dx, dz)
          bot.position.x += (dx / d) * Math.min(d, dt * 2.4)
          bot.position.z += (dz / d) * Math.min(d, dt * 2.4)
          bot.rotation.y = Math.atan2(dx, dz)
          if (d < 0.6) {
            trash.collect(it)
            G.collected++
            earn('botItem', {}, bot.position.x, wy + 0.8, bot.position.z, '#c9b3ff')
            sfx.pickup(2)
            splash(it.x, wy, it.z, 0.5)
            G.botTarget = null
          }
        }
        if (Math.random() < dt * 8) fx.bubble.spawn({ x: bot.position.x - Math.sin(bot.rotation.y) * 0.7, y: wy + 0.05, z: bot.position.z - Math.cos(bot.rotation.y) * 0.7, vy: 0.3, life: 0.8, size: 0.16, color: '#ffffff', drag: 1 })
      }
      bot.position.y = Math.max(pool.floorY + 0.2, wy + 0.12 + Math.sin(t * 3) * 0.04)
    }

    // Interactions: cards + E/F holds.
    let cards = busy ? [] : nearInteract(pp)
    let progress = 0
    const heldCard = cards.find((c) => (c.key === 'E' && holdE) || (c.key === 'F' && holdF))
    if (heldCard && !latch && !heldCard.done) {
      if (cardState.id !== heldCard.id) {
        cardState.id = heldCard.id
        G.holdT = 0
      }
      G.holdT += dt
      progress = heldCard.time ? Math.min(1, G.holdT / heldCard.time) : 1
      if (GESTURES[heldCard.id]) gesture(heldCard.id, 0.15)
      if (heldCard.id === 'rinse') {
        // Wring the sponge out: a dirty stream pours into the bucket.
        const bp = G.carrying ? local(v2).add(vq.set(0, 0.9, 0)) : vq.copy(bucket.position).add(v2.set(0, 0.8, 0))
        if (Math.random() < dt * 20) fx.bubble.spawn({ x: bp.x, y: bp.y, z: bp.z, vy: 1, life: 0.5, size: 0.12, color: '#ffffff' })
        if (toolId() === 'sponge' && Math.random() < dt * 40 * P) {
          vm.spongeWorld(vs)
          fx.drip.spawn({ x: vs.x - OX + (Math.random() - 0.5) * 0.06, y: vs.y - 0.05, z: vs.z - OZ + (Math.random() - 0.5) * 0.06, vy: -1.5, life: 0.5, size: 0.08, color: '#6b5a2a', gravity: -12 })
        }
      }
      if (heldCard.id === 'refill' && Math.random() < dt * 40 * P) fx.splash.spawn({ x: TAP.x, y: 0.78, z: TAP.z + 0.27, vy: -1.5, life: 0.5, size: 0.08, color: '#bff0ff', gravity: -10 })
      if (progress >= 1) {
        latch = true
        G.holdT = 0
        cardState.id = null
        if (GESTURES[heldCard.id]) gesture(heldCard.id, GESTURES[heldCard.id])
        act(heldCard)
        cards = nearInteract(pp)
      }
    } else if (!heldCard) {
      cardState.id = null
      G.holdT = 0
    }
    hud.cards(cards.map((c) => ({ ...c, progress: c.id === cardState.id ? progress : 0 })))
    G.wring = heldCard && heldCard.id === 'rinse' && !latch ? progress : Math.max(0, G.wring - dt * 3)

    // Objective, guide, marker.
    const obj = objective(pp)
    hud.objective(obj.text)
    hud.activeSlot(toolId(), obj.pulse || null)
    guide.setGoal(obj.goal || null)
    guide.update(dt, t, pp.x, pp.z, pool.floorY + 0.07, !busy)
    pool.highlight(G.phase === 'scrub' ? G.hiCell : null, 1)
    const mk = obj.mark || obj.goal
    if (mk && !busy) {
      const y = mk.y ?? 1.5
      const s = screenOf(mk.x, y, mk.z)
      const W = window.innerWidth
      const H = window.innerHeight
      let x = s.x
      let yy = s.y
      let edge = false
      let angle = 0
      if (s.behind || x < 40 || x > W - 40 || yy < 90 || yy > H - 40) {
        edge = true
        let dx = x - W / 2
        let dy = yy - H / 2
        if (s.behind) (dx = -dx), (dy = -dy)
        const k = Math.min((W / 2 - 50) / Math.abs(dx || 1), (H / 2 - 90) / Math.abs(dy || 1))
        x = W / 2 + dx * k
        yy = H / 2 + dy * k
        angle = Math.atan2(dy, dx) + Math.PI / 2
      }
      const dist = Math.round(Math.hypot(mk.x - pp.x, mk.z - pp.z))
      hud.marker({ x, y: yy, icon: mk.icon, dist: obj.goal && dist > 3 ? `${dist} M` : '', edge, angle })
    } else hud.marker(null)

    // Bottom-left meter.
    if (G.phase === 'draining' || (G.phase === 'drain' && G.water >= 1)) hud.meter('drop', `${Math.round(G.water * 100)}%`, G.phase === 'draining' ? 'DRAINING' : 'POOL WATER')
    else if (toolId() === 'sponge' || G.phase === 'scrub') hud.meter('sponge', `${Math.round(G.sponge * 100)}%`, G.sponge >= 0.999 ? 'DIRTY' : 'DIRT', G.sponge >= 0.999)
    else {
      const cap = capacity()
      hud.meter('bag', `${G.netItems} / ${cap}`, G.netItems >= cap ? 'FULL' : 'TRASH', G.netItems >= cap)
    }
    const trashPct = (100 * (trash.total - trash.remaining)) / trash.total
    const sectPct = (100 * pool.cells.reduce((s, c) => s + (c.clean ? 1 : 1 - c.dirt / (c.dirt0 || 1)), 0)) / pool.cells.length
    // First job: the panel counts toward the player's own goal (the rest cleans itself).
    const goal = scrubGoal()
    if (goal < pool.cells.length) hud.progress(trashPct, Math.min(goal, G.sectionsDone), goal, G.sectionsDone >= goal ? 100 : Math.min(99.9, (sectPct * pool.cells.length) / goal))
    else hud.progress(trashPct, G.sectionsDone, pool.cells.length, sectPct)
    setPoolIntensity(G.phase === 'refill' || G.phase === 'done' ? 1 : (trashPct / 100) * 0.3 + (sectPct / 100) * 0.7)
    hud.timer(G.time, G.limit)
    if (G.limit && !G.lateWarned && G.time > G.limit) {
      G.lateWarned = true
      sfx.error?.()
      ui.toast(`Too slow for the ${G.contract.name} contract: it now pays like Normal.`, '#ff6b6b')
    }
    hud.scanCooldown(G.scanT / 8)
    hud.pulseMenu(S.state.coins >= 600 && !Object.values(S.state.upgrades || {}).some((v) => v > 0))

    // Scan sparkles over every leftover piece of trash / dirty section.
    if (G.scanShow > 0 && Math.random() < dt * 20) {
      if (G.phase === 'scrub') {
        for (const c of pool.cells) if (!c.clean && Math.random() < 0.15) fx.glow.spawn({ x: c.center.x + c.normal.x * 0.2, y: c.center.y + 0.3, z: c.center.z + c.normal.z * 0.2, vy: 0.8, life: 0.8, size: 0.6, color: '#ffe27a' })
        for (const it of treasures.list) if (it.state === 'hidden' && Math.random() < 0.3) fx.glow.spawn({ x: it.x, y: pool.floorY + 0.3, z: it.z, vy: 1, life: 0.8, size: 0.7, color: '#ffb02e' })
      } else for (const it of trash.items) if (it.state === 'float' && Math.random() < 0.12) fx.glow.spawn({ x: it.x, y: it.y + 0.5, z: it.z, vy: 1.2, life: 0.8, size: 0.55, color: '#5fe0ff' })
    }

    // Bin lid, bucket water, rentals, ambience.
    const lid = bin.userData.lid
    if (bin.userData.open > 0) {
      bin.userData.open -= dt * 0.9
      lid.rotation.x = -1.6 * Math.min(1, bin.userData.open * 3)
    } else lid.rotation.x += (0 - lid.rotation.x) * Math.min(1, dt * 8)
    if (!G.carrying) bucket.userData.water.position.y = 0.6 + Math.sin(t * 2) * 0.01
    for (const r of rentals) {
      r.model.rotation.y += dt * 1.2
      r.model.position.y = 1.7 + Math.sin(t * 2 + r.x) * 0.12
      if (!G.rented[r.id] && Math.random() < dt * 4 * P) fx.glow.spawn({ x: r.x + (Math.random() - 0.5) * 2, y: 0.9, z: r.z + (Math.random() - 0.5) * 2, vy: 1 + Math.random(), life: 1, size: 0.35, color: r.color })
    }
    if (G.phase === 'trash' && Math.random() < dt * 2 * P) {
      const x = POOL.x0 + Math.random() * (POOL.x1 - POOL.x0)
      const z = POOL.z0 + Math.random() * (POOL.z1 - POOL.z0)
      fx.bubble.spawn({ x, y: waterY() + 0.02, z, vy: 0.1, life: 1.5, size: 0.1, color: '#d8ffe8' })
    }
    footsteps(dt, pp)
    updateTreasures(dt, t)
    // Suds pop now and then (more suds, more pops).
    if (fx.foam.count && Math.random() < dt * Math.min(8, fx.foam.count * 0.06)) sfx.pop()
    for (const k of FX_KEYS) fx[k].update(dt)
    fx.waves.update(dt)
    pool.update(dt, t)
    // Camera: a little zoom punch when something finishes, the orbit at the end.
    if (G.cineT >= 0) cinematic(dt)
    else if (G.punch > 0.01) {
      camera.fov -= G.punch * 3
      camera.updateProjectionMatrix()
    }
    snow.follow(camera.position.x, camera.position.z)
  }

  let wasGrounded = true
  function footsteps(dt, p) {
    const speed = Math.hypot(player.velocity.x, player.velocity.z)
    if (player.grounded && speed > 1) {
      G.stepAcc += dt * speed
      if (G.stepAcc > 2.3) {
        G.stepAcc = 0
        sfx.step()
        const onSnow = p.y < 0.2 && p.y > -0.1
        if (onSnow) for (let i = 0; i < 2; i++) fx.puff.spawn({ x: p.x + (Math.random() - 0.5) * 0.4, y: p.y + 0.08, z: p.z + (Math.random() - 0.5) * 0.4, vx: Math.random() - 0.5, vy: 0.5 + Math.random() * 0.5, vz: Math.random() - 0.5, life: 0.5, size: 0.4, color: '#f2f7ff', drag: 2, grow: 1.4 })
      }
    }
    if (player.grounded && !wasGrounded) sfx.step()
    wasGrounded = player.grounded
  }

  // Keep the slots in step with purchases made mid-job (shop/upgrades).
  S.onChange(() => {
    if (active) buildSlots()
  })

  // Back onto the deck beside the steps (R key / respawn button / portal request).
  function respawnLevel() {
    resetPlayer({ x: POOL.x0 - 2 + OX, y: 0.1, z: POOL.z0 + 1.4 + OZ }, Math.PI / 2)
    syncYawToPlayer()
  }

  return {
    start,
    update,
    respawn: respawnLevel,
    get active() {
      return active
    },
    debug: () => ({ G, pool, trash, treasures, leaves, robo, patches }),
    // The job's current phase (trash, drain, draining, scrub, refill, done), for analytics.
    get phase() {
      return active ? G.phase : ''
    },
    cutscene: intro,
    // "tool|gesture|pitch|carry", sent with our pose so the others can act it out.
    get action() {
      if (!active || G.phase === 'done' || intro.playing) return ''
      const what = G.gestureT > 0 ? G.gesture : G.using && toolId() ? 'use' : ''
      return `${toolId() || ''}|${what}|${Math.round(getPitch() / (Math.PI / 18)) * 10}|${G.carrying ? 1 : 0}`
    },
    get results() {
      return active && G.phase === 'done'
    },
  }
}
void PHYSICS

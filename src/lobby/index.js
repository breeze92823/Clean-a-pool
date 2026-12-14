// The lobby: builds the city, depot, plaza, effects, audio and HUD,
// then runs everything that happens in it each frame: proximity prompts,
// stalls, tool pedestals, the free chest, the prize wheel, party pads with
// departing trucks, daily-pool pads, leaderboards, footsteps and ambience.
//
// Pool levels do not exist yet: when a party leaves, `onLaunch(job)` is called
// (default: a short "heading out" transition back to the plaza).
import { cloudReady } from '../cloudsave.js'
import { Color, Vector3 } from 'three'
import * as bloxity from '../bloxity.js'
import { PHYSICS } from '../config.js'
import { onKey } from '../input.js'
import { player, resetPlayer } from '../player.js'
import { syncYawToPlayer } from '../camera.js'
import { initAudio, setMuted as setAudioMuted, sfx } from './audio.js'
import { buildCity } from './city.js'
import { CHEST, costText, DAILY_POOL, LOCATIONS, offerItem, PASS, SPAWN_RING, TOOLS } from './data.js'
import { city as cityLb, fmtTime, myName, onCity, resetIn } from './cityboard.js'

const CITY_COLORS = ['#ffcc66', '#66d9ff', '#ff8ab8', '#9dff7a', '#c89bff', '#ffb36b']
import { economy } from './economy.js'
import { createScreens } from './screens.js'
import { knobs, onKnobs } from '../knobs.js'
import { createParties } from './parties.js'
import { on as onNet, send as netSend } from '../net.js'
import { createRemotePlayers } from './remotePlayers.js'
import { buildDepot } from './depot.js'
import { createSnow, FairyLights, Particles, setViewport, Shockwaves, TEX, VIEW } from './fx.js'
import { createHud, fmt } from './hud.js'
import { thumbnail } from './items.js'
import { outlined } from './kit.js'
import { createPlayerPet } from './npcs.js'
import { createPanels } from './panels.js'
import { buildPlaza } from './plaza.js'
import * as S from './state.js'
import { applyDistrict } from './district.js'

const tmpV = new Vector3()
let api_launch = null
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2)

export function createLobby({ scene, camera, renderer, lighting, preset }) {
  const P = Math.max(0.3, preset.particles ?? 1) // particle budget scale
  const lights = new FairyLights()
  const city = buildCity(scene)
  const depot = buildDepot(scene, lights)
  const plaza = buildPlaza(scene, lights)
  lights.build(scene, 0.3)
  const snow = createSnow(scene, Math.floor(2600 * P))
  const glowFx = new Particles(scene, Math.floor(700 * P) + 100, { texture: TEX.star, additive: true })
  const softFx = new Particles(scene, Math.floor(500 * P) + 80, { texture: TEX.dot, additive: true })
  const solidFx = new Particles(scene, 500, { texture: TEX.square, additive: false })
  const coinFx = new Particles(scene, 160, { texture: TEX.coin, additive: false })
  const bubbleFx = new Particles(scene, Math.floor(200 * P) + 40, { texture: TEX.bubble, additive: false })
  const puffFx = new Particles(scene, 160, { texture: TEX.dot, additive: false })
  const waves = new Shockwaves(scene, 6)
  const pet = createPlayerPet(scene)
  const others = createRemotePlayers(scene) // real players from the game server
  pet.set(S.state.pet)

  // --- Audio: starts on the first gesture --------------------------------------------
  setAudioMuted('music', S.state.muted.music)
  setAudioMuted('sfx', S.state.muted.sfx)
  const unlock = () => initAudio()
  window.addEventListener('pointerdown', unlock, { capture: true })
  window.addEventListener('keydown', unlock, { capture: true })

  // --- HUD + panels --------------------------------------------------------------------
  const thumb = (id) => thumbnail(renderer, id, scene.environment)
  let panels = null
  const hud = createHud({
    sfx,
    thumb,
    onMenu: (id) => menu(id),
    onOffer: (id) => offerPrompt(id),
    onPrompt: () => activate(),
    onMute: (kind) => {
      S.setMuted(kind, !S.state.muted[kind])
      setAudioMuted(kind, S.state.muted[kind])
    },
  })
  panels = createPanels({ hud, sfx, celebrate })
  const screens = createScreens({ hud, sfx, thumb, celebrate, spinWheel: (a0, a1, dur) => (wheelSpin = { a0, a1, dur, t: 0 }) })
  // HUD buttons -> screens / panels.
  function menu(id) {
    const go = {
      upgrades: () => screens.upgrades(),
      daily: () => panels.daily(),
      inventory: () => screens.inventory('tools'),
      shop: () => screens.shop('passes'),
      achievements: () => panels.achievements(),
      pass: () => screens.pass('rewards'),
      plus: () => screens.shop('passes'),
      mult: () => panels.mult(),
      franchise: () => panels.franchise(),
    }[id]
    go?.()
  }
  requestAnimationFrame(() => hud.setThumbs())

  // Inside Boxity its menu has the volume sliders, and a game draws no settings buttons.
  if (bloxity.isEmbedded()) {
    document.querySelector('.mute-row')?.setAttribute('hidden', '')
    for (const kind of ['music', 'sfx']) setAudioMuted(kind, false)
  }

  // Daily Rewards pop up once per session when a day is waiting (server calendar online).
  let dailyShown = false
  let synced = false // the server has said what this player has claimed (or can't be reached)
  const checkDaily = () => {
    // Never over a pool level (e.g. a new player's tutorial job): it waits for the plaza.
    if (!synced || dailyShown || !economy.dailyClaimable() || hud.isOpen() || launching || api.away) return
    dailyShown = true
    setTimeout(() => {
      if (hud.isOpen() || launching || api.away) dailyShown = false // try again later
      else screens.daily()
    }, 1500)
  }
  economy.onChange(checkDaily)
  Promise.all([cloudReady(15000), new Promise((r) => setTimeout(r, 4000))]).then(() => {
    synced = true
    economy.refresh() // offline: the local calendar
    checkDaily()
  })

  // An offer tapped in the top bar: buy straight from a mini panel.
  function offerPrompt(id) {
    const t = offerItem(id)
    hud.open({
      title: t.name.toUpperCase(),
      accent: t.color,
      render(body, _t, rerender) {
        const owned = S.owns(id)
        const c = hud.el('div', 'card', `<span class="tagline">LIMITED</span><img alt="" src="${thumb(id)}" style="width:150px;height:150px"/><div class="c-name">${t.name}</div><div class="c-desc">${t.desc}</div>`)
        c.style.maxWidth = '320px'
        c.style.margin = '0 auto'
        const b = hud.el('button', `buy ${owned ? 'gray' : ''}`, owned ? 'Owned ✓' : `<span>Buy for ${costText(t.cost)}</span>`)
        hud.tap(b, () => {
          if (owned) return
          if (S.buyTool(id)) {
            sfx.buy()
            celebrate(`${t.name} unlocked!`)
            rerender()
          } else {
            sfx.error()
            hud.toast('Not enough Coins!', '#ff6b6b')
          }
        })
        c.appendChild(b)
        body.appendChild(c)
      },
    })
  }

  // --- Celebrations ---------------------------------------------------------------------
  function burst(x, y, z, n, colors, power = 6) {
    for (let i = 0; i < n * P; i++) {
      const a = Math.random() * Math.PI * 2
      const s = power * (0.4 + Math.random() * 0.8)
      solidFx.spawn({ x, y, z, vx: Math.cos(a) * s, vy: 5 + Math.random() * 6, vz: Math.sin(a) * s, life: 1.4 + Math.random(), size: 0.22, color: colors[i % colors.length], gravity: -14, drag: 1.2 })
    }
  }
  function celebrate(msg, kind = null, big = false) {
    hud.toast(msg, kind === 'wins' ? '#ffe56b' : '#7dffb0')
    const p = player.renderPosition
    burst(p.x, p.y + 1.5, p.z, big ? 90 : 50, ['#ff4d6d', '#ffd84a', '#4dd8ff', '#7dff8a', '#c77dff', '#ffffff'])
    waves.fire(p.x, p.y + 0.1, p.z, '#ffe27a', big ? 10 : 6)
    for (let i = 0; i < 14 * P; i++) glowFx.spawn({ x: p.x, y: p.y + 1, z: p.z, vx: (Math.random() - 0.5) * 6, vy: 3 + Math.random() * 5, vz: (Math.random() - 0.5) * 6, life: 1, size: 0.6, color: '#fff2a0', drag: 2 })
    if (kind) hud.fly(window.innerWidth / 2, window.innerHeight * 0.45, big ? 18 : 10, kind === 'wins' ? 'win' : 'coin')
  }
  // World-space coin fountain (chest).
  function coinFountain(x, y, z, n) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2
      coinFx.spawn({ x, y, z, vx: Math.cos(a) * (1 + Math.random() * 3), vy: 7 + Math.random() * 5, vz: Math.sin(a) * (1 + Math.random() * 3), life: 1.6 + Math.random() * 0.6, size: 0.45, color: '#ffffff', gravity: -16, drag: 0.4 })
    }
  }

  // --- Interactables ----------------------------------------------------------------------
  const items = []
  for (const st of plaza.stalls) {
    items.push({
      x: st.x,
      z: st.z,
      r: 2.6,
      y: 2,
      info: () => ({ title: st.title.toLowerCase().replace(/(^|\s)\w/g, (c) => c.toUpperCase()), action: 'Browse', tone: 'go' }),
      act() {
        S.visit()
        ;({ pets: () => screens.inventory('pets'), upgrades: () => screens.upgrades(), shop: () => screens.shop('passes'), pass: () => screens.pass('rewards'), classes: () => screens.classes() })[st.id]()
      },
    })
  }
  for (const pd of plaza.pedestals) {
    const t = TOOLS.find((x) => x.id === pd.id)
    items.push({
      x: pd.x,
      z: pd.z,
      r: 2.4,
      y: 3,
      info: () => {
        if (S.state.tools[t.id]) return S.state.gear[t.group] === t.id ? { title: t.name, action: 'Equipped ✓', tone: 'ok' } : { title: t.name, action: 'Equip', tone: 'go' }
        return { title: t.name, action: 'Buy', cost: t.cost, tone: S.canAfford(t.cost) ? 'go' : 'cant' }
      },
      act() {
        if (S.state.tools[t.id]) {
          S.equipTool(t.id)
          sfx.join()
          hud.toast(`${t.name} equipped`, '#7dd8ff')
        } else if (S.buyTool(t.id)) {
          sfx.buy()
          celebrate(`${t.name} unlocked!`)
          burst(pd.x, 2, pd.z, 40, [pd.color, '#ffffff'])
        } else {
          sfx.error()
          hud.toast(`Need ${fmt(t.cost.coins - S.state.coins)} more Coins`, '#ff6b6b')
        }
      },
    })
  }
  const R = plaza.reward
  let opening = false
  items.push({
    x: R.x,
    z: R.z,
    r: 5,
    y: 3,
    info: () => {
      const left = S.state.chestReadyAt - S.now()
      return { title: 'Free Reward', action: left > 0 ? `Ready in ${clock(left)}` : 'Open', tone: left > 0 ? 'wait' : 'go' }
    },
    async act() {
      if (opening || S.state.chestReadyAt - S.now() > 0) return sfx.error()
      opening = true
      const got = await S.openChest()
      opening = false
      if (!got) return sfx.error()
      chestOpen = 0.001
      sfx.chest()
      coinFountain(R.x, 2.2, R.z, 40)
      waves.fire(R.x, 0.6, R.z, '#ffd84a', 9)
      setTimeout(() => celebrate(`+${fmt(got.coins)} Coins!`, 'coins'), 500)
    },
  })
  const W = plaza.prize
  items.push({
    x: W.x,
    z: W.z,
    r: 3,
    y: 4,
    info: () => ({ title: 'Poolside Spin', action: economy.spin.spins > 0 ? `Spin (${economy.spin.spins})` : 'Open', tone: 'go' }),
    act: () => screens.spin(),
  })
  const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

  let active = null
  function activate() {
    if (!active || hud.isOpen() || launching) return
    active.act()
  }
  onKey('KeyE', activate)

  // --- Parties (parties.js: server pads online, local rules offline) --------------------
  const dailies = plaza.dailyPads.map((pad) => ({ pad, state: 'idle', members: [], player: false, timer: 0 }))
  let blockedPad = null // daily pad the player must step off before it triggers again
  let launching = false

  function launch(job) {
    launching = true
    hud.center(null)
    hud.close()
    sfx.whoosh()
    S.launch(job.kind)
    hud.leaveBar(null)
    const crew = job.names?.length > 1 ? `With ${job.names.filter((n) => n !== 'You').join(', ')}. ` : ''
    hud.fade(true, `Heading to ${job.location.name}...`, `${crew}The truck is on its way!`)
    // A finished pool level has already unlocked the next pool (S.jobFinish).
    const done = () => {
      resetPlayer({ x: SPAWN_RING.x, y: 0.05, z: SPAWN_RING.z }, Math.PI)
      syncYawToPlayer()
      hud.fade(false)
      launching = false
      api.away = false
      setTimeout(checkDaily, 2500) // a waiting Daily Reward shows once back on the plaza
      hud.toast('Welcome back to the plaza!', '#7dd8ff')
    }
    // A real level replaces this by returning true from onLaunch and calling job.done() later.
    if (api.onLaunch?.(job, done) !== true) setTimeout(done, 3200)
  }

  api_launch = launch
  const parties = createParties({ depot, hud, panels, sfx, glowFx, waves, P, launch, isBusy: () => launching, remoteName: (sid) => others.name(sid) })

  // --- Daily pool pads ---------------------------------------------------------------------------
  const DAILY_LOC = { name: 'the Daily Pool', colors: ['#ff9bf0', '#8f5fe0'] }
  function updateDailies(dt) {
    for (const d of dailies) {
      const inside = !launching && player.grounded && Math.abs(player.position.x - d.pad.x) < d.pad.half && Math.abs(player.position.z - d.pad.z) < d.pad.half
      if (inside && !d.player && blockedPad !== d.pad) {
        d.player = true
        if (d.state === 'idle') {
          d.state = 'forming'
          d.timer = DAILY_POOL.countdown
        }
        sfx.join()
      }
      if (blockedPad === d.pad && !inside) blockedPad = null
      if (d.player && !inside) {
        d.player = false
        d.state = 'idle'
        hud.center(null)
      }
      if (d.state === 'forming') {
        const before = Math.ceil(d.timer)
        d.timer -= dt
        if (Math.ceil(d.timer) !== before) {
          d.pad.set({ count: `${Math.max(0, Math.ceil(d.timer))}`, status: 'STARTING SOON' })
          if (d.timer < 3.5) sfx.count(d.timer <= 0.5)
        }
        hud.center(`${Math.max(0, Math.ceil(d.timer))}`, S.state.daily.dailyPool ? 'Daily Pool · bonus claimed today' : `Daily Pool · bonus ${fmt(S.dailyPoolReward())} Coins`, () => {
          d.player = false
          d.state = 'idle'
          blockedPad = d.pad
          d.pad.set({ count: '', status: 'STEP ON TO JOIN' })
          hud.center(null)
        })
        if (Math.random() < dt * 10 * P) glowFx.spawn({ x: d.pad.x + (Math.random() - 0.5) * 5, y: 0.2, z: d.pad.z + (Math.random() - 0.5) * 5, vy: 1.4 + Math.random() * 1.5, life: 1.4, size: 0.4, color: '#ff9bf0' })
        if (d.timer <= 0) {
          d.state = 'idle'
          d.player = false
          d.pad.set({ count: '', status: 'STEP ON TO JOIN' })
          launch({ kind: 'daily', location: DAILY_LOC })
        }
      } else if (d.timer !== -1) {
        d.timer = -1
        d.pad.set({ count: '', status: 'STEP ON TO JOIN' })
      }
    }
  }

  // --- Leaderboards ---------------------------------------------------------------------------------
  let boardTimer = 0
  let leaders = null // server `leaderboard` boards: { xp, dirt, coins: [{ name, value }] }
  function updateBoards() {
    const me = { name: (bloxity.displayName?.() || 'You').slice(0, 16), color: '#7dff9e', me: true }
    // Offline there are no other players (and no bots): the board shows just you.
    const rows = (fmtv, mine) => (mine != null ? [{ ...me, rank: 1, value: fmtv(mine) }] : [])
    // Online: the server's global top lists (every saved player); offline, only your own row.
    const global = (id, fallback, value) => {
      const list = leaders?.[id]
      if (!list?.length) return fallback()
      const myN = myName()
      return list.map((r, i) => ({ name: r.name.slice(0, 14), color: r.name === myN ? '#7dff9e' : CITY_COLORS[i % CITY_COLORS.length], me: r.name === myN, rank: i + 1, value: value(r.value) }))
    }
    plaza.boards.level.set(global('xp', () => rows((v) => fmt(v), S.level()), (xp) => fmt(Math.min(PASS.tiers.length, Math.floor(xp / PASS.xpPerTier)))))
    plaza.boards.dirt.set(global('dirt', () => rows((v) => `${fmt(v)} kg`, S.state.stats.dirt), (v) => `${fmt(v)} kg`))
    // Online: the real weekly city leaderboard (server cityBoard) on two of the boards.
    const cb = cityLb.board
    if (cb) {
      const myN = myName()
      const live = (list, val) => list.map((r, i) => ({ name: r.name.slice(0, 14), color: r.name === myN ? '#7dff9e' : CITY_COLORS[i % CITY_COLORS.length], me: r.name === myN, rank: i + 1, value: val(r) }))
      const sub = `CITY · THIS WEEK · RESETS ${resetIn(cb)}`.toUpperCase()
      plaza.boards.fastest.set(live(cb.fastest, (r) => `${fmtTime(r.time)} ${(LOCATIONS.find((l) => l.id === r.location)?.name || '').split(' ')[0]}`), { title: 'CITY FASTEST', sub })
      plaza.boards.restore.set(live(cb.stars, (r) => `${r.value} ★`), { title: 'CITY STARS', sub })
    } else {
      plaza.boards.fastest.set(rows((v) => `${Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')}`, S.state.stats.best || null))
      plaza.boards.restore.set(rows((v) => fmt(v), S.state.stats.restores))
    }
    plaza.boards.top.set(global('coins', () => rows((v) => fmt(v), S.state.coins), (v) => fmt(v)))
  }
  updateBoards()
  onCity(() => updateBoards())
  onNet('leaderboard', (m) => {
    leaders = m?.boards || null
    updateBoards()
  })
  onNet('status', (st) => {
    if (st === 'offline') leaders = null
  })

  // --- Chest timer label ------------------------------------------------------------------------------
  let chestLabel = ''
  let chestOpen = 0
  function updateChest(dt, t) {
    const left = S.state.chestReadyAt - S.now()
    const text = left > 0 ? clock(left) : 'READY!'
    if (text !== chestLabel) {
      chestLabel = text
      const ready = left <= 0
      const tex = R.timer.material.map
      const ctx = tex.image.getContext('2d')
      ctx.clearRect(0, 0, 256, 72)
      outlined(ctx, text, 128, 38, 48, ready ? '#7dff8a' : '#ffffff', '#0d1b3d', 9)
      tex.needsUpdate = true
      R.shaft.visible = ready
      R.inner.visible = ready
    }
    const ready = left <= 0
    // Lid: pops open on claim, stays ajar while ready, closed while waiting.
    if (chestOpen > 0) {
      chestOpen += dt
      R.hinge.rotation.x = -1.7 * Math.min(1, chestOpen * 4) * (chestOpen > 1.6 ? Math.max(0, 1 - (chestOpen - 1.6) * 2) : 1)
      if (chestOpen > 2.2) chestOpen = 0
    } else R.hinge.rotation.x = ready ? -0.18 - Math.sin(t * 4) * 0.06 : 0
    R.ring.material.opacity = ready ? 0.6 + Math.sin(t * 4) * 0.3 : 0.25
    R.title.position.y = 4.4 + Math.sin(t * 2) * 0.12
    if (Math.random() < dt * (ready ? 16 : 3) * P) glowFx.spawn({ x: R.x + (Math.random() - 0.5) * 3, y: 1 + Math.random(), z: R.z + (Math.random() - 0.5) * 3, vy: 1.5 + Math.random() * 2.5, life: 1.6, size: 0.45, color: ready ? '#ffe27a' : '#9ff' })
  }

  // --- Wheel spin (3D mirror) ---------------------------------------------------------------------------
  let wheelSpin = null
  function updateWheel(dt, t) {
    if (wheelSpin) {
      wheelSpin.t += dt
      const k = Math.min(1, wheelSpin.t / wheelSpin.dur)
      W.pivot.rotation.z = -(wheelSpin.a0 + (wheelSpin.a1 - wheelSpin.a0) * (1 - Math.pow(1 - k, 4)))
      if (k >= 1) {
        wheelSpin = null
        waves.fire(W.x, 0.2, W.z, '#ff9bf0', 7)
      }
    } else W.pivot.rotation.z += dt * 0.15
    W.ring.material.opacity = 0.5 + Math.sin(t * 3) * 0.2
  }

  // --- Prompts --------------------------------------------------------------------------------------------
  function updatePrompt() {
    const px = player.position.x
    const pz = player.position.z
    let best = null
    let bd = Infinity
    if (!launching && !hud.isOpen()) {
      for (const it of items) {
        const d = Math.hypot(it.x - px, it.z - pz)
        if (d < it.r && d < bd) {
          bd = d
          best = it
        }
      }
    }
    active = best
    if (!best) return hud.prompt(null)
    // Anchored beside the player (it never covers the thing's own sign).
    const p = player.renderPosition
    tmpV.set(p.x, p.y + 1.1, p.z).project(camera)
    if (tmpV.z > 1) return hud.prompt(null)
    const x = (tmpV.x * 0.5 + 0.5) * window.innerWidth + Math.min(150, window.innerWidth * 0.12)
    const y = (-tmpV.y * 0.5 + 0.5) * window.innerHeight
    hud.prompt(best.info(), Math.min(window.innerWidth - 130, Math.max(130, x)), Math.max(90, y))
  }

  // --- Ambience, footsteps -----------------------------------------------------------------------------------
  let stepAcc = 0
  let wasGrounded = true
  let lastPos = { x: player.position.x, z: player.position.z }
  let walkAcc = 0
  const baseWalk = PHYSICS.walkSpeed
  const baseSprint = PHYSICS.sprintSpeed
  const baseJump = PHYSICS.jumpSpeed
  let nightT = 0
  const spawnCol = new Color('#9fffc0')

  function ambient(dt, t) {
    // Spawn ring bubbles.
    if (Math.random() < dt * 7 * P) {
      const a = Math.random() * Math.PI * 2
      bubbleFx.spawn({ x: SPAWN_RING.x + Math.cos(a) * SPAWN_RING.r * 0.9, y: 0.1, z: SPAWN_RING.z + Math.sin(a) * SPAWN_RING.r * 0.9, vx: 0, vy: 1 + Math.random(), vz: 0, life: 2, size: 0.25 + Math.random() * 0.2, color: spawnCol })
    }
    plaza.spawn.material.opacity = 0.7 + Math.sin(t * 2.5) * 0.25
    // Pedestal sparkles.
    for (const pd of plaza.pedestals) {
      if (Math.random() < dt * 5 * P) glowFx.spawn({ x: pd.x + (Math.random() - 0.5) * 1.6, y: 1.2 + Math.random() * 1.6, z: pd.z + (Math.random() - 0.5) * 1.6, vy: 0.8, life: 1, size: 0.35, color: pd.color })
    }
    // Stall rings pulse.
    for (const st of plaza.stalls) st.ring.material.opacity = 0.55 + Math.sin(t * 3 + st.x) * 0.25
    // Spinners (pedestal items, emblem).
    for (const s of plaza.decor.spinners) {
      s.obj.rotation.y += dt * s.speed
      if (s.bob) s.obj.position.y = 2 + Math.sin(t * 2 + s.obj.id) * s.bob
    }
  }

  function footsteps(dt) {
    const speed = Math.hypot(player.velocity.x, player.velocity.z)
    const p = player.renderPosition
    if (player.grounded && speed > 1) {
      stepAcc += dt * speed
      if (stepAcc > 2.1) {
        stepAcc = 0
        sfx.step()
        for (let i = 0; i < 3; i++) puffFx.spawn({ x: p.x + (Math.random() - 0.5) * 0.5, y: 0.1, z: p.z + (Math.random() - 0.5) * 0.5, vx: (Math.random() - 0.5), vy: 0.6 + Math.random() * 0.6, vz: (Math.random() - 0.5), life: 0.6, size: 0.45, color: '#eef4ff', drag: 2, grow: 1.5 })
      }
    }
    if (!player.grounded && wasGrounded && player.velocity.y > 3) sfx.jump()
    if (player.grounded && !wasGrounded) {
      for (let i = 0; i < 10 * P; i++) {
        const a = Math.random() * Math.PI * 2
        puffFx.spawn({ x: p.x, y: 0.1, z: p.z, vx: Math.cos(a) * 2.5, vy: 0.5, vz: Math.sin(a) * 2.5, life: 0.6, size: 0.5, color: '#eef4ff', drag: 3, grow: 1.2 })
      }
      sfx.step()
    }
    wasGrounded = player.grounded
    // Walked distance (daily task + achievement), counted in whole metres.
    const d = Math.hypot(player.position.x - lastPos.x, player.position.z - lastPos.z)
    if (d < 3) walkAcc += d
    lastPos = { x: player.position.x, z: player.position.z }
    if (walkAcc >= 10) {
      S.walk(Math.floor(walkAcc))
      walkAcc -= Math.floor(walkAcc)
    }
  }

  // Keep the player's speed in step with upgrades / class, and the pet with the save.
  function syncState() {
    const m = S.speedMult()
    PHYSICS.walkSpeed = baseWalk * m * knobs.moveSpeed
    PHYSICS.sprintSpeed = baseSprint * m * knobs.moveSpeed
    PHYSICS.jumpSpeed = baseJump * Math.sqrt(knobs.jumpPower) // height goes with speed squared
    snow.points.visible = knobs.weather !== 'none'
    pet.set(S.state.pet)
    // The Franchise Level's district (sky, snowfall, repaint).
    applyDistrict(S.state.franchise || 0, { lighting, snow, scene, skyNow: !api.away })
  }
  S.onChange(syncState)
  onKnobs(syncState)
  queueMicrotask(syncState) // after `api` below exists (the district reads api.away)

  // The others see our equipped pet (server roster `pet`).
  // ...and our name-tag badge (Franchise Level + title).
  let sharedPet = null
  let sharedBadge = null
  const sharePet = (force) => {
    const badge = S.badge()
    if (!force && sharedPet === S.state.pet && sharedBadge === badge) return
    sharedPet = S.state.pet
    sharedBadge = badge
    netSend('loadout', { pet: S.state.pet || '', badge })
  }
  S.onChange(() => sharePet(false))
  // Only the server saves progress: say so whenever it isn't doing that.
  let warned = false
  const warnUnsaved = (text) => {
    if (warned) return
    warned = true
    // A pool job (or the intro) hides the lobby HUD: wait until the plaza is back.
    const show = () => {
      if (api.away) return setTimeout(show, 2000)
      if (warned) hud.toast(text, '#ffb36b')
    }
    setTimeout(show, 1000)
  }
  onNet('persistence', (m) => {
    if (m?.persistent) warned = false
    else warnUnsaved('Progress is not being saved right now')
  })
  onNet('serverError', () => warnUnsaved("Couldn't load your progress: nothing is being saved"))
  onNet('status', (st) => st === 'offline' && warnUnsaved('Offline: progress made now will not be saved'))
  onNet('status', (st) => st === 'online' && sharePet(true))

  // Level-ups get a fanfare.
  let lastLevel = S.level()
  S.onChange((what) => {
    // A server save just replaced the local one: take it on quietly.
    if (what === 'sync') {
      lastLevel = S.level()
      setAudioMuted('music', S.state.muted.music)
      setAudioMuted('sfx', S.state.muted.sfx)
    }
    if (S.level() > lastLevel) {
      lastLevel = S.level()
      sfx.levelUp()
      celebrate(`Pass Level ${lastLevel}!`)
    }
  })

  const api = {
    hud,
    panels,
    celebrate,
    playerByUserId: (id) => others.byUserId(id),
    mineParty: () => parties.mine(),
    screens, // shop / upgrades / inventory / pass / spin / daily / classes (the level opens shop + upgrades)
    sfx,
    onLaunch: null,
    teammates: null, // () => session ids in our pool (set by the level)
    away: false, // true while a pool level runs: the plaza stops updating
    launch: (job) => api_launch(job),
    setBloom(on) {
      VIEW.bright.value = on ? 2.4 : 1.15
    },
    resize(w, h, dpr) {
      setViewport(h * dpr, camera.fov)
      hud.layout()
    },
    update(dt, t) {
      VIEW.time.value = t
      setViewport(renderer.domElement.height, camera.fov)
      if (api.away) {
        // In a pool: only the team members in it are drawn.
        others.update(dt, t, api.teammates?.() || new Set())
        hud.tick(dt, t)
        return
      }
      const p = player.renderPosition
      snow.follow(camera.position.x, camera.position.z)
      pet.update(dt, t, p, player.facing)
      parties.update(dt)
      others.update(dt, t)
      updateDailies(dt)
      updateChest(dt, t)
      updateWheel(dt, t)
      ambient(dt, t)
      footsteps(dt)
      updatePrompt()
      for (const fx of [glowFx, softFx, solidFx, coinFx, bubbleFx, puffFx]) fx.update(dt)
      waves.update(dt)
      hud.tick(dt, t)
      boardTimer -= dt
      if (boardTimer <= 0) {
        boardTimer = 6
        updateBoards()
      }
      const target = lighting.isNight() ? 1 : 0
      if (nightT !== target) {
        nightT += Math.sign(target - nightT) * Math.min(Math.abs(target - nightT), dt / 2.5)
        city.setNight(nightT)
      }
    },
  }
  return api
}

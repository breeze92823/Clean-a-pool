// Depot party pads and team select.
//
// Online, the server owns the pads (backend src/party.ts): this module mirrors
// `net.room.state.parties` every frame and only *asks* (padEnter / padSetup / padLeave). Offline
// (no server reachable) it runs the same rules locally (just the player; there are no bot players).
// Either way the visuals (pad signs, location cards, trucks, sparkles) and the player's flow are
// the same:
//
//   step on an idle pad -> CHOOSE YOUR LOCATION -> ASSEMBLE YOUR PARTY (1-4, Friends Only)
//   -> START CLEANING: the pad shows "n/size · POOL · Starting in Ns", others may step on
//   -> the truck leaves with everyone on it (launch) -> back after a while.
//
// Stepping off a pad, or LEAVE, leaves the party; a host leaving hands it to the next member.
import { player } from '../player.js'
import { net, on as onNet, online, send, serverNow } from '../net.js'
import { LOCATIONS, PARTY } from './data.js'
import * as S from './state.js'
import * as analytics from '../analytics.js'

const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2)
const locById = (id) => LOCATIONS.find((l) => l.id === id) || null
const REASONS = { busy: 'Someone is setting up this party', full: 'This party is full', friends: 'Friends only party', pad: 'Pad unavailable' }

export function createParties({ depot, hud, panels, sfx, glowFx, waves, P, launch, isBusy, remoteName }) {
  const bays = depot.bays
  // The local mirror of each pad (server copy online, the truth offline). Times are local ms.
  const pads = bays.map((bay, i) => ({ pad: i, phase: 'idle', host: '', location: '', contract: 'normal', size: 0, friendsOnly: false, members: [], endsAt: 0, jobId: '' }))
  const view = bays.map(() => ({ key: '', card: '', truck: 'home', anim: 0 }))
  const me = () => (online() ? net.sessionId : 'me')
  const now = () => Date.now()

  let pending = null // pad index waiting for the server's padResult
  let blocked = null // pad the player must step off before it can trigger again
  let stage = null // { pad, step: 'location' | 'size' } while the host is in the menus
  let wasOnline = false

  // --- Local rules (offline), mirroring backend party.ts --------------------------------------
  const resetPad = (p) => Object.assign(p, { phase: 'idle', host: '', location: '', contract: 'normal', size: 0, friendsOnly: false, members: [], endsAt: 0, jobId: '' })
  const partyOf = (who) => pads.find((p) => p.members.includes(who)) || null
  function leaveLocal(who) {
    const p = partyOf(who)
    if (!p || p.phase === 'departing' || p.phase === 'away') return
    p.members = p.members.filter((m) => m !== who)
    if (p.phase === 'setup' || !p.members.length) return resetPad(p)
    if (p.host === who) p.host = p.members[0]
  }
  function enterLocal(i, who) {
    const p = pads[i]
    if (p.members.includes(who)) return { ok: true, role: p.host === who ? 'host' : 'member' }
    if (p.phase === 'idle') {
      leaveLocal(who)
      Object.assign(p, { phase: 'setup', host: who, members: [who], endsAt: now() + PARTY.setup * 1000 })
      return { ok: true, role: 'host' }
    }
    if (p.phase !== 'forming') return { ok: false, reason: 'busy' }
    if (p.members.length >= p.size) return { ok: false, reason: 'full' }
    if (p.friendsOnly) return { ok: false, reason: 'friends' }
    leaveLocal(who)
    p.members.push(who)
    if (p.members.length >= p.size) p.endsAt = Math.min(p.endsAt, now() + PARTY.full * 1000)
    return { ok: true, role: 'member' }
  }
  function setupLocal(i, who, o) {
    const p = pads[i]
    if (p.phase !== 'setup' || p.host !== who) return false
    Object.assign(p, { phase: 'forming', location: o.location, contract: o.contract || 'normal', size: o.size, friendsOnly: !!o.friendsOnly, jobId: `local-${i}-${now().toString(36)}` })
    p.endsAt = now() + (p.members.length >= p.size ? PARTY.full : PARTY.countdown) * 1000
    return true
  }
  function tickLocal() {
    const t = now()
    for (const p of pads) {
      if (p.phase === 'idle' || t < p.endsAt) continue
      if (p.phase === 'setup') resetPad(p)
      else if (p.phase === 'forming') {
        const members = [...p.members]
        Object.assign(p, { phase: 'departing', endsAt: t + PARTY.depart * 1000 })
        onLaunch({ pad: p.pad, jobId: p.jobId, location: p.location, contract: p.contract, members, names: members.map(nameOf) })
      } else if (p.phase === 'departing') Object.assign(p, { phase: 'away', endsAt: t + PARTY.awayTime * 1000, members: [] })
      else resetPad(p)
    }
  }

  // --- Player actions (server or local) ------------------------------------------------------------
  function enter(i) {
    if (!S.state.tutorialDone) analytics.ftue('PadEntered')
    if (online()) {
      pending = i
      send('padEnter', { pad: i })
    } else answered(i, enterLocal(i, 'me'))
  }
  function setup(i, o) {
    if (online()) send('padSetup', { pad: i, ...o })
    else if (setupLocal(i, 'me', o)) setupDone(i)
  }
  function leave(block = true) {
    const p = partyOf(me())
    const pad = p?.pad ?? stage?.pad ?? pending
    if (block && pad != null) blocked = pad
    if (stage) {
      stage = null
      if (hud.isOpen()) hud.close()
    }
    if (online()) send('padLeave', {})
    else leaveLocal('me')
  }
  function answered(i, r) {
    pending = null
    if (!r.ok) {
      blocked = i
      sfx.error()
      hud.toast(REASONS[r.reason] || 'Cannot join this party', '#ff9d6b')
      return
    }
    sfx.join()
    if (r.role === 'host') {
      stage = { pad: i, step: 'location' }
      showLocation(i)
    } else hud.toast(`Joined Party ${i + 1}!`, '#7dff9e')
  }
  function showLocation(i) {
    panels.teamLocation(
      (loc) => {
        if (!stage) return
        stage = { pad: i, step: 'contract', location: loc.id }
        // Contract (difficulty) only where one beyond Normal exists for this pool.
        const pickSize = (contract) => {
          if (!stage) return
          stage = { pad: i, step: 'size', location: loc.id, contract }
          panels.teamSize(
            (o) => {
              stage = null
              setup(i, { location: loc.id, contract, size: o.size, friendsOnly: o.friendsOnly })
            },
            () => leave(),
          )
        }
        if (loc.event || !S.contractOpen(loc.id, 'hard')) pickSize('normal')
        else panels.teamContract(loc, pickSize, () => leave())
      },
      () => leave(),
    )
  }
  function setupDone(i) {
    sfx.join()
    waves.fire(bays[i].x, 0.12, bays[i].z, '#4ff0ff', 6)
  }

  // --- Server messages --------------------------------------------------------------------------------
  onNet('padResult', (m) => {
    if (m?.pad !== pending) return
    answered(m.pad, m)
  })
  onNet('padSetupResult', (m) => {
    if (m?.ok) setupDone(m.pad)
    else {
      sfx.error()
      hud.toast('The party could not start', '#ff9d6b')
    }
  })
  onNet('partyLaunch', (m) => onLaunch(m))
  onNet('status', (s) => {
    // Lost the server mid-party: drop out cleanly (the pads fall back to offline mode).
    if (s === 'reconnecting') return
    if (s !== 'online' && wasOnline) {
      pending = null
      if (stage) {
        stage = null
        if (hud.isOpen()) hud.close()
      }
      pads.forEach(resetPad)
    }
    wasOnline = s === 'online'
    if (s === 'online' && stage) {
      stage = null // back from a drop mid-menu: start over on the pad
      if (hud.isOpen()) hud.close()
    }
  })

  function nameOf(id) {
    if (id === 'me' || id === net.sessionId) return 'You'
    return remoteName(id)
  }

  function onLaunch(l) {
    if (!l.members.includes(me())) return
    blocked = null
    const loc = locById(l.location) || LOCATIONS[0]
    launch({ kind: 'party', location: loc, contract: l.contract || 'normal', pad: l.pad, jobId: l.jobId, members: l.members, names: l.members.map((id, i) => (id === me() ? 'You' : l.names?.[i] || nameOf(id))) })
  }

  // --- Online mirror -------------------------------------------------------------------------------------
  function mirror() {
    const parties = net.room?.state?.parties
    if (!parties) return
    const off = serverNow() - Date.now()
    parties.forEach((s, i) => {
      const p = pads[i]
      if (!p) return
      p.phase = s.phase
      p.host = s.host
      p.location = s.location
      p.contract = s.contract || 'normal'
      p.size = s.size
      p.friendsOnly = s.friendsOnly
      p.members = [...s.members]
      p.endsAt = s.endsAt - off
      p.jobId = s.jobId
    })
  }

  // --- Visuals ---------------------------------------------------------------------------------------------
  const onPad = (b, x, z) => Math.abs(x - b.x) < b.halfW && Math.abs(z - b.z) < b.halfD
  function drawPad(i, dt) {
    const p = pads[i]
    const b = bays[i]
    const v = view[i]
    const loc = locById(p.location)
    const left = Math.max(0, Math.ceil((p.endsAt - now()) / 1000))
    let sign
    if (p.phase === 'idle') sign = { count: '—/—', status: 'STEP ON TO CREATE A PARTY', color: '#4ff0ff' }
    else if (p.phase === 'setup') sign = { count: `${p.members.length}/—`, status: 'CHOOSING A LOCATION...', color: '#ffe066' }
    else if (p.phase === 'forming') sign = { count: `${p.members.length}/${p.size}`, status: `${loc?.name.toUpperCase() || ''}${p.contract && p.contract !== 'normal' ? ` · ${p.contract.toUpperCase()}` : ''} · STARTING IN ${left}s${p.friendsOnly ? ' · FRIENDS' : ''}`, color: p.members.length >= p.size ? '#ffb35c' : '#7dff9e' }
    else sign = { count: '—/—', status: p.phase === 'away' ? 'OUT ON A JOB' : 'DEPARTING...', color: '#ff9d6b' }
    const key = sign.count + sign.status + sign.color
    if (key !== v.key) {
      v.key = key
      b.sign.set(sign)
    }
    const card = p.phase === 'forming' && loc ? loc.id : ''
    if (card !== v.card) {
      v.card = card
      b.card.show(card ? loc : null)
    }
    if (p.phase === 'forming' && Math.random() < dt * 14 * P) glowFx.spawn({ x: b.x + (Math.random() - 0.5) * 7, y: 0.2, z: b.z + (Math.random() - 0.5) * 4.6, vy: 1.5 + Math.random() * 2, life: 1.2, size: 0.35, color: '#6ff4ff' })
    b.glow.material.opacity = p.phase === 'forming' ? 0.55 + Math.sin(now() / 200) * 0.2 : 0.4
    truck(i, dt)
  }

  function truck(i, dt) {
    const p = pads[i]
    const v = view[i]
    const t = bays[i].truck
    const setDoors = (k) => {
      for (const d of t.doors) d.rotation.y = (d.position.x > 0 ? 1 : -1) * 1.75 * k
    }
    if (v.truck === 'home' && (p.phase === 'departing' || p.phase === 'away')) {
      v.truck = 'leaving'
      v.anim = 0
      if (Math.hypot(player.position.x - bays[i].x, player.position.z - bays[i].z) < 40) sfx.engine()
    }
    if (v.truck === 'leaving') {
      v.anim += dt
      setDoors(1 - ease(Math.min(1, v.anim / 0.8)))
      t.ramp.visible = v.anim < 0.4
      const drive = Math.max(0, v.anim - 0.9) / 3
      t.group.position.z = t.home - ease(Math.min(1, drive)) * 18
      if (drive >= 1) {
        t.group.visible = false
        v.truck = 'gone'
      }
    } else if (v.truck === 'gone' && (p.phase === 'idle' || p.phase === 'setup' || p.phase === 'forming')) {
      v.truck = 'returning'
      v.anim = 0
      t.group.visible = true
    } else if (v.truck === 'returning') {
      v.anim += dt
      const drive = Math.min(1, v.anim / 3)
      t.group.position.z = t.home - (1 - ease(drive)) * 18
      const doors = Math.max(0, Math.min(1, (v.anim - 3) / 0.8))
      setDoors(ease(doors))
      t.ramp.visible = doors > 0.5
      if (doors >= 1) v.truck = 'home'
    }
  }

  // --- Per frame ----------------------------------------------------------------------------------------------
  return {
    // The party the player is on (or null).
    mine: () => partyOf(me()),
    update(dt) {
      if (net.status === 'reconnecting') {
        // Hold everything as it is until the connection is back or given up.
        for (let i = 0; i < bays.length; i++) drawPad(i, dt)
        return
      }
      if (online()) mirror()
      else {
        tickLocal()
      }
      const px = player.position.x
      const pz = player.position.z
      const busy = isBusy()
      let standing = null
      for (let i = 0; i < bays.length; i++) {
        if (!busy && player.grounded && onPad(bays[i], px, pz)) standing = i
        drawPad(i, dt)
      }
      if (blocked !== null && standing !== blocked) blocked = null
      const mine = partyOf(me())
      // Walked off the pad: leave the party (or the menus).
      if (mine && (mine.phase === 'setup' || mine.phase === 'forming') && standing !== mine.pad) leave(false)
      else if (!mine && stage && pending === null && standing !== stage.pad) leave(false)
      // Stepped onto a pad.
      if (standing !== null && !mine && pending === null && !stage && blocked !== standing) enter(standing)
      // Bottom LEAVE while on a forming party.
      const cur = partyOf(me())
      if (cur && cur.phase === 'forming') {
        const loc = locById(cur.location)
        const left = Math.max(0, Math.ceil((cur.endsAt - now()) / 1000))
        hud.leaveBar(`${cur.members.length}/${cur.size} · ${loc?.name || ''} · Starting in ${left}s`, () => leave())
        if (cur.__last !== left && left <= 3) sfx.count(left === 0)
        cur.__last = left
      } else hud.leaveBar(null)
    },
  }
}

// Connection to the game server (backend `world` room, Colyseus). Optional: when the server can't be
// reached the lobby runs offline (local parties, just the player) and keeps retrying in the
// background. Everything server-bound goes through `send`; incoming messages through `on`.
//
// Endpoint: VITE_SERVER_URL if set; in dev ws://<page host>:2567 (the local backend); deployed
// builds the Bloxity matchmaker. The room state (players roster + party pads) is read directly from
// `net.room.state` by the lobby each frame; it is synced by the SDK.
import { Client, CloseCode } from '@colyseus/sdk'
import * as bloxity from './bloxity.js'
import { DEV_MODE } from './config.js'

const handlers = new Map() // type -> Set(fn)
export const net = {
  room: null,
  status: 'offline', // offline | connecting | online | reconnecting
  sessionId: '',
  uid: '', // the user id the room currently knows us by
  clockOffset: 0, // server ms - local ms
}
export const serverNow = () => Date.now() + net.clockOffset
export const online = () => net.status === 'online' && !!net.room

export function on(type, fn) {
  if (!handlers.has(type)) handlers.set(type, new Set())
  handlers.get(type).add(fn)
  return () => handlers.get(type).delete(fn)
}
function emit(type, msg) {
  for (const fn of handlers.get(type) || []) {
    try {
      fn(msg)
    } catch (err) {
      console.warn(`[net] ${type} handler failed`, err)
    }
  }
}
function setStatus(s) {
  if (net.status === s) return
  net.status = s
  emit('status', s)
}

export function send(type, msg = {}) {
  if (!net.room) return false
  try {
    net.room.send(type, msg)
    return true
  } catch {
    return false
  }
}

async function resolveEndpoint(uid) {
  const forced = import.meta.env.VITE_SERVER_URL
  if (forced) return { endpoint: forced, relayRoomId: '' }
  // Dev server: the local backend (`npm start` in Clean-a-pool-backend), unless VITE_MATCHMAKER=true.
  if (import.meta.env.DEV && import.meta.env.VITE_MATCHMAKER !== 'true') return { endpoint: `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.hostname}:2567`, relayRoomId: '' }
  if (!DEV_MODE && bloxity.canResolveServer()) return bloxity.resolveServerEndpoint(uid)
  return null
}

const FORWARDED = ['serverError', 'leaderboard', 'padResult', 'padSetupResult', 'partyLaunch', 'spins', 'spinResult', 'daily', 'dailyResult', 'dailySkipResult', 'classResult', 'persistence', 'coopJoined', 'coopRoster', 'coopEvent', 'cityBoard', 'knobs', 'adSpinResult', 'profile', 'actResult']

let retry = 0
let timer = 0
let unloading = false // the page is going away (our own deliberate leave)
let presence = () => ({})
// A friend invite or the game page's Join button (?roomId=): tried once, at launch.
let launchId = bloxity.launchRoomId()

async function join(uid) {
  const options = { userId: uid, guestId: bloxity.guestId(), token: bloxity.getToken(), username: bloxity.displayName(), pfp: bloxity.getPfp?.() || '', ...presence() }
  if (launchId) {
    const id = launchId
    launchId = ''
    try {
      const at = await bloxity.locateRoom(id)
      if (at) return { where: at, room: await new Client(at.endpoint).joinById(at.roomId, options) }
    } catch (err) {
      console.info('[net] invited room is gone or full:', err?.message || err)
    }
  }
  const where = await resolveEndpoint(uid)
  if (!where) throw new Error('no server for this build')
  return { where, room: await new Client(where.endpoint).joinOrCreate('world', options) }
}

// presenceFn() -> { pose, loadout, avatar } for the join options (so others draw us at once).
export function connect(presenceFn) {
  if (presenceFn) presence = presenceFn
  if (net.status !== 'offline') return
  clearTimeout(timer)
  void attempt()
}

async function attempt() {
  setStatus('connecting')
  try {
    const uid = bloxity.userId()
    net.uid = uid
    const { where, room } = await join(uid)
    net.room = room
    net.sessionId = room.sessionId
    retry = 0
    room.onMessage('clock', (m) => {
      if (typeof m?.serverTime === 'number') net.clockOffset = m.serverTime - Date.now()
    })
    for (const t of FORWARDED) {
      room.onMessage(t, (m) => {
        if (typeof m?.serverTime === 'number') net.clockOffset = m.serverTime - Date.now()
        emit(t, m)
      })
    }
    // A dropped socket is retried by the SDK itself: the lobby holds still ('reconnecting') until
    // it is back (onReconnect) or given up (onLeave -> offline, then our own retries).
    room.onDrop(() => setStatus('reconnecting'))
    room.onReconnect(() => setStatus('online'))
    room.onLeave((code) => {
      net.room = null
      net.sessionId = ''
      bloxity.updateRoom('') // not in a joinable room for now
      setStatus('offline')
      // Closed on purpose by the server (this account joined from another tab or device): stay
      // offline, or the two sessions would keep evicting each other.
      if (code !== CloseCode.CONSENTED || unloading) schedule()
    })
    if (where.relayRoomId) bloxity.updateRoom(`${where.relayRoomId}~${room.roomId}`)
    setStatus('online')
    identify() // signed in or out while we were joining
    bloxity.getFriendIds().then((ids) => send('friends', { ids }))
  } catch (err) {
    if (retry === 0) console.info('[net] game server unavailable, playing offline:', err?.message || err)
    net.room = null
    setStatus('offline')
    schedule()
  }
}

function schedule() {
  clearTimeout(timer)
  retry++
  timer = setTimeout(() => connect(), Math.min(30000, 2000 * Math.pow(1.6, retry)))
}

// Presence, throttled to ~10/s by the caller's frame loop.
let lastPose = 0
// `act`: the tool held and what is being done with it in a pool job (level `action`, "" outside).
export function sendPose(x, y, z, yaw, speed, act = '') {
  const t = performance.now()
  if (!online() || t - lastPose < 100) return
  lastPose = t
  send('pose', { x, y, z, yaw, speed, act })
}

// Tells the room who we are again after a sign-in/out.
export function identify() {
  if (!net.room) return // the join options carry the identity
  const userId = bloxity.userId()
  if (userId !== net.uid) {
    net.uid = userId
    emit('identity')
  }
  send('identify', { userId, guestId: bloxity.guestId(), token: bloxity.getToken(), username: bloxity.displayName(), pfp: bloxity.getPfp?.() || '' })
}

// Closing / reloading the tab is a deliberate leave: the server drops us at once instead of
// holding our seat (and our party spot) for its reconnect window.
window.addEventListener('pagehide', () => {
  unloading = true
  try {
    net.room?.leave(true)
  } catch {
    // Already gone.
  }
})
window.addEventListener('pageshow', () => {
  unloading = false
})

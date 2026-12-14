// The Bloxity (Legion) SDK facade. Every SDK call goes through here. Nothing
// here may throw when the SDK is missing: a blocked sdk.bloxity.io leaves the
// game fully playable on the default avatar and keyboard controls.
// Docs: https://docs.bloxity.io/#html5
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { GAME_SLUG, GAME_TITLE, SETTINGS, DEV_MODE, coerceSetting } from './config.js'

export function sdk() {
  if (DEV_MODE) return null
  return (typeof window !== 'undefined' && window.Legion && window.Legion.SDK) || null
}

// --- State --------------------------------------------------------------
export const settings = {}
for (const key of Object.keys(SETTINGS)) settings[key] = coerceSetting(key, SETTINGS[key].def)

// `user` is only written from onUserChanged (re-reading getUser()). `ready`
// flips once auth has settled so the signed-in avatar load isn't pre-empted.
export const authState = { ready: false, user: null, guest: null }

let latestEquipped = null
let latestProportions = null
const avatarListeners = new Set()
const proportionListeners = new Set()
const authListeners = new Set()
const settingListeners = new Set()
const respawnListeners = new Set()
const playerListeners = new Set()
const chatListeners = new Set()
const badgeListeners = new Set()
const adStartListeners = new Set()
const adEndListeners = new Set()
const unsubscribers = []

function emit(listeners, ...args) {
  for (const fn of listeners) {
    try {
      fn(...args)
    } catch (err) {
      console.warn('[bloxity] listener threw', err)
    }
  }
}

// Fires on any customizer change (may fire twice: optimistic, then confirmed;
// keep handlers idempotent). Each returns an unsubscribe.
export function onAvatarChanged(fn) {
  avatarListeners.add(fn)
  return () => avatarListeners.delete(fn)
}
export function onProportionsChanged(fn) {
  proportionListeners.add(fn)
  return () => proportionListeners.delete(fn)
}
export function subscribeAuth(fn) {
  authListeners.add(fn)
  fn(authState)
  return () => authListeners.delete(fn)
}
// fn(key, value) on every change of a SETTINGS key (already coerced).
export function onSetting(fn) {
  settingListeners.add(fn)
  return () => settingListeners.delete(fn)
}
// The portal's own pause-menu "Respawn" button.
export function onRespawnRequest(fn) {
  respawnListeners.add(fn)
  return () => respawnListeners.delete(fn)
}

// A call into an SDK namespace that older builds may not have: never throws.
function optional(fn, fallback) {
  try {
    return fn() ?? fallback
  } catch {
    return fallback
  }
}
function listen(set, fn) {
  set.add(fn)
  return () => set.delete(fn)
}

// --- Environment --------------------------------------------------------
// The told environment (prod when nothing was told): the only source of Boxity URLs.
const PROD = { env: 'prod', apiUrl: 'https://api.bloxity.io', playUrl: 'https://play.bloxity.io', portalUrl: 'https://bloxity.io', staticUrl: 'https://static.bloxity.io' }
export function environment() {
  const told = typeof window !== 'undefined' ? window.BLOXITY_ENV : null
  return optional(() => sdk()?.environment?.(), told?.apiUrl ? told : PROD)
}

// The signed-in player's token for our game server to verify ('' for guests).
export const getToken = () => optional(() => sdk()?.auth.getToken?.(), '') || ''

// --- Portal events, chat, badges, ads, leaderboards ----------------------
export const onPlayerEvent = (fn) => listen(playerListeners, fn) // (event, data)
export const onChat = (fn) => listen(chatListeners, fn)
export const onBadgeEarned = (fn) => listen(badgeListeners, fn)
export function onAdBreak(start, end) {
  listen(adStartListeners, start)
  listen(adEndListeners, end)
}
export function showBubble(THREE, target, message) {
  optional(() => {
    const chat = sdk().chat
    chat.attachBubble(THREE, target, chat.bubbleText(message), { height: 3, scale: 0.55 })
  })
}
export const adsAvailable = () => !!optional(() => sdk()?.ads?.isAvailable(), false)
// { status, rewardToken? }; reward only on 'completed'.
export async function showRewarded(placement) {
  try {
    return (await sdk()?.ads?.showRewarded(placement)) || { status: 'disabled' }
  } catch {
    return { status: 'error' }
  }
}
export const declareScreens = (screens) => void optional(() => sdk()?.ads?.declareScreens(screens))
// options: { skip: [positions left empty], sizes: { position: size } }.
export const adScreen = (name, options) => void optional(() => sdk()?.ads?.screen(name, options))
export const defineLeaderboards = (boards) => void optional(() => sdk()?.leaderboard?.define(boards))

// "X joined you" toasts (Boxity shows them for friends only).
export const reportPlayer = (username, alreadyThere) =>
  void optional(() => (alreadyThere ? sdk()?.game.playerInRoom(username) : sdk()?.game.playerJoined(username)))

export const isEmbedded = () => !!optional(() => sdk()?.portal.isEmbeddedInLegion(), false)

// --- Looks ---------------------------------------------------------------
export const getCharacter = async (equipped) =>
  (await (equipped ? sdk()?.avatar.getCharacterFor?.(equipped) : sdk()?.avatar.getCharacter?.())) || null
export const getOutfitKey = () => optional(() => sdk()?.avatar.getOutfitKey?.(), '') || ''
export const getOutfitKeyFor = (avatar) => optional(() => sdk()?.avatar.getOutfitKeyFor?.(avatar), '') || ''
// The platform character kit on our player.glb (we keep applying proportions ourselves).
export async function dressKit(root, outfitKey) {
  try {
    const kit = sdk()?.character
    return (await kit?.dress({ THREE, GLTFLoader, root, outfitKey, proportions: 'game' })) || null
  } catch {
    return null
  }
}
export const accessorySlots = () => optional(() => sdk()?.avatar.getAccessorySlots?.(), [])
export const accessoryUrls = (field, id) => optional(() => sdk()?.avatar.getAccessoryUrls?.(field, id), null)

// --- Auth ---------------------------------------------------------------
// The SDK fires onUserChanged immediately with a null user, then again once the
// portal handshake answers; a null user only settles auth after a grace period.
const GUEST_SETTLE_MS = 2500
let settleTimer = null

function settleAuth() {
  settleTimer = null
  if (authState.ready) return
  authState.ready = true
  emit(authListeners, authState)
}

function onUser() {
  const SDK = sdk()
  const user = SDK ? SDK.auth.getUser() : null
  latestEquipped = null // a different account's equip event must not linger
  latestProportions = null

  if (user || authState.ready) {
    if (settleTimer) clearTimeout(settleTimer)
    settleTimer = null
    authState.ready = true
  } else if (!settleTimer) {
    settleTimer = setTimeout(settleAuth, GUEST_SETTLE_MS)
  }
  authState.user = user
  try {
    authState.guest = user || typeof SDK.auth.getGuest !== 'function' ? null : SDK.auth.getGuest()
  } catch {
    authState.guest = null
  }
  emit(authListeners, authState)
}

// Name for the HUD badge.
export function displayName() {
  const u = authState.user
  if (u) return u.displayName || u.username || u.name || 'Player'
  const g = authState.guest
  if (g) return g.displayName || g.username || g.name || 'Guest'
  return sdk() ? 'Guest' : 'Offline'
}

// The player's Bloxity profile picture (user, else the guest's derived one) as an absolute
// http(s) URL, '' when there is none. Relative paths resolve against the CDN (staticUrl).
export function getPfp() {
  const raw = authState.user?.pfp || authState.guest?.pfp
  if (typeof raw !== 'string' || !raw) return ''
  try {
    const url = new URL(raw, environment().staticUrl)
    return /^https?:$/.test(url.protocol) ? url.href : ''
  } catch {
    return ''
  }
}

// --- Init ---------------------------------------------------------------
let initialised = false

export function init() {
  if (initialised) return
  initialised = true

  const SDK = sdk()
  if (!SDK) {
    if (DEV_MODE) console.info('[bloxity] VITE_DEV_MODE=true: skipping SDK/CDN, running on the default avatar')
    else console.info('[bloxity] SDK not loaded: running offline on the default avatar')
    authState.ready = true
    emit(authListeners, authState)
    return
  }

  try {
    const onLocalhost = /^(localhost|127\.0\.0\.1)$/.test(window.location.hostname)
    SDK.init(onLocalhost ? { gameSlug: GAME_SLUG, portalUrl: 'https://bloxity.io' } : { gameSlug: GAME_SLUG })
    SDK.game.loadingStep(`Loading ${GAME_TITLE}`)

    for (const key of Object.keys(SETTINGS)) {
      const off = SDK.settings.listen(key, (raw) => {
        const next = coerceSetting(key, raw)
        if (settings[key] === next) return
        settings[key] = next
        emit(settingListeners, key, next)
      })
      if (typeof off === 'function') unsubscribers.push(off)
    }
    SDK.settings.triggerAll?.()

    unsubscribers.push(SDK.auth.onUserChanged(onUser))

    if (typeof SDK.avatar?.onAvatarChanged === 'function') {
      unsubscribers.push(
        SDK.avatar.onAvatarChanged((equipped) => {
          // The event payload wins over getEquipped(), which can lag the event.
          if (equipped && typeof equipped === 'object') latestEquipped = equipped
          emit(avatarListeners)
        }),
      )
    }
    if (typeof SDK.avatar?.onProportionsChanged === 'function') {
      unsubscribers.push(
        SDK.avatar.onProportionsChanged((proportions) => {
          if (proportions && typeof proportions === 'object') latestProportions = proportions
          emit(proportionListeners)
        }),
      )
    }

    unsubscribers.push(
      SDK.player.onEvent((event, data) => {
        if (event === 'respawn_request') emit(respawnListeners)
        emit(playerListeners, event, data)
      }),
    )
    // Opted in as soon as init is done, so the emote button is there from the start.
    optional(() => SDK.game.registerFeature('emotes'))
    optional(() => SDK.chat.onMessage((m) => emit(chatListeners, m)))
    optional(() => SDK.ads.onBreakStart(() => emit(adStartListeners)))
    optional(() => SDK.ads.onBreakEnd(() => emit(adEndListeners)))
    optional(() => SDK.badges.onEarned((badge) => emit(badgeListeners, badge)))

    SDK.game.loadingStep('Building the island')
  } catch (err) {
    console.warn('[bloxity] init failed; running without the SDK', err)
    authState.ready = true
    emit(authListeners, authState)
  }
}

export function loadingStep(text) {
  try {
    sdk()?.game.loadingStep(text)
  } catch {
    // Non-fatal.
  }
}

let announcedFirstFrame = false

// Call once the scene has rendered: tells the portal loading is done.
export function notifyFirstFrame() {
  if (announcedFirstFrame) return
  announcedFirstFrame = true
  const SDK = sdk()
  if (!SDK) return
  try {
    SDK.game.loadingEnd()
    SDK.game.gameplayStart()
  } catch {
    // Non-fatal.
  }
}

export function teardown() {
  for (const off of unsubscribers.splice(0)) {
    try {
      off()
    } catch {
      // Tearing down anyway.
    }
  }
  try {
    sdk()?.game.gameplayEnd()
  } catch {
    // Non-fatal.
  }
}

// --- Avatar accessors (null when the SDK is unavailable or the call throws) ---
export function getEquippedAvatar() {
  if (latestEquipped) return latestEquipped
  try {
    return sdk()?.avatar.getEquipped() ?? null
  } catch {
    return null
  }
}

// { height, shoulderWidth, armLength, legOffsetX, torsoScaleX, neckHeight,
// headScale }, normalised around 1.0; loader.js applyProportions() consumes it.
export function getProportions() {
  try {
    const current = sdk()?.avatar.getProportions()
    return latestProportions ? { ...current, ...latestProportions } : current ?? null
  } catch {
    return latestProportions
  }
}

// Skin texture URL with the worn face, shirt and pants already drawn on.
export function getSkinTextureUrl() {
  try {
    const url = sdk()?.avatar?.getSkinTextureUrl?.()
    return typeof url === 'string' && url ? url : null
  } catch {
    return null
  }
}

export const canCustomize = () => typeof sdk()?.avatar?.toggleCustomizer === 'function'

// Opens / closes the portal's avatar editor; edits come back through onAvatarChanged.
export function toggleCustomizer() {
  try {
    sdk()?.avatar.toggleCustomizer()
  } catch {
    // Ignore.
  }
}

// --- Game server ------------------------------------------------------
// Bloxity hosting has no fixed socket URL: the matchmaker picks a pod with room (or wakes one) and
// the SDK returns its endpoint (the dev channel reaches the dev backend, prod the prod one). Each
// endpoint is pinned to one pod, so net.js builds a new Client per resolve.
export function canResolveServer() {
  try {
    return typeof sdk()?.net?.resolveEndpoint === 'function'
  } catch {
    return false
  }
}
// { endpoint, relayRoomId }: relayRoomId is the matchmaker relay pinning the pod (the endpoint is
// {playUrl}/v1/ws/<relayRoomId>). Rejects (net.js retries with backoff) when the matchmaker can't answer.
export async function resolveServerEndpoint(userId) {
  const { endpoint, roomId, cold } = await sdk().net.resolveEndpoint(GAME_SLUG, userId ? { userId } : undefined)
  if (cold) console.info('[net] waking up a server...')
  return { endpoint, relayRoomId: roomId }
}

// The ?roomId= the page was opened with: the game page's Open Rooms Join button (a bare Colyseus
// room id) or a friend invite (what updateRoom() reported: "<relayRoomId>~<colyseusRoomId>").
export function launchRoomId() {
  try {
    return new URLSearchParams(location.search).get('roomId') || ''
  } catch {
    return ''
  }
}

// Where a launch room lives: { endpoint, roomId, relayRoomId }, or null when it is gone, full or
// can't be found. A bare id needs the matchmaker's cross-pod directory (a plain joinById through
// any relay would usually land on another pod); a relay~room id is joined through its relay.
export async function locateRoom(id) {
  const playUrl = (() => {
    try {
      return sdk()?.environment?.()?.playUrl
    } catch {
      return '' // Older SDK builds have no environment().
    }
  })()
  if (!playUrl || !id) return null
  const base = playUrl.replace(/\/$/, '')
  const [relay, roomId] = id.includes('~') ? id.split('~', 2) : ['', id]
  if (relay) return { endpoint: `${base.replace(/^http/i, 'ws')}/v1/ws/${encodeURIComponent(relay)}`, roomId, relayRoomId: relay }
  const res = await fetch(`${base}/v1/dir/${encodeURIComponent(GAME_SLUG)}/list`)
  const rooms = res.ok ? (await res.json())?.rooms ?? [] : []
  const r = rooms.find((r) => r.colyseusRoomId === roomId && !r.locked && r.players < r.maxPlayers)
  return r ? { endpoint: r.joinUrl, roomId: r.colyseusRoomId, relayRoomId: r.relayRoomId } : null
}

// Reports the room this player is in ('' = not in a joinable room), so the portal's friend invites
// land in it.
export function updateRoom(roomId) {
  try {
    sdk()?.game?.updateRoom?.(roomId)
  } catch {
    // Ignore.
  }
}

// --- Portal -----------------------------------------------------------
export function showMenu() {
  try {
    sdk()?.portal.showMenu(true)
  } catch {
    // Ignore.
  }
}

// Where Boxity draws its own controls over the game: the toolbar in the top-left corner and
// the chat feed under it, as [{ id, left, top, width, height }] in CSS px. fn runs now and on
// every change (resize, toolbar change). Without the SDK (dev mode, blocked CDN) it gets the
// default footprint the SDK itself assumes until the portal reports, so the HUD is laid out
// the same everywhere. Returns an unsubscribe.
export function onReservedAreas(fn) {
  try {
    const off = sdk()?.ui?.onReservedAreasChange?.((areas) => fn(Array.isArray(areas) ? areas : []))
    if (typeof off === 'function') return off
  } catch {
    // Fall back to the estimate below.
  }
  const update = () => fn(estimatedReservedAreas(window.innerWidth, window.innerHeight))
  window.addEventListener('resize', update)
  update()
  return () => window.removeEventListener('resize', update)
}

// The SDK's estimate (legion-sdk ui.estimatedAreas): an 8 px margin round one row of buttons,
// the whole width on narrow phones, and the chat feed under it.
function estimatedReservedAreas(w, h) {
  const compact = w < 640 || h <= 500
  const toolbarHeight = 16 + (w < 640 ? 32 : w < 768 ? 40 : 44)
  const chatWidth = compact ? Math.min(w * 0.7, 260) : Math.min(w * 0.8, 360)
  return [
    { id: 'toolbar', left: 0, top: 0, width: Math.min(w, w < 480 ? w : 330), height: toolbarHeight },
    { id: 'chat', left: 0, top: toolbarHeight, width: Math.round(chatWidth + 8), height: compact ? 140 : 180 },
  ]
}

export function requestFullscreen(on) {
  try {
    const SDK = sdk()
    if (!SDK) return
    if (on) SDK.portal.requestFullscreen()
    else SDK.portal.exitFullscreen()
  } catch {
    // Ignore.
  }
}

// --- Identity + friends for the game server (net.js) ---------------------------------
// The signed-in Bloxity id, else a stable per-browser guest id (`guest-...`: it names the
// server's guest profile, it is not progress itself).
export function userId() {
  const u = authState.user
  const id = u?.id ?? u?.userId ?? u?._id
  return id ? String(id) : guestId()
}

// This browser's own guest id: the server keeps a signed-out player's progress under it, and
// hands that progress to the account they make.
let guest = ''
export function guestId() {
  if (guest) return guest
  let g = ''
  try {
    g = localStorage.getItem('clean-a-pool.guest') || ''
    if (!g) localStorage.setItem('clean-a-pool.guest', (g = `guest-${Math.random().toString(36).slice(2, 12)}`))
  } catch {
    g = `guest-${Math.random().toString(36).slice(2, 12)}`
  }
  guest = g
  return g
}

// Friend requests (docs: social.sendFriendRequest), for the players you just cleaned with.
export const canAddFriends = () => !!authState.user && typeof sdk()?.social?.sendFriendRequest === 'function'
export async function sendFriendRequest(userId) {
  try {
    return (await sdk().social.sendFriendRequest(userId)) || { success: false }
  } catch {
    return { success: false }
  }
}

// The signed-in player's friends' user ids, for Friends Only parties. Best effort: the SDK's
// social API differs between builds, so every shape is probed and [] means "unknown".
export async function getFriendIds() {
  try {
    const S = sdk()
    const fn = S?.social?.getFriends || S?.friends?.list || S?.auth?.getFriends
    if (typeof fn !== 'function') return []
    const list = await fn.call(S.social || S.friends || S.auth)
    const arr = Array.isArray(list) ? list : list?.friends || list?.data || []
    return arr.map((f) => String(f?.id ?? f?.userId ?? f?._id ?? f)).filter((v) => v && v !== 'undefined').slice(0, 500)
  } catch {
    return []
  }
}

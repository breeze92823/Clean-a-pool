// GameAnalytics (docs.gameanalytics.com, npm `gameanalytics`): the game's only door to it. Like
// bloxity.js, nothing here may throw or block the game: without keys (VITE_GA_GAME_KEY /
// VITE_GA_SECRET_KEY) the SDK is never even downloaded and every call is a no-op.
//
// Events sent before the SDK is up (it waits for Bloxity sign-in so the user id is right) are held
// and sent once it is. Only Coins and Wins exist as currencies: nothing is sold for real money or
// premium currency, so there are no business events.
import * as bloxity from './bloxity.js'
import { CLASS_SPIN, CLASSES, DAILY_REWARDS, DAILY_SKIP, SPIN_PACKS, WHEEL } from './lobby/data.js'

const GAME_KEY = import.meta.env.VITE_GA_GAME_KEY || ''
const SECRET_KEY = import.meta.env.VITE_GA_SECRET_KEY || ''
const BUILD = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '0.0.0'

// Whitelists GameAnalytics needs before initialize (max 20 values each; currencies [A-Za-z] only).
export const CURRENCIES = ['Coins', 'Wins']
export const ITEM_TYPES = ['job', 'tool', 'pet', 'upgrade', 'gamepass', 'cosmetic', 'franchise', 'pool', 'pass', 'task', 'achievement', 'spin', 'daily', 'class', 'chest', 'rental', 'winpack', 'starter', 'item']
const CLASS_IDS = CLASSES.map((c) => c.id).slice(0, 20)
const DEVICES = ['desktop', 'touch']
const ACCOUNTS = ['guest', 'user']

const AUTH_WAIT_MS = 3000 // longest wait for Bloxity sign-in before starting with what we have
const HIDDEN_END_MS = 60_000 // a tab hidden this long ends the session (a quick alt-tab does not)
const MAX_HELD = 200 // events kept while the SDK starts

let GA = null // gameanalytics.GameAnalytics once initialized
let E = null // the SDK's enums
let starting = false
let held = []
let stopped = false
let hideTimer = 0
const dims = { cls: 'starter', device: '', account: '' }

export const enabled = () => !!(GAME_KEY && SECRET_KEY)

// Safe ids: GameAnalytics accepts [A-Za-z0-9 -_.()!?] up to 64 chars a part; keep to 32.
const part = (v) => String(v ?? '').replace(/[^A-Za-z0-9 \-_.()!?]/g, '_').slice(0, 32)

function call(fn) {
  if (!enabled()) return
  if (!GA) {
    if (held.length < MAX_HELD) held.push(fn)
    return
  }
  try {
    fn()
  } catch (err) {
    if (import.meta.env.DEV) console.warn('[analytics] call failed', err)
  }
}

function waitForAuth() {
  return new Promise((resolve) => {
    let off = () => {}
    const timer = setTimeout(() => (off(), resolve()), AUTH_WAIT_MS)
    off = bloxity.subscribeAuth((a) => {
      if (!a.ready) return
      clearTimeout(timer)
      queueMicrotask(() => off()) // subscribeAuth may call back before `off` is assigned
      resolve()
    })
  })
}

const deviceKind = () => (window.matchMedia?.('(pointer: coarse)').matches ? 'touch' : 'desktop')
const accountKind = () => (bloxity.authState.user ? 'user' : 'guest')

function applyDims() {
  if (CLASS_IDS.includes(dims.cls)) GA.setCustomDimension01(dims.cls)
  GA.setCustomDimension02(dims.device)
  GA.setCustomDimension03(dims.account)
}

// Starts GameAnalytics: once, after bloxity.init(). Resolves when it is up (or skipped).
export async function init() {
  if (starting || !enabled()) return
  starting = true
  try {
    await waitForAuth()
    const mod = await import('gameanalytics')
    const ga = mod.gameanalytics
    E = ga
    const G = ga.GameAnalytics

    G.setEnabledInfoLog(import.meta.env.DEV)
    G.setEnabledVerboseLog(import.meta.env.DEV && new URLSearchParams(location.search).has('gaverbose'))
    G.configureBuild(BUILD)
    // The Bloxity account id when signed in, else this browser's stable guest id (decided up
    // front: changing it later would count every player as new).
    const uid = String(bloxity.userId()).slice(0, 64)
    if (uid) G.configureUserId(uid)
    G.configureAvailableResourceCurrencies(CURRENCIES)
    G.configureAvailableResourceItemTypes(ITEM_TYPES)
    G.configureAvailableCustomDimensions01(CLASS_IDS)
    G.configureAvailableCustomDimensions02(DEVICES)
    G.configureAvailableCustomDimensions03(ACCOUNTS)
    GA = G
    dims.device = deviceKind()
    dims.account = accountKind()
    applyDims() // before initialize, so the first session start carries them
    G.initialize(GAME_KEY, SECRET_KEY)

    bloxity.subscribeAuth(() => {
      const next = accountKind()
      if (next === dims.account) return
      dims.account = next
      call(() => GA.setCustomDimension03(next))
    })
    installSessionHandling()

    for (const fn of held.splice(0)) call(fn)
  } catch (err) {
    console.warn('[analytics] GameAnalytics failed to start; running without it', err)
    GA = null
    held = []
  }
}

// The SDK ends the session itself on page unload. A hidden tab (mobile app switch, minimized
// window) is ours: end the session if it stays hidden, and pick up again when it is back.
function installSessionHandling() {
  const stop = () => {
    clearTimeout(hideTimer)
    if (stopped || !GA) return
    stopped = true
    try {
      GA.onStop()
    } catch {
      // Ending anyway.
    }
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      clearTimeout(hideTimer)
      hideTimer = setTimeout(stop, HIDDEN_END_MS)
      return
    }
    clearTimeout(hideTimer)
    if (!stopped) return
    stopped = false
    call(() => GA.onResume())
  })
  // Mobile browsers may discard a hidden page without beforeunload.
  window.addEventListener('pagehide', stop)
}

// Ends the session now (the game is shutting down: bloxity teardown).
export function endSession() {
  clearTimeout(hideTimer)
  if (!GA || stopped) return
  stopped = true
  call(() => GA.onStop())
}

// --- Dimensions ---------------------------------------------------------------------------
// The player's class (lobby/data.js CLASSES id). Unknown ids are ignored.
export function setClass(id) {
  if (!CLASS_IDS.includes(id) || id === dims.cls) return
  dims.cls = id
  call(() => GA.setCustomDimension01(id))
}

// --- Events -------------------------------------------------------------------------------
// status: 'start' | 'complete' | 'fail'. Levels in order: p1 (required), then p2, then p3.
// `score` (an integer) only on complete/fail.
export function progression(status, p1, p2, p3, score) {
  const a = part(p1)
  if (!a) return
  const b = p2 ? part(p2) : ''
  const c = b && p3 ? part(p3) : ''
  call(() => {
    const st = { start: E.EGAProgressionStatus.Start, complete: E.EGAProgressionStatus.Complete, fail: E.EGAProgressionStatus.Fail }[status]
    if (st === undefined) return
    if (Number.isFinite(score) && status !== 'start') GA.addProgressionEvent(st, a, b, c, Math.round(score))
    else GA.addProgressionEvent(st, a, b, c)
  })
}

// flow: 'source' (earned) | 'sink' (spent). currency: 'Coins' | 'Wins'. itemType from ITEM_TYPES.
// Send totals (one per job, purchase or reward), never one per pickup.
export function resource(flow, currency, amount, itemType, itemId) {
  if (!(amount > 0) || !CURRENCIES.includes(currency) || !ITEM_TYPES.includes(itemType)) return
  const id = part(itemId) || itemType
  call(() => {
    const f = flow === 'sink' ? E.EGAResourceFlowType.Sink : E.EGAResourceFlowType.Source
    GA.addResourceEvent(f, currency, amount, itemType, id)
  })
}

// id: 1 to 5 parts joined by ':' (e.g. 'Job:Time'). Each part is made safe here.
export function design(id, value) {
  const eventId = String(id).split(':').slice(0, 5).map(part).filter(Boolean).join(':')
  if (!eventId) return
  call(() => (Number.isFinite(value) ? GA.addDesignEvent(eventId, value) : GA.addDesignEvent(eventId)))
}

// severity: 'debug' | 'info' | 'warning' | 'error' | 'critical'.
export function error(severity, message) {
  const msg = String(message ?? '').slice(0, 8000)
  call(() => {
    const S = E.EGAErrorSeverity
    const sev = { debug: S.Debug, info: S.Info, warning: S.Warning, error: S.Error, critical: S.Critical }[severity] ?? S.Error
    GA.addErrorEvent(sev, msg)
  })
}

// action: 'show' | 'clicked' | 'failed' | 'reward'. type: 'interstitial' | 'banner' | 'rewarded'.
// The ad network is always Bloxity's portal.
export function ad(action, type, placement) {
  call(() => {
    const A = E.EGAAdAction
    const T = E.EGAAdType
    const act = { show: A.Show, clicked: A.Clicked, failed: A.FailedShow, reward: A.RewardReceived }[action]
    const kind = { interstitial: T.Interstitial, banner: T.Banner, rewarded: T.RewardedVideo }[type]
    if (act === undefined || kind === undefined) return
    GA.addAdEvent(act, kind, 'bloxity', part(placement) || 'game')
  })
}

// --- Game actions (lobby/state.js) ------------------------------------------------------------
// Every economy action ends here with what it did to the wallet (`delta` = { coins, wins }, the
// real change, so every multiplier is counted). `delta` null: the server decided the outcome and
// applies it itself (spin, calendar, class roll), so the amount comes from the data instead.
const ACTION_ITEM = {
  buyTool: 'tool',
  buyPet: 'pet',
  buyUpgrade: 'upgrade',
  buyGamepass: 'gamepass',
  buyWinPack: 'winpack',
  buyCosmetic: 'cosmetic',
  buyPassPremium: 'pass',
  buyNextTier: 'pass',
  claimPass: 'pass',
  claimTask: 'task',
  rerollTask: 'task',
  claimAch: 'achievement',
  chest: 'chest',
  unlockPool: 'pool',
  expandFranchise: 'franchise',
  rent: 'rental',
  spinPrize: 'spin',
  spinPack: 'spin',
  dailyWins: 'daily',
  dailySkipCost: 'daily',
  classCost: 'class',
}

function itemOf(type, a) {
  if (type === 'buyTool' && a.id === 'starter') return ['starter', 'starter_pack']
  const id = {
    buyPassPremium: 'premium',
    buyNextTier: 'next_tier',
    claimPass: `tier${(a.tier ?? 0) + 1}_${a.track}`,
    chest: 'chest',
    expandFranchise: 'expand',
    spinPack: `pack_${a.count}`,
    dailyWins: a.days?.length > 1 ? 'skip' : `day${(a.days?.[0] ?? 0) + 1}`,
    dailySkipCost: 'skip',
    classCost: `roll_${a.pay}`,
  }[type]
  return [ACTION_ITEM[type], id ?? a.id]
}

// What a server-decided outcome does to the wallet.
function expected(type, a) {
  if (type === 'spinPrize') {
    const w = WHEEL.prizes.find((p) => p.id === a.id)
    return { coins: 0, wins: w?.kind === 'wins' ? w.amount : 0 }
  }
  if (type === 'spinPack') return { coins: -(SPIN_PACKS.find((p) => p.count === a.count)?.coins || 0), wins: 0 }
  if (type === 'dailyWins') return { coins: 0, wins: (a.days || []).reduce((n, i) => n + (DAILY_REWARDS[i] || 0), 0) }
  if (type === 'dailySkipCost') return { coins: -DAILY_SKIP.coins, wins: 0 }
  if (type === 'classCost') return { coins: a.pay === 'coins' ? -CLASS_SPIN.coins : 0, wins: 0 }
  return { coins: 0, wins: 0 }
}

function wallet(delta, itemType, itemId) {
  for (const [key, currency] of [['coins', 'Coins'], ['wins', 'Wins']]) {
    const n = Math.round(delta[key] || 0)
    if (n) resource(n > 0 ? 'source' : 'sink', currency, Math.abs(n), itemType, itemId)
  }
}

// The running pool job: its progression ids and what it earned so far (sent once, at the end).
let job = null

function endJob(status, delta, result) {
  if (!job) return
  const coins = job.coins + Math.max(0, delta?.coins || 0)
  const wins = job.wins + Math.max(0, delta?.wins || 0)
  wallet({ coins, wins }, 'job', job.p1)
  if (status === 'complete') {
    progression('complete', job.p1, job.p2, null, result.stars)
    if (Number.isFinite(result.time)) design(`Job:Time:${job.p1}`, Math.round(result.time))
    if (result.firstWin) design('Job:FirstWinOfDay')
    if (result.late) design('Job:Late')
  } else progression('fail', job.p1, job.p2)
  job = null
}

export function action(type, args, result, delta) {
  if (!enabled() || result === false || result == null) return
  const a = args || {}
  const d = delta || expected(type, a)
  if (type === 'jobStart') {
    endJob('fail') // a job left without jobLeave
    job = { p1: a.kind === 'tutorial' ? 'tutorial' : a.location || a.kind || 'pool', p2: a.contract || 'normal', coins: 0, wins: 0 }
    progression('start', job.p1, job.p2)
    return
  }
  if (type === 'jobEarn') {
    if (job) job.coins += Math.max(0, d.coins)
    return
  }
  if (type === 'jobFinish') return endJob('complete', d, result)
  if (type === 'jobLeave') return endJob('fail', d)
  if (type === 'useItem') return design(`Item:Use:${a.id}`)
  if (type === 'expandFranchise') design('Franchise:Expand', result.level)
  if (!ACTION_ITEM[type]) return
  const [itemType, itemId] = itemOf(type, a)
  wallet(d, itemType, itemId)
}

// --- First-time player funnel (FTUE) ------------------------------------------------------------
// One design event per step, numbered so the steps sort in order in GameAnalytics
// ("FTUE:01_Loaded" ... "FTUE:12_JobComplete"); a funnel in the dashboard is made from them.
// Callers only send steps while the player has not finished their first job; each is sent once
// per page load. Each step's value is the seconds since the previous one (the first: since the
// page opened), so slow steps show where new players get stuck.
export const FTUE_STEPS = ['Loaded', 'PadEntered', 'JobStarted', 'IntroDone', 'AtPool', 'NetEquipped', 'TrashScooped', 'BinEmptied', 'TrashCleared', 'Drained', 'Scrubbed', 'JobComplete']
const ftueSent = new Set()
let ftueAt = 0 // performance.now() of the last step (0 = page start)
let ftueLast = '' // the last step's id part, e.g. '05_AtPool'
export function ftue(step) {
  const i = FTUE_STEPS.indexOf(step)
  if (i < 0) return
  ftueSend(`${String(i + 1).padStart(2, '0')}_${step}`)
}
// A mark inside a long step, numbered like the step it follows so it sorts between that step and
// the next: ftueSub('Drained', 'Scrub25') -> "FTUE:10_Scrub25". Same rules (once per page load,
// value = seconds since the last step or mark).
export function ftueSub(after, sub) {
  const i = FTUE_STEPS.indexOf(after)
  if (i < 0 || !sub) return
  ftueSend(`${String(i + 1).padStart(2, '0')}_${sub}`)
}
function ftueSend(id) {
  if (ftueSent.has(id)) return
  ftueSent.add(id)
  const now = performance.now()
  const seconds = Math.round((now - ftueAt) / 100) / 10
  ftueAt = now
  ftueLast = id
  design(`FTUE:${id}`, seconds)
}

// --- The Esc menu (Boxity's pause menu) ---------------------------------------------------------
// Boxity never says when its menu closes, or when a player leaves from it. So: "Menu:Open:<where>"
// when it opens, and "Menu:Resume:<where>" (value: seconds it was open) at the player's next
// click, tap or key in the game. A funnel Open -> Resume per place shows who left from the menu.
let placeOf = () => 'Lobby' // set by main.js: where the player is now
let menu = null // { where, at } while open
// fn() -> 'Lobby' | 'Intro' | 'Job:<phase>' | 'FTUE' (a new player's first job, named here by the
// tutorial step they reached).
export function setPlace(fn) {
  placeOf = fn
}
function place() {
  let where = 'Lobby'
  try {
    where = placeOf() || 'Lobby'
  } catch {
    // Keep the default.
  }
  return where === 'FTUE' ? `FTUE:${ftueLast || '00_Start'}` : where
}
function resumed(e) {
  if (!menu || (e.type === 'keydown' && e.code === 'Escape')) return
  if (performance.now() - menu.at < 400) return // the click or key that opened it
  const { where, at } = menu
  menu = null
  removeEventListener('pointerdown', resumed, true)
  removeEventListener('keydown', resumed, true)
  design(`Menu:Resume:${where}`, Math.round((performance.now() - at) / 100) / 10)
}
export function menuOpened() {
  if (menu) return
  menu = { where: place(), at: performance.now() }
  design(`Menu:Open:${menu.where}`)
  addEventListener('pointerdown', resumed, true)
  addEventListener('keydown', resumed, true)
}

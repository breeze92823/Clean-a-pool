// The local player's progress and every way it changes. The changes themselves are the shared
// rules (rules/rules.js). Against a server that stores this player (cloudsave.js) each change is
// shown at once and sent as an action; the server applies the same rules and its copy wins.
// Progress is saved by the server only: nothing is written in the browser, so without a server
// keeping the player (offline, no database) it lasts until the page is closed.
//
// Currencies: Coins (money) and Wins. Nothing is ever bought with a premium currency.
import { ACHIEVEMENTS, PASS, seasonReward } from './data.js'
import { knobs } from '../knobs.js'
import * as R from '../rules/rules.js'
import * as analytics from '../analytics.js'

const listeners = new Set()
export const onChange = (fn) => (listeners.add(fn), () => listeners.delete(fn))
function changed(what) {
  for (const fn of listeners) fn(what)
}
export const touch = changed

export const state = withOffline(R.merge(null))
// Read-only for the pool level (src/level): the strongest equipped cleaning tool. Not saved.
Object.defineProperty(state, 'tool', {
  enumerable: false,
  get: () => state.gear.magnet || state.gear.watergun || state.gear.cyclone || state.gear.brush || state.gear.net || 'net',
})

// `offline` is this session's own spin / calendar bookkeeping (lobby/economy.js).
function withOffline(data, offline) {
  return { ...data, offline: { spins: 1, spinAt: 0, dailyDay: 0, dailyLast: -1, dailyClaimed: [], ...offline } }
}
// --- The server's side (cloudsave.js) -----------------------------------------------
let authority = null // (type, args) -> Promise of the server's result
let clockOffset = 0 // server ms - local ms
let holdUntil = 0
let held = null
export function setAuthority(fn, offset = 0) {
  authority = fn
  clockOffset = offset
}
export const serverRun = () => !!authority

// The server's copy replaces ours.
export function adopt(data) {
  if (Date.now() < holdUntil) {
    held = data
    return
  }
  const next = withOffline(R.merge(data, Date.now() + clockOffset), state.offline)
  for (const k of Object.keys(state)) delete state[k]
  Object.assign(state, next)
  changed('sync')
}
// Keeps the server's copy back for a moment, so a wheel can stop before its prize shows.
export function holdSync(ms) {
  holdUntil = Date.now() + ms
}
export function releaseSync() {
  holdUntil = 0
  const data = held
  held = null
  if (data) adopt(data)
}

// --- Running the rules --------------------------------------------------------------
const session = {}
const context = (extra) => ({ now: Date.now() + clockOffset, knobs, session, random: Math.random, ...extra })

// Applies an action here and, when the server keeps this player, sends it there too.
function run(type, args = {}, extra) {
  const before = { coins: state.coins, wins: state.wins }
  // Franchise Expansion also resets Coins: only its price is spent.
  const price = type === 'expandFranchise' ? R.franchiseCost(state) : 0
  const result = R.apply(state, type, args, context(extra))
  if (result !== false) {
    changed(type)
    if (authority && R.CLIENT_ACTIONS.has(type)) void authority(type, args)
    analytics.action(type, args, result, price ? { coins: -price, wins: 0 } : walletChange(before))
  }
  return result
}
const walletChange = (before) => ({ coins: state.coins - before.coins, wins: state.wins - before.wins })
// An outcome the server decides and applies itself (spin prize, calendar, class): applied here
// only when there is no server keeping the player; otherwise its copy brings it.
export function local(type, args) {
  if (authority) {
    analytics.action(type, args, true, null) // the server applies it; the amount comes from the data
    return true
  }
  const before = { coins: state.coins, wins: state.wins }
  const ok = R.apply(state, type, args, context()) !== false
  if (ok) {
    changed(type)
    analytics.action(type, args, true, walletChange(before))
  }
  return ok
}

// --- Derived values ---------------------------------------------------------------
export const now = () => (Date.now() + clockOffset) / 1000
// Pass tiers reached (0..50); tier i (0-based) is claimable once level() > i.
export const level = () => R.level(state)
export const cls = () => R.cls(state)
export const upgradeBonus = (id) => R.upgradeBonus(state, id)
export const baseMult = () => R.baseMult(state)
export const coinMult = () => R.coinMult(state, { knobs })
export const winsMult = () => R.winsMult(state)
export const gearPower = () => R.gearPower(state)
export const topTier = () => R.topTier(state)
export const poolTier = (loc) => R.poolTier(state, loc)
export const poolHard = (loc) => R.poolHard(state, loc)
export const poolStars = (id) => R.poolStars(state, id)
export const contractOpen = (id, cid) => R.contractOpen(state, id, cid)
export const franchisePower = () => R.franchisePower(state)
export const nextTierCost = () => R.nextTierCost(state)
export const buyCosmetic = (id) => run('buyCosmetic', { id })
export const equipCosmetic = (kind, id) => run('equipCosmetic', { kind, id })
export const setTitle = (id) => run('setTitle', { id })
export const titleName = () => R.titleName(state)
// Name-tag badge shown to the others: Franchise Level (+ title, see cosmetics).
export const badge = () => [state.franchise ? `★${state.franchise}` : '', R.titleName(state)].filter(Boolean).join(' ')
export const franchiseCost = () => R.franchiseCost(state)
export const franchiseReady = () => R.franchiseReady(state)
export const expandFranchise = () => run('expandFranchise')
export const hasMastery = (id, mid) => R.hasMastery(state, id, mid)
export const dailyPoolReward = () => R.dailyPoolReward(state)
export const winPacksToday = () => R.winPacksToday(state)
export const winPackPrice = (pack) => R.winPackPrice(state, pack)
export const speedMult = () => 1 + upgradeBonus('speed') + (cls().bonus.speed || 0) + (state.speedUntil > now() ? 0.25 : 0)
export const ownedToolCount = () => R.ownedToolCount(state)
export const canAfford = (c) => R.canAfford(state, c)
export const foundCount = () => Object.keys(state.collection || {}).length
export const owns = (id) => (id === 'starter' ? state.starter : !!state.tools[id])

// --- Actions ------------------------------------------------------------------------
export const buyTool = (id) => run('buyTool', { id })
export const equipTool = (id) => run('equipTool', { id })
export const buyPet = (id) => run('buyPet', { id })
export const equipPet = (id) => run('equipPet', { id })
export const buyUpgrade = (id) => run('buyUpgrade', { id })
export const buyGamepass = (id) => run('buyGamepass', { id })
export const buyWinPack = (id) => run('buyWinPack', { id })
export const useItem = (id) => run('useItem', { id })
export const buyPassPremium = () => run('buyPassPremium')
export const buyNextTier = () => run('buyNextTier')
export const unlockPool = (id) => run('unlockPool', { id })
export const claimTask = (t) => run('claimTask', { id: t.id })
export const claimAch = (a) => run('claimAch', { id: a.id })
export const claimPass = (tier, track) => (run('claimPass', { tier, track }) ? seasonReward(state.season || 1, tier, track) : null)
export const visit = () => run('visit')
export const walk = (n) => run('walk', { n })
export const launch = (kind) => run('launch', { kind })
export const flag = (name) => run('flag', { name })
export const setMuted = (kind, on) => run('mute', { kind, on })
export const setClass = (id) => local('setClass', { id })
// The free reward chest: { coins } or false. The server rolls it when it keeps the player.
export async function openChest() {
  if (!authority) return run('chest')
  const r = (await authority('chest', {})) || false
  if (r) analytics.action('chest', {}, r, { coins: r.coins || 0, wins: 0 })
  return r
}

// --- The pool job ---------------------------------------------------------------------
export const jobStart = (location, kind, contract = 'normal') => run('jobStart', { location, kind, contract }, { partyLocation: location, partyContract: kind === 'party' ? contract : undefined })
export const jobEarn = (what, args) => run('jobEarn', { what, ...args })
export const rent = (id) => run('rent', { id })
export const jobFinish = (args, partners) => run('jobFinish', args, { partners })
export const jobLeave = () => run('jobLeave')

// --- Daily tasks, achievements, pass, pools ------------------------------------------
export const taskProgress = (t) => R.taskProgress(state, t)
export const taskClaimed = (t) => R.taskClaimed(state, t)
export const achProgress = (a) => R.achProgress(state, a)
export const dailyTasks = () => R.dailyTasks(state)
export const taskCoins = (t) => R.taskCoins(state, t)
export const rerollCost = () => R.rerollCost(state)
export const rerollTask = (t) => run('rerollTask', { id: t.id })
export const classPityLeft = () => R.classPityLeft(state)
export const jackpotPityLeft = () => R.jackpotPityLeft(state)
export const claimableCount = () =>
  dailyTasks().filter((t) => !taskClaimed(t) && taskProgress(t) >= t.goal).length +
  ACHIEVEMENTS.filter((a) => !state.achClaimed[a.id] && achProgress(a) >= a.goal).length
export const passClaimable = (tier, track) => R.passClaimable(state, tier, track)
export const passClaimableCount = () => PASS.tiers.reduce((n, _t, i) => n + (passClaimable(i, 'free') ? 1 : 0) + (passClaimable(i, 'prem') ? 1 : 0), 0)
// Open when it is the first, was bought early, or the pool before it has been finished.
// Event pools are open (free) while their season runs.
export const poolOpen = (id) => R.poolOpen(state, id, Date.now() + clockOffset)

// The lobby systems the game server owns: the Poolside Spin (spin count, free-spin clock, prize
// roll), the Daily Rewards calendar (server UTC clock, claims, Skip Rewards) and the class roll.
// With a persistent server every call goes to it (backend WorldRoom: spin / buySpins / claimDaily /
// dailySkip / classRoll) and the result comes back; offline the same rules run locally in memory
// (`state.offline`), so the lobby works either way. The client pays (Coins) and grants the prizes.
import * as bloxity from '../bloxity.js'
import { net, on as onNet, online, send, serverNow } from '../net.js'
import { CLASSES, DAILY_REWARDS, DAILY_SKIP, SPIN_PACKS, WHEEL } from './data.js'
import * as S from './state.js'

const DAY = 86_400_000
const utcDay = (ms) => Math.floor(ms / DAY)
const listeners = new Set()
const emit = () => listeners.forEach((fn) => fn())

// The server owns the spin count and the calendar only when it can keep them past this connection
// (database: `persistence` message). Otherwise (no database, offline) they are kept in memory for
// this session only.
let persistent = false
const serverOwns = () => online() && persistent

// Live views (local ms clock).
const spin = { spins: 0, nextAt: 0, known: false }
const daily = { unlocked: 0, claimed: [], nextAt: 0, known: false }

function localSpin() {
  const o = S.state.offline
  const t = Date.now()
  if (!o.spinAt) o.spinAt = t + WHEEL.cooldown * 1000
  while (o.spins < WHEEL.cap && t >= o.spinAt) {
    o.spins++
    o.spinAt += WHEEL.cooldown * 1000
  }
  if (o.spins >= WHEEL.cap) o.spinAt = t + WHEEL.cooldown * 1000
  Object.assign(spin, { spins: o.spins, nextAt: o.spinAt, known: true })
}
function localDaily() {
  const o = S.state.offline
  const today = utcDay(Date.now())
  if (o.dailyLast < today) {
    if (o.dailyDay === 0 || o.dailyClaimed.length >= DAILY_REWARDS.length) {
      o.dailyDay = 1
      o.dailyClaimed = []
    } else o.dailyDay = Math.min(DAILY_REWARDS.length, o.dailyDay + 1)
    o.dailyLast = today
    S.touch('daily')
  }
  Object.assign(daily, { unlocked: o.dailyDay, claimed: [...o.dailyClaimed], nextAt: (today + 1) * DAY, known: true })
}
const toLocal = (serverMs) => serverMs - (serverNow() - Date.now())

// Server pushes.
onNet('persistence', (m) => {
  persistent = !!m?.persistent
  if (persistent) daily.known = false // nothing to claim until the server's calendar is here
  else {
    localSpin()
    localDaily()
  }
  emit()
})
onNet('spins', (m) => {
  if (!persistent) return
  Object.assign(spin, { spins: m.spins, nextAt: toLocal(m.nextAt), known: true })
  emit()
})
onNet('daily', (m) => {
  if (!persistent) return
  Object.assign(daily, { unlocked: m.unlocked, claimed: m.claimed, nextAt: toLocal(m.nextAt), known: true })
  emit()
})
onNet('status', () => {
  if (!online()) persistent = false
  if (!serverOwns()) {
    localSpin()
    localDaily()
    emit()
  }
})

// One request -> one reply (with a timeout so a lost server never hangs the UI).
function ask(type, msg, reply, ms = 6000) {
  return new Promise((resolve) => {
    let done = false
    const off = onNet(reply, (m) => {
      if (done) return
      done = true
      off()
      resolve(m)
    })
    if (!send(type, msg)) {
      done = true
      off()
      return resolve(null)
    }
    setTimeout(() => {
      if (done) return
      done = true
      off()
      resolve(null)
    }, ms)
  })
}

function roll(list) {
  const total = list.reduce((n, w) => n + w.weight, 0)
  let r = Math.random() * total
  for (const w of list) {
    if (r < w.weight) return w
    r -= w.weight
  }
  return list[list.length - 1]
}

// Grants a wedge's prize; returns a short message. (With a server keeping the player it already
// has; the prize just shows now.)
export function grantWedge(id) {
  const w = WHEEL.prizes.find((p) => p.id === id)
  if (!w) return ''
  S.releaseSync()
  S.local('spinPrize', { id })
  // 'spins': the server already added them (offline: spinOnce adds them).
  return w.kind === 'wins' ? `+${w.amount} Wins` : w.label
}

export const economy = {
  onChange: (fn) => (listeners.add(fn), () => listeners.delete(fn)),
  spin,
  daily,
  refresh() {
    if (!serverOwns()) {
      localSpin()
      localDaily()
    }
  },
  // { ok, id } | { ok: false, reason }.
  async spinOnce() {
    if (serverOwns()) {
      S.holdSync(8000) // until the wheel stops
      const r = await ask('spin', {}, 'spinResult')
      if (!r) return { ok: false, reason: 'server' }
      Object.assign(spin, { spins: r.spins, nextAt: toLocal(r.nextAt), known: true })
      emit()
      return r
    }
    localSpin()
    const o = S.state.offline
    if (o.spins < 1) return { ok: false, reason: 'none' }
    o.spins--
    // Bad-luck protection: the jackpot is certain by the WHEEL.pity-th spin.
    const w = S.jackpotPityLeft() <= 1 ? WHEEL.prizes.find((p) => p.jackpot) : roll(WHEEL.prizes)
    if (w.id === 'spins8') o.spins += w.amount
    localSpin()
    S.touch('spin')
    emit()
    return { ok: true, id: w.id }
  },
  // A rewarded ad for one free spin. Online the server checks Boxity's reward token first.
  async adSpin() {
    const ad = await bloxity.showRewarded('free-spin')
    if (ad.status !== 'completed') return false
    if (serverOwns()) {
      const r = await ask('adSpin', { rewardToken: ad.rewardToken }, 'adSpinResult', 12000)
      if (!r?.ok) return false
      Object.assign(spin, { spins: r.spins, nextAt: toLocal(r.nextAt), known: true })
    } else {
      S.state.offline.spins++
      localSpin()
      S.touch('spin')
    }
    emit()
    return true
  },
  // Pays in Coins, then adds the spins (server-held online).
  buySpins(count) {
    const pack = SPIN_PACKS.find((p) => p.count === count)
    if (!pack || !S.canAfford({ coins: pack.coins })) return false
    S.local('spinPack', { count })
    if (serverOwns()) send('buySpins', { count })
    else {
      S.state.offline.spins += count
      localSpin()
      S.touch('spin')
      emit()
    }
    return true
  },
  dailyClaimable: () => daily.known && daily.claimed.length < daily.unlocked,
  // Claims day i (0-based); grants its Wins only once the server stored it.
  async claimDaily(i) {
    let ok = false
    if (serverOwns()) {
      const r = await ask('claimDaily', { day: i }, 'dailyResult')
      if (r) Object.assign(daily, { unlocked: r.unlocked, claimed: r.claimed, nextAt: toLocal(r.nextAt), known: true })
      ok = !!r?.ok
    } else {
      localDaily()
      const o = S.state.offline
      if (i >= 0 && i < o.dailyDay && !o.dailyClaimed.includes(i)) {
        o.dailyClaimed.push(i)
        ok = true
        localDaily()
      }
    }
    if (ok) S.local('dailyWins', { days: [i] })
    emit()
    return ok
  },
  // Skip Rewards: pays Coins, claims the rest; returns the days granted ([] when there was
  // nothing to claim or it failed, null when it can't be afforded).
  async skipDaily() {
    if (!S.canAfford(DAILY_SKIP)) return null
    let days = []
    if (serverOwns()) {
      const r = await ask('dailySkip', {}, 'dailySkipResult')
      if (r?.ok) {
        days = r.days
        Object.assign(daily, { unlocked: r.unlocked, claimed: r.claimed, nextAt: toLocal(r.nextAt), known: true })
      }
    } else {
      const o = S.state.offline
      for (let i = 0; i < DAILY_REWARDS.length; i++) if (!o.dailyClaimed.includes(i)) days.push(i)
      o.dailyDay = DAILY_REWARDS.length
      o.dailyClaimed = DAILY_REWARDS.map((_, i) => i)
      localDaily()
    }
    if (days.length) {
      S.local('dailySkipCost')
      S.local('dailyWins', { days })
    }
    emit()
    return days
  },
  // Takes the roll's cost (`pay`: 'free' | 'credit' | 'coins') and returns a class id, or null.
  // Online the server rolls (its odds) and takes the cost; offline both happen here.
  async rollClass(pay) {
    if (online()) {
      const r = await ask('classRoll', { pay }, 'classResult')
      if (r) {
        if (!r.ok) return null
        S.local('classCost', { pay })
        return r.id
      }
      if (S.serverRun()) return null
    }
    if (!S.local('classCost', { pay })) return null
    if (S.classPityLeft() <= 1) return 'allRounder' // bad-luck protection
    return roll(CLASSES.filter((c) => c.weight > 0)).id
  },
}

economy.refresh()
void net

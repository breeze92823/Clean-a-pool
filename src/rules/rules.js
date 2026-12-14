// The game's economy rules: every change to money, items and progress is an action here. The
// game server runs this same file (a copy in backend src/shared/, made by scripts/sync-rules.js)
// and its result is the one that counts; the client runs it to show the change at once, and on
// its own for offline play. Pure: no DOM, no storage, time and randomness come from `ctx`.
//
// ctx = { now: ms, knobs: { coins, xp }, session: {}, partners, partyLocation, random() }
// `session` is per connection (the running pool job, rate limits) and is never saved.
import { ACHIEVEMENTS, CHAIN, CHEST, CLASSES, CLASS_SPIN, DAILY_POOL, DAILY_REWARDS, DAILY_SKIP, DAILY_TASKS, DEFAULT_GEAR, eventLive, GAMEPASSES, ITEMS, LOCATIONS, PASS, PETS, PLUS, SPIN_PACKS, START_COINS, START_WINS, STARTER_PACK, TOOLS, UPGRADES, WHEEL, WIN_PACKS, upgradeCost } from '../lobby/data.js'
import { ITEM_COINS, MURAL_COINS, RENTALS, SECTION_COINS, STAIN_COINS, STREAK, TREASURES, variantFor } from '../level/data.js'

const POOL_SECTIONS = 80 // every pool basin has this many (level/pool.js)
const day = (ms) => new Date(ms).toISOString().slice(0, 10)

export function fresh(now = Date.now()) {
  return {
    coins: START_COINS,
    wins: START_WINS,
    tools: { net: true, sponge: true }, // owned tool ids
    gear: { ...DEFAULT_GEAR }, // group -> equipped tool id
    starter: false, // Starter Pack bought
    pets: {}, // owned robot ids
    pet: null, // equipped robot
    items: { scan: 0, speed: 0, cleanTools: 0 },
    speedUntil: 0, // a Speed Boost running until (s)
    cls: 'starter',
    classSpins: 0, // spin credits earned from the pass
    classFreeUsed: false,
    upgrades: {},
    passes: {}, // owned gamepass ids
    passPremium: false,
    passXP: 0,
    passClaimed: {}, // "tier_free" / "tier_prem"
    chestReadyAt: 0,
    stats: { walked: 0, spent: 0, spins: 0, parties: 0, chests: 0, visits: 0, dirt: 0, restores: 0, best: 0 },
    day: day(now),
    daily: {}, // per-day counters for DAILY_TASKS + claimed flags
    achClaimed: {},
    muted: { music: false, sfx: false },
    pools: { done: {}, unlocked: {} },
    collection: {}, // pool level finds: treasure/critter/mural id -> times found
    introSeen: false,
    tutorialDone: false,
  }
}
export const STATE_KEYS = Object.keys(fresh())

// A saved object (localStorage or the database) over the defaults, unknown fields dropped.
export function merge(raw, now = Date.now()) {
  const base = fresh(now)
  if (raw && typeof raw === 'object') {
    for (const k of STATE_KEYS) if (raw[k] !== undefined && (raw[k] !== null || k === 'pet')) base[k] = raw[k]
    const f = fresh(now)
    for (const k of ['stats', 'muted', 'items', 'gear']) base[k] = { ...f[k], ...raw[k] }
    base.pools = { done: {}, unlocked: {}, ...raw.pools }
  }
  return rollDay(base, now)
}
export function rollDay(s, now) {
  if (s.day !== day(now)) {
    s.day = day(now)
    s.daily = {}
  }
  return s
}

// --- Derived values ---------------------------------------------------------------
export const level = (s) => Math.min(PASS.tiers.length, Math.floor(s.passXP / PASS.xpPerTier))
export const cls = (s) => CLASSES.find((c) => c.id === s.cls) || CLASSES[0]
export const upgradeBonus = (s, id) => (s.upgrades[id] || 0) * (UPGRADES.find((u) => u.id === id)?.step || 0)
export const baseMult = (s) => (s.passes.plus ? PLUS.mult : 1) * (s.passes.x2coins ? 2 : 1)
export const coinMult = (s, ctx) => baseMult(s) * (1 + upgradeBonus(s, 'coins') + (cls(s).bonus.coins || 0)) * (ctx?.knobs?.coins || 1)
export const ownedToolCount = (s) => Object.keys(s.tools).length
export const canAfford = (s, c) => (c?.wins ? s.wins >= c.wins : s.coins >= (c?.coins || 0))
export const taskProgress = (s, t) => Math.min(t.goal, s.daily[t.stat] || 0)
export const taskClaimed = (s, t) => !!s.daily['claimed_' + t.id]
export const achProgress = (s, a) => Math.min(a.goal, a.stat === 'tools' ? ownedToolCount(s) : s.stats[a.stat] || 0)
export const passClaimable = (s, tier, track) => level(s) > tier && !s.passClaimed[`${tier}_${track}`] && (track === 'free' || s.passPremium)
export function poolOpen(s, id, now = Date.now()) {
  const loc = LOCATIONS.find((l) => l.id === id)
  if (!loc) return false
  if (loc.event) return eventLive(loc, new Date(now))
  const i = CHAIN.indexOf(loc)
  return i === 0 || !!s.pools.unlocked[id] || !!s.pools.done[id] || !!s.pools.done[CHAIN[i - 1].id]
}

// --- Building blocks (never called by a client directly) --------------------------------
// `boosted`: earned by cleaning (every multiplier). `reward`: a fixed reward, which only the
// live event multiplies. Neither: purchases and refunds, as they are.
function addCoins(s, ctx, n, { boosted = true, reward = false } = {}) {
  const amount = Math.round(n > 0 ? n * (boosted ? coinMult(s, ctx) : reward ? ctx.knobs?.coins || 1 : 1) : n)
  s.coins = Math.max(0, s.coins + amount)
  return amount
}
const addWins = (s, n) => {
  s.wins = Math.max(0, s.wins + n)
}
function addXP(s, ctx, n, { reward = true } = {}) {
  s.passXP = Math.min(s.passXP + (reward ? Math.round(n * (ctx.knobs?.xp || 1)) : n), PASS.tiers.length * PASS.xpPerTier)
}
function bump(s, stat, n = 1) {
  s.stats[stat] = (s.stats[stat] || 0) + n
  if (DAILY_TASKS.some((t) => t.stat === stat)) s.daily[stat] = (s.daily[stat] || 0) + n
}
function pay(s, c) {
  if (!c) return true
  if (!canAfford(s, c)) return false
  if (c.wins) s.wins -= c.wins
  else {
    s.coins -= c.coins || 0
    s.stats.spent += c.coins || 0
  }
  return true
}
// A reward { coins, wins, xp, scan, speed, cleanTools, classSpin, pet, tool }.
function grant(s, ctx, r) {
  if (r.coins) addCoins(s, ctx, r.coins, { boosted: false, reward: true })
  if (r.wins) addWins(s, r.wins)
  if (r.xp) addXP(s, ctx, r.xp)
  for (const k of ['scan', 'speed', 'cleanTools']) if (r[k]) s.items[k] = (s.items[k] || 0) + r[k]
  if (r.classSpin) {
    s.classSpins += r.classSpin
    s.stats.classEarned = (s.stats.classEarned || 0) + r.classSpin
  }
  if (r.pet) {
    if (s.pets[r.pet]) addWins(s, 20) // a duplicate robot becomes Wins
    else {
      s.pets[r.pet] = true
      s.pet ||= r.pet
    }
  }
  if (r.tool) s.tools[r.tool] = true
}
function addFound(s, id) {
  const first = !s.collection[id]
  s.collection[id] = (s.collection[id] || 0) + 1
  return first
}

// --- The pool job ---------------------------------------------------------------------
// The fewest seconds a pool can honestly take (a finish sooner than this is refused).
export const minJobTime = (par) => Math.max(30, Math.round(par * 0.12))

const EARN = {
  section: (job, a) => (job.sections++ < POOL_SECTIONS ? Math.round(SECTION_COINS * streak(a.tier)) : null),
  stain: (job, a) => (job.stains++ < job.variant.stains * 2 ? Math.round(STAIN_COINS * streak(a.tier)) : null),
  items: (job, a) => {
    const n = Math.min(count(a.n), job.variant.trash * 3 - job.items)
    job.items += n
    return n > 0 ? n * ITEM_COINS : null
  },
  botItem: (job) => (job.rented.bot && job.botItems++ < job.variant.trash ? ITEM_COINS * 0.6 : null),
  // Coins trickling in while scrubbing (and the robot's share), within a budget per pool.
  scrub: (job, a) => {
    const n = Math.min(count(a.n), 40, POOL_SECTIONS * SECTION_COINS * 3 - job.scrub)
    job.scrub += n
    return n > 0 ? n : null
  },
}
const streak = (tier) => STREAK[Math.min(STREAK.length - 1, count(tier))].mult
const count = (v) => (Number.isFinite(v) && v > 0 ? Math.floor(v) : 0)

// --- Actions --------------------------------------------------------------------------
// Each returns a result object (or true), or false when refused: then nothing changed.
const ACTIONS = {
  buyTool(s, { id }, ctx) {
    if (id === 'starter') {
      if (s.starter || !pay(s, STARTER_PACK.cost)) return false
      s.starter = true
      grant(s, ctx, STARTER_PACK.grant)
      s.gear.brush ||= 'brush'
      return true
    }
    const t = TOOLS.find((x) => x.id === id)
    if (!t || s.tools[id] || !pay(s, t.cost)) return false
    s.tools[id] = true
    s.gear[t.group] = id
    s.stats.tools = ownedToolCount(s)
    return true
  },
  equipTool(s, { id }) {
    const t = TOOLS.find((x) => x.id === id)
    if (!t || !s.tools[id]) return false
    s.gear[t.group] = id
    return true
  },
  buyPet(s, { id }) {
    const p = PETS.find((x) => x.id === id)
    if (!p || s.pets[id] || !pay(s, p.cost)) return false
    s.pets[id] = true
    s.pet = id
    return true
  },
  equipPet(s, { id }) {
    if (id && !s.pets[id]) return false
    s.pet = id || null
    return true
  },
  buyUpgrade(s, { id }) {
    const u = UPGRADES.find((x) => x.id === id)
    const lv = s.upgrades[id] || 0
    if (!u || lv >= u.max || !pay(s, { wins: upgradeCost(u, lv) })) return false
    s.upgrades[id] = lv + 1
    return true
  },
  buyGamepass(s, { id }) {
    const g = GAMEPASSES.find((x) => x.id === id)
    if (!g || s.passes[id] || !pay(s, { coins: g.coins })) return false
    s.passes[id] = true
    return true
  },
  buyWinPack(s, { id }) {
    const w = WIN_PACKS.find((x) => x.id === id)
    if (!w || !pay(s, { coins: w.coins })) return false
    addWins(s, w.wins)
    return true
  },
  useItem(s, { id }, ctx) {
    if (!ITEMS.some((i) => i.id === id) || !s.items[id]) return false
    if (id !== 'speed') return false
    s.items.speed--
    s.speedUntil = Math.max(ctx.now / 1000, s.speedUntil) + 5 * 60
    return true
  },
  buyPassPremium(s) {
    if (s.passPremium || !pay(s, PASS.premium)) return false
    s.passPremium = true
    return true
  },
  buyNextTier(s, _a, ctx) {
    if (level(s) >= PASS.tiers.length || !pay(s, PASS.nextTier)) return false
    addXP(s, ctx, PASS.xpPerTier - (s.passXP % PASS.xpPerTier), { reward: false }) // bought, not earned
    return true
  },
  claimTask(s, { id }, ctx) {
    const t = DAILY_TASKS.find((x) => x.id === id)
    if (!t || taskClaimed(s, t) || taskProgress(s, t) < t.goal) return false
    s.daily['claimed_' + t.id] = true
    addCoins(s, ctx, t.coins, { boosted: false, reward: true })
    addXP(s, ctx, t.xp)
    return true
  },
  claimAch(s, { id }, ctx) {
    const a = ACHIEVEMENTS.find((x) => x.id === id)
    if (!a || s.achClaimed[id] || achProgress(s, a) < a.goal) return false
    s.achClaimed[id] = true
    addCoins(s, ctx, a.coins, { boosted: false, reward: true })
    return true
  },
  claimPass(s, { tier, track }, ctx) {
    if ((track !== 'free' && track !== 'prem') || !PASS.tiers[tier] || !passClaimable(s, tier, track)) return false
    s.passClaimed[`${tier}_${track}`] = true
    grant(s, ctx, PASS.tiers[tier][track])
    return true
  },
  unlockPool(s, { id }, ctx) {
    const loc = LOCATIONS.find((l) => l.id === id)
    if (!loc || loc.event || poolOpen(s, id, ctx.now) || !pay(s, { coins: loc.unlockPrice })) return false
    s.pools.unlocked[id] = true
    return true
  },
  // The free reward chest: the roll is the runner's (the server's online).
  chest(s, _a, ctx) {
    if (s.chestReadyAt > ctx.now / 1000) return false
    s.chestReadyAt = ctx.now / 1000 + CHEST.cooldown
    bump(s, 'chests')
    const coins = addCoins(s, ctx, Math.round(CHEST.coins[0] + ctx.random() * (CHEST.coins[1] - CHEST.coins[0])))
    addXP(s, ctx, 40)
    return { coins }
  },
  visit(s, _a, ctx) {
    if (ctx.now - (ctx.session.visitAt || 0) < 1000) return false
    ctx.session.visitAt = ctx.now
    bump(s, 'visits')
    return true
  },
  // Metres walked: no more than a sprinting player could have covered since the last report.
  walk(s, { n }, ctx) {
    const since = (ctx.now - (ctx.session.walkAt || ctx.now - 10_000)) / 1000
    const metres = Math.min(count(n), Math.ceil(since * 30), 200)
    if (!metres) return false
    ctx.session.walkAt = ctx.now
    bump(s, 'walked', metres)
    return true
  },
  // A party or the daily pool setting off.
  launch(s, { kind }, ctx) {
    if (ctx.now - (ctx.session.launchAt || 0) < 15_000) return false
    ctx.session.launchAt = ctx.now
    bump(s, 'parties')
    addXP(s, ctx, kind === 'daily' ? DAILY_POOL.xp : 80)
    return true
  },
  flag(s, { name }) {
    if (name !== 'introSeen' && name !== 'tutorialDone') return false
    s[name] = true
    return true
  },
  mute(s, { kind, on }) {
    if (kind !== 'music' && kind !== 'sfx') return false
    s.muted[kind] = !!on
    return true
  },

  // `location` is a LOCATIONS id, or null for the daily pool.
  jobStart(s, { location, kind }, ctx) {
    const loc = LOCATIONS.find((l) => l.id === location)
    if (location && !loc) return false
    const invited = kind === 'party' && ctx.partyLocation === location
    const tutorial = kind === 'tutorial' && !s.tutorialDone && location === LOCATIONS[0].id
    if (loc && !invited && !tutorial && !poolOpen(s, location, ctx.now)) return false
    ctx.session.job = {
      location: loc?.id || null,
      kind,
      at: ctx.now,
      variant: variantFor(loc?.id),
      reward: (loc || LOCATIONS[0]).reward,
      sections: 0,
      stains: 0,
      items: 0,
      botItems: 0,
      scrub: 0,
      treasures: 0,
      mural: false,
      rented: {},
    }
    return true
  },
  jobEarn(s, a, ctx) {
    const job = ctx.session.job
    if (!job) return false
    let n = null
    let first = false
    if (a.what === 'mural') {
      if (job.mural) return false
      job.mural = true
      first = addFound(s, 'mural:' + job.variant.mural)
      n = MURAL_COINS
    } else if (a.what === 'treasure') {
      const t = TREASURES.find((x) => x.id === a.id)
      if (!t || job.treasures >= job.variant.treasures) return false
      job.treasures++
      first = addFound(s, t.id)
      n = t.coins
    } else n = Object.hasOwn(EARN, a.what) ? EARN[a.what](job, a) : null
    if (n === null) return false
    return { coins: addCoins(s, ctx, n), first }
  },
  rent(s, { id }, ctx) {
    const job = ctx.session.job
    const r = RENTALS.find((x) => x.id === id)
    if (!job || !r || job.rented[id] || !pay(s, { coins: r.price })) return false
    job.rented[id] = true
    return true
  },
  // `time`: seconds the job's clock ran (never longer than it has really been open).
  jobFinish(s, { time, maxTier }, ctx) {
    const job = ctx.session.job
    if (!job) return false
    const par = job.variant.par
    const open = (ctx.now - job.at) / 1000
    if (open < minJobTime(par)) return false
    const took = Math.min(open, Math.max(minJobTime(par), Number.isFinite(time) ? time : open))
    const speedStar = took <= par
    const streakStar = count(maxTier) >= 3
    const stars = 1 + (speedStar ? 1 : 0) + (streakStar ? 1 : 0)
    const speed = Math.max(0, 1 - took / (par * 1.6))
    const bonus = addCoins(s, ctx, job.reward * (1 + speed * 0.5) * [1, 1.25, 1.5][stars - 1])
    // Finishing together: +20 % of the job pay per partner still in the pool.
    const team = Math.min(3, count(ctx.partners))
    const teamBonus = team ? addCoins(s, ctx, job.reward * 0.2 * team) : 0
    bump(s, 'dirt', POOL_SECTIONS)
    bump(s, 'restores')
    if (!s.stats.best || took < s.stats.best) s.stats.best = Math.round(took)
    addXP(s, ctx, 150)
    s.tutorialDone = true
    if (job.location) s.pools.done[job.location] = true
    ctx.session.job = null
    return { bonus, teamBonus, stars, time: took, location: job.location, kind: job.kind }
  },
  jobLeave(_s, _a, ctx) {
    ctx.session.job = null
    return true
  },

  // --- Outcomes the server decides (spin, calendar, class roll): not callable by a client ----
  spinPrize(s, { id }, ctx) {
    const w = WHEEL.prizes.find((p) => p.id === id)
    if (!w) return false
    bump(s, 'spins')
    if (w.kind === 'wins') addWins(s, w.amount)
    else if (w.kind === 'xp') addXP(s, ctx, w.amount)
    else if (w.kind === 'item') s.items[w.item] = (s.items[w.item] || 0) + w.amount
    else if (w.kind === 'pet') grant(s, ctx, { pet: w.pet })
    return true
  },
  spinPack(s, { count: n }) {
    const pack = SPIN_PACKS.find((p) => p.count === n)
    return !!pack && pay(s, { coins: pack.coins })
  },
  dailyWins(s, { days }) {
    for (const i of days) addWins(s, DAILY_REWARDS[i] || 0)
    return true
  },
  dailySkipCost: (s) => pay(s, DAILY_SKIP),
  // pay: 'free' (the first roll), 'credit' (from the pass) or 'coins'.
  classCost(s, { pay: how }) {
    if (how === 'free') {
      if (s.classFreeUsed) return false
      s.classFreeUsed = true
      return true
    }
    if (how === 'credit') {
      if (s.classSpins < 1) return false
      s.classSpins--
      return true
    }
    return pay(s, CLASS_SPIN)
  },
  setClass(s, { id }) {
    if (!CLASSES.some((c) => c.id === id)) return false
    s.cls = id
    return true
  },
}

// What a client may ask the server to do.
export const CLIENT_ACTIONS = new Set(['buyTool', 'equipTool', 'buyPet', 'equipPet', 'buyUpgrade', 'buyGamepass', 'buyWinPack', 'useItem', 'buyPassPremium', 'buyNextTier', 'claimTask', 'claimAch', 'claimPass', 'unlockPool', 'chest', 'visit', 'walk', 'launch', 'flag', 'mute', 'jobStart', 'jobEarn', 'rent', 'jobFinish', 'jobLeave'])

export function apply(s, type, args, ctx) {
  if (!Object.hasOwn(ACTIONS, type)) return false
  rollDay(s, ctx.now)
  return ACTIONS[type](s, args && typeof args === 'object' ? args : {}, ctx)
}

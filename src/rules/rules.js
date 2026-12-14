// The game's economy rules: every change to money, items and progress is an action here. The
// game server runs this same file (a copy in backend src/shared/, made by scripts/sync-rules.js)
// and its result is the one that counts; the client runs it to show the change at once, and on
// its own for offline play. Pure: no DOM, no storage, time and randomness come from `ctx`.
//
// ctx = { now: ms, knobs: { coins, xp }, session: {}, partners, partyLocation, random() }
// `session` is per connection (the running pool job, rate limits) and is never saved.
import { ACHIEVEMENTS, CHAIN, CHEST, CLASS_PITY, COSMETICS, FRANCHISE, seasonOf, seasonReward, titleText, contractById, CONTRACTS, MASTERY, MASTERY_REWARDS, CLASSES, CLASS_SPIN, DAILY_POOL, DAILY_REROLL, DAILY_REWARDS, DAILY_SKIP, DAILY_TASK_COUNT, DAILY_TASKS, DEFAULT_GEAR, eventLive, GAMEPASSES, hardAt, ITEMS, LOCATIONS, PASS, PETS, PLUS, rewardAt, SPIN_PACKS, START_COINS, START_WINS, STARTER_PACK, TOOLS, UPGRADES, WHEEL, WIN_PACK_LIMIT, WIN_PACKS, upgradeCost } from '../lobby/data.js'
import { HAZARD_COINS, ITEM_COINS, MURAL_COINS, RENTALS, SECTION_COINS, STAIN_COINS, STREAK, TREASURES, variantFor } from '../level/data.js'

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
    classPity: 0, // class rolls since the last All-Rounder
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
    // This franchise run: done, unlocked, runs, best (stars). Lifetime: total (finishes), mastery (MASTERY bits).
    pools: { done: {}, unlocked: {}, runs: {}, best: {}, total: {}, mastery: {} },
    franchise: 0, // Franchise Level (rebirths)
    season: 0, // the pass season the pass fields belong to (0 = from before seasons)
    cosmetics: {}, // owned COSMETICS ids
    look: { skin: '', trail: '', truck: '', cheer: '' }, // equipped cosmetic per kind
    titles: {}, // earned name-tag titles (id -> true)
    title: '', // the shown one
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
    for (const k of ['stats', 'muted', 'items', 'gear', 'look']) base[k] = { ...f[k], ...raw[k] }
    base.pools = { done: {}, unlocked: {}, runs: {}, best: {}, total: {}, mastery: {}, ...raw.pools }
  }
  return rollDay(base, now)
}
export function rollDay(s, now) {
  if (s.day !== day(now)) {
    s.day = day(now)
    s.daily = {}
  }
  // A new pass season: the pass starts over (a save from before seasons just joins this one).
  const season = seasonOf(now)
  if (s.season !== season) {
    if (s.season) {
      s.passXP = 0
      s.passClaimed = {}
      s.passPremium = false
    }
    s.season = season
  }
  // The day's tasks are fixed once picked (a task that becomes available later doesn't reshuffle them).
  if (!Array.isArray(s.daily.tasks)) s.daily.tasks = taskOrder(s).slice(0, DAILY_TASK_COUNT)
  return s
}

// --- Daily tasks: DAILY_TASK_COUNT from the pool, by the date (the same for everyone) ----------------
const hash = (str) => {
  let h = 2166136261
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619)
  return h >>> 0
}
const taskOrder = (s) =>
  DAILY_TASKS.filter((t) => t.needs !== 'hard' || Object.keys(s.pools?.done || {}).length > 0)
    .map((t) => t.id)
    .sort((a, b) => hash(s.day + a) - hash(s.day + b))
export const dailyTasks = (s) => (s.daily.tasks || []).map((id) => DAILY_TASKS.find((t) => t.id === id)).filter(Boolean)
const payGrowth = (s) => rewardAt(topTier(s)) / rewardAt(0)
export const taskCoins = (s, t) => Math.round((t.coins * payGrowth(s)) / 50) * 50
// The next reroll: free for the first DAILY_REROLL.free a day, then Coins.
export const nextTierCost = (s) => ({ coins: Math.round((PASS.nextTier.coins * payGrowth(s)) / 50) * 50 })
export const rerollCost = (s) => ((s.daily.rerolls || 0) < DAILY_REROLL.free ? 0 : Math.round((DAILY_REROLL.coins * payGrowth(s)) / 50) * 50)

// --- Bad-luck protection -----------------------------------------------------------------------
export const classPityLeft = (s) => Math.max(1, CLASS_PITY - (s.classPity || 0)) // rolls until All-Rounder is certain
export const classPityDue = (s) => classPityLeft(s) <= 1
export const jackpotPityLeft = (s) => Math.max(1, WHEEL.pity - (s.stats.sinceJackpot || 0))
export const jackpotDue = (s) => jackpotPityLeft(s) <= 1

// --- Derived values ---------------------------------------------------------------
export const level = (s) => Math.min(PASS.tiers.length, Math.floor(s.passXP / PASS.xpPerTier))
export const cls = (s) => CLASSES.find((c) => c.id === s.cls) || CLASSES[0]
export const upgradeBonus = (s, id) => (s.upgrades[id] || 0) * (UPGRADES.find((u) => u.id === id)?.step || 0)
// Coin bonuses ADD up (1 + every bonus), so stacking passes can't run away; only a live event
// multiplies the total.
export const passBonus = (s) => (s.passes.x2coins ? 1 : 0) + (s.passes.plus ? PLUS.bonus : 0) + (s.franchise || 0) * FRANCHISE.coins
export const baseMult = (s) => 1 + passBonus(s)
export const coinMult = (s, ctx) => (1 + passBonus(s) + upgradeBonus(s, 'coins') + (cls(s).bonus.coins || 0)) * (ctx?.knobs?.coins || 1)
export const winsMult = (s) => 1 + upgradeBonus(s, 'wins') + (cls(s).bonus.wins || 0)
// The strongest equipped tool (its `power`, on the same curve as the pools' grime).
export function gearPower(s) {
  let p = 1
  for (const id of Object.values(s.gear || {})) {
    const t = s.tools[id] && TOOLS.find((x) => x.id === id)
    if (t && t.group !== 'robot' && t.power > p) p = t.power
  }
  return p
}
// The best chain tier finished (event pools and the Daily Pool's bonus play at it).
export function topTier(s) {
  let t = 0
  for (const l of CHAIN) if (s.pools.done[l.id]) t = Math.max(t, l.tier)
  return t
}
export const poolTier = (s, loc) => (!loc ? 0 : loc.event ? topTier(s) : loc.tier ?? 0)
// How tough the grime is (Recommended Power) for a pool.
export const poolHard = (s, loc) => hardAt(poolTier(s, loc)) * Math.pow(FRANCHISE.hard, s.franchise || 0)
// The shown title's text ('' when none or not earned).
export const titleName = (s) => (s.title && s.titles?.[s.title] ? titleText(s.title, LOCATIONS) : '')
// Cleaning power from the Franchise Level (x).
export const franchisePower = (s) => 1 + (s.franchise || 0) * FRANCHISE.power
// Expanding: the price, and whether this run's last pool is done.
export const franchiseCost = (s) => FRANCHISE.base * Math.pow(FRANCHISE.growth, s.franchise || 0)
export const franchiseReady = (s) => !!s.pools.done[CHAIN[CHAIN.length - 1].id]
export const dailyPoolReward = (s) => Math.round(DAILY_POOL.reward * (rewardAt(topTier(s)) / rewardAt(0)))
// Wins packs bought today and what the next one of `pack` costs (each one today costs more).
export const winPacksToday = (s) => s.daily.winPacks || 0
export const winPackPrice = (s, pack) => Math.round((pack.coins * Math.pow(WIN_PACK_LIMIT.rise, winPacksToday(s))) / 50) * 50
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
  if (i === 0 || s.pools.unlocked[id] || s.pools.done[id]) return true
  const prev = CHAIN[i - 1].id
  // Earned: 3 stars on the pool before (Mastery, or one 3-star run), or finished it 3 times. A save
  // from before run counts were kept opens it by having finished it.
  return (s.pools.best[prev] || 0) >= 3 || (s.pools.runs[prev] || 0) >= 3 || (!!s.pools.done[prev] && s.pools.runs[prev] === undefined)
}
// Mastery stars on a pool (0..10); 3 of them open the next pool.
export function poolStars(s, id) {
  let bits = s.pools.mastery?.[id] || 0
  let n = 0
  while (bits) {
    n += bits & 1
    bits >>>= 1
  }
  return n
}
export const hasMastery = (s, id, mid) => !!((s.pools.mastery?.[id] || 0) & (1 << MASTERY.findIndex((m) => m.id === mid)))
// May this player pick contract `cid` on pool `id` (as the host)?
export function contractOpen(s, id, cid) {
  const c = CONTRACTS.find((x) => x.id === cid)
  if (!c) return false
  if (!c.needs) return true
  const loc = LOCATIONS.find((l) => l.id === id)
  if (!loc) return false
  if (c.needs === 'done') return !!s.pools.done[id]
  if (c.needs === 'stars3') return poolStars(s, id) >= 3
  if (c.needs === 'franchise') return (s.franchise || 0) >= 1 && hasMastery(s, id, 'expert')
  return false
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
  if (r.cosmetic) s.cosmetics[r.cosmetic] = true
  if (r.title) s.titles[r.title] = true
}
function addFound(s, id) {
  const first = !s.collection[id]
  s.collection[id] = (s.collection[id] || 0) + 1
  return first
}

// Sets the Mastery goals met this run; pays the 5- and 10-star rewards when first reached.
// Returns { gained: [mastery ids], stars, reward } for the results card.
function masteryFor(s, ctx, id, met, tier) {
  const before = poolStars(s, id)
  let bits = s.pools.mastery[id] || 0
  const gained = []
  MASTERY.forEach((m, i) => {
    if (met[m.id] && !(bits & (1 << i))) {
      bits |= 1 << i
      gained.push(m.id)
    }
  })
  s.pools.mastery[id] = bits
  const stars = poolStars(s, id)
  let reward = null
  for (const at of [5, 10]) {
    if (before < at && stars >= at) {
      const r = MASTERY_REWARDS[at]
      reward = { wins: r.wins * (tier + 1), title: r.title ? 'master:' + id : '' }
      addWins(s, reward.wins)
      if (reward.title) s.titles[reward.title] = true
    }
  }
  return { gained, stars, reward }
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
  // Special dirt (hazards.js): each oil slick / ice floe once, the frog at most twice.
  oil: (job) => (job.oil++ < (job.variant.oil || 0) ? HAZARD_COINS.oil : null),
  ice: (job) => (job.ice++ < (job.variant.ice || 0) ? HAZARD_COINS.ice : null),
  frog: (job) => (job.frog++ < 2 ? HAZARD_COINS.frog : null),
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
    if (!t || s.tools[id] || (t.franchise && (s.franchise || 0) < t.franchise) || !pay(s, t.cost)) return false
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
    if (!w || winPacksToday(s) >= WIN_PACK_LIMIT.perDay || !pay(s, { coins: winPackPrice(s, w) })) return false
    s.daily.winPacks = winPacksToday(s) + 1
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
    if (level(s) >= PASS.tiers.length || !pay(s, nextTierCost(s))) return false
    addXP(s, ctx, PASS.xpPerTier - (s.passXP % PASS.xpPerTier), { reward: false }) // bought, not earned
    return true
  },
  claimTask(s, { id }, ctx) {
    const t = dailyTasks(s).find((x) => x.id === id)
    if (!t || taskClaimed(s, t) || taskProgress(s, t) < t.goal) return false
    s.daily['claimed_' + t.id] = true
    addCoins(s, ctx, taskCoins(s, t), { boosted: false, reward: true })
    addXP(s, ctx, t.xp)
    return true
  },
  // Swaps one of today's unfinished tasks for another from the pool.
  rerollTask(s, { id }) {
    const list = s.daily.tasks || []
    const i = list.indexOf(id)
    const t = DAILY_TASKS.find((x) => x.id === id)
    if (i < 0 || !t || taskClaimed(s, t) || taskProgress(s, t) >= t.goal) return false
    const dropped = s.daily.dropped || []
    const next = taskOrder(s).find((x) => !list.includes(x) && !dropped.includes(x))
    const cost = rerollCost(s)
    if (!next || !pay(s, { coins: cost })) return false
    s.daily.tasks = list.map((x) => (x === id ? next : x))
    s.daily.dropped = [...dropped, id]
    s.daily.rerolls = (s.daily.rerolls || 0) + 1
    return { id: next, cost }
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
    grant(s, ctx, seasonReward(s.season || 1, tier, track))
    return true
  },
  // Cosmetics: bought with Coins or Wins (pass ones only from the pass), one equipped per kind.
  buyCosmetic(s, { id }) {
    const c = COSMETICS.find((x) => x.id === id)
    if (!c || c.season || s.cosmetics[id] || !pay(s, c.cost)) return false
    s.cosmetics[id] = true
    s.look[c.kind] = id
    return true
  },
  equipCosmetic(s, { id, kind }) {
    if (!['skin', 'trail', 'truck', 'cheer'].includes(kind)) return false
    const c = id && COSMETICS.find((x) => x.id === id)
    if (id && (!c || c.kind !== kind || !s.cosmetics[id])) return false
    s.look[kind] = id || ''
    return true
  },
  setTitle(s, { id }) {
    if (id && !s.titles[id]) return false
    s.title = id || ''
    return true
  },
  // Franchise Expansion: pays, resets this run (Coins, tools, pool unlocks) and adds a level.
  expandFranchise(s) {
    if (!franchiseReady(s) || !pay(s, { coins: franchiseCost(s) })) return false
    s.franchise = (s.franchise || 0) + 1
    s.coins = START_COINS
    s.tools = { net: true, sponge: true }
    s.gear = { ...DEFAULT_GEAR }
    s.pools = { ...s.pools, done: {}, unlocked: {}, runs: {}, best: {} }
    s.stats.franchise = s.franchise
    s.titles['franchise' + Math.min(s.franchise, 5)] = true
    return { level: s.franchise }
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
  jobStart(s, { location, kind, contract = 'normal' }, ctx) {
    const loc = LOCATIONS.find((l) => l.id === location)
    if (location && !loc) return false
    const invited = kind === 'party' && ctx.partyLocation === location
    // Contract: the host's own unlocks decide; a member plays the party's (the server says which).
    const c = contractById(contract)
    if (c.id !== contract) return false
    if (c.id !== 'normal' && (!loc || kind === 'tutorial' || (invited && ctx.partyContract !== undefined ? ctx.partyContract !== c.id : !contractOpen(s, location, c.id)))) return false
    const tutorial = kind === 'tutorial' && !s.tutorialDone && location === LOCATIONS[0].id
    if (loc && !invited && !tutorial && !poolOpen(s, location, ctx.now)) return false
    const tier = poolTier(s, loc)
    // The Daily Pool pays its bonus on the first one finished each day.
    const dailyBonus = !loc && kind === 'daily' && !s.daily.dailyPool
    ctx.session.job = {
      location: loc?.id || null,
      kind,
      at: ctx.now,
      variant: variantFor(loc?.id),
      tier,
      contract: c.id,
      scale: (rewardAt(tier) / rewardAt(0)) * c.pay, // in-pool Coins grow with the pool tier and contract
      reward: (dailyBonus ? dailyPoolReward(s) : rewardAt(tier)) * c.pay,
      dailyBonus,
      sections: 0,
      stains: 0,
      items: 0,
      botItems: 0,
      scrub: 0,
      oil: 0,
      ice: 0,
      frog: 0,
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
    // Counters for the daily tasks.
    if (a.what === 'items') bump(s, 'litter', Math.round(n / ITEM_COINS))
    else if (a.what === 'stain') bump(s, 'stains')
    else if (a.what === 'section') bump(s, 'sections')
    else if (a.what === 'treasure') bump(s, 'treasures')
    else if (a.what === 'mural') bump(s, 'murals')
    return { coins: addCoins(s, ctx, n * job.scale), first }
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
    // A timed contract finished too late pays like Normal (its pay multiplier is taken back).
    const c = contractById(job.contract)
    const late = !!c.timer && took > par * c.timer
    if (late) job.reward /= c.pay
    const won = c.id !== 'normal' && !late
    // First win of the day: the job pay is doubled once a day.
    const firstWin = !s.daily.firstWin
    s.daily.firstWin = true
    const bonus = addCoins(s, ctx, job.reward * (1 + speed * 0.5) * [1, 1.25, 1.5][stars - 1] * (firstWin ? 2 : 1))
    // Finishing together: +20 % of the job pay per partner still in the pool.
    const team = Math.min(3, count(ctx.partners))
    const teamBonus = team ? addCoins(s, ctx, job.reward * 0.2 * team) : 0
    // Wins: 1-3 by stars plus 1 per pool tier (Win Bonus upgrade and Lucky class add to it).
    const wins = Math.max(1, Math.round((stars + job.tier) * winsMult(s)))
    addWins(s, wins)
    if (job.dailyBonus) s.daily.dailyPool = true
    if (stars === 3) bump(s, 'threeStars')
    if (speedStar) bump(s, 'speedStars')
    if (streakStar) bump(s, 'streakStars')
    if (team) bump(s, 'coopJobs')
    if (job.kind === 'daily') bump(s, 'dailyPools')
    if (won) bump(s, 'hardJobs')
    // Titles earned by playing.
    if ((s.stats.stains || 0) >= 500) s.titles.grimeSlayer = true
    if ((s.collection.duck || 0) >= 10) s.titles.duckWhisperer = true
    bump(s, 'dirt', POOL_SECTIONS)
    bump(s, 'restores')
    if (!s.stats.best || took < s.stats.best) s.stats.best = Math.round(took)
    addXP(s, ctx, 150)
    s.tutorialDone = true
    let mastery = null
    if (job.location) {
      const id = job.location
      s.pools.done[id] = true
      s.pools.runs[id] = (s.pools.runs[id] || 0) + 1
      const runs = (s.pools.total[id] = (s.pools.total[id] || 0) + 1)
      s.pools.best[id] = Math.max(s.pools.best[id] || 0, stars)
      mastery = masteryFor(s, ctx, id, {
        clear: true,
        two: stars >= 2,
        three: stars === 3,
        treasure: job.treasures >= job.variant.treasures,
        fast: took <= par * 0.75,
        runs5: runs >= 5,
        hard: won && c.id === 'hard',
        expert: won && c.id === 'expert',
        runs15: runs >= 15,
        nightmare: won && c.id === 'nightmare',
      }, job.tier)
    }
    ctx.session.job = null
    return { bonus, teamBonus, wins, firstWin, dailyBonus: job.dailyBonus, stars, time: took, location: job.location, kind: job.kind, contract: c.id, late, mastery }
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
    s.stats.sinceJackpot = w.jackpot ? 0 : (s.stats.sinceJackpot || 0) + 1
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
    s.classPity = id === 'allRounder' ? 0 : (s.classPity || 0) + 1
    s.cls = id
    return true
  },
}

// What a client may ask the server to do.
export const CLIENT_ACTIONS = new Set(['buyTool', 'equipTool', 'buyPet', 'equipPet', 'buyUpgrade', 'buyGamepass', 'buyWinPack', 'useItem', 'buyPassPremium', 'buyNextTier', 'claimTask', 'rerollTask', 'claimAch', 'claimPass', 'unlockPool', 'expandFranchise', 'buyCosmetic', 'equipCosmetic', 'setTitle', 'chest', 'visit', 'walk', 'launch', 'flag', 'mute', 'jobStart', 'jobEarn', 'rent', 'jobFinish', 'jobLeave'])

export function apply(s, type, args, ctx) {
  if (!Object.hasOwn(ACTIONS, type)) return false
  rollDay(s, ctx.now)
  return ACTIONS[type](s, args && typeof args === 'object' ? args : {}, ctx)
}

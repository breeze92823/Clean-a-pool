// Lobby content: every price, reward, name and position the lobby uses.
// Prices are in Coins (or Wins) only: nothing in the game is bought with a
// premium currency (project rule).

// --- Plaza layout (metres: +X east, +Z south; the depot is north, -Z) -----------
export const PLAZA = { minX: -34, maxX: 34, minZ: -36, maxZ: 40 }
export const ROAD = { width: 12, sidewalk: 4 }
export const DEPOT = { front: -38, back: -58, height: 9, bays: 6, bayWidth: 11.5 }
export const SPAWN_RING = { x: 0, z: 4, r: 3.2 }
export const BOUNDS = { minX: -47, maxX: 47, minZ: -57, maxZ: 52 } // walkable box

// --- Currencies ------------------------------------------------------------------------
// Coins (money) and Wins are the game's only currencies. Nothing is ever bought with a premium
// currency (project rule): the reference's Emeralds are Wins here (earned from daily rewards, the
// wheel and the pass, spent on upgrades and robots) and every Robux price is a Coins price.
// A new player owns no money: every Coin and Win is earned.
export const START_COINS = 0
export const START_WINS = 0
// cost = { coins } or { wins }.
export const costText = (c) => (c.wins ? `${c.wins.toLocaleString('en-US')} Wins` : `${(c.coins || 0).toLocaleString('en-US')} Coins`)

// --- Tools (Inventory > Tools): one equipped per group ------------------------------------------
// `stats` are shown as BASE STATS in the detail panel. cost null = owned from the start.
// `power` multiplies cleaning speed in the pool levels (src/level).
export const TOOL_GROUPS = [
  { id: 'net', name: 'Net' },
  { id: 'sponge', name: 'Sponge' },
  { id: 'brush', name: 'Pool Brush' },
  { id: 'watergun', name: 'Watergun' },
  { id: 'magnet', name: 'Pool Magnet' },
  { id: 'cyclone', name: 'Hydro Cyclone' },
  { id: 'scrubber', name: 'Scrubbers' },
  { id: 'robot', name: 'Robot Cleaner' },
]
export const TOOLS = [
  { id: 'net', power: 1, group: 'net', name: 'Net', tier: 'Default', cost: null, color: '#3fc46a', desc: 'Lift floating litter into your net; empty a full net at the bin.', stats: [['Carry capacity', '25 items'], ['Per scoop', '1 item'], ['Pickup interval', '0.9 s'], ['Reach', '16–24 studs']] },
  { id: 'sponge', power: 1, group: 'sponge', name: 'Sponge', tier: 'Default', cost: null, color: '#ffc531', desc: 'Wipe grime off tiles, steps and ladders.', stats: [['Scrub per wipe', '1 stain'], ['Wipe interval', '0.6 s'], ['Scrub radius', '1.5 studs'], ['Reach', '6 studs']] },
  { id: 'brush', power: 2.1, group: 'brush', name: 'Pool Brush', tier: 'Standard', cost: { coins: 11500 }, color: '#4fc47a', desc: 'Long-handled brush that scrubs the pool floor and walls.', stats: [['Scrub per pass', '3 stains'], ['Pass interval', '0.8 s'], ['Scrub radius', '3 studs'], ['Reach', '10 studs']] },
  { id: 'brushXL', power: 6.4, group: 'brush', name: 'Pool Brush XL', tier: 'XL', cost: { coins: 78000 }, color: '#2fae62', desc: 'A wider head clears twice the floor every pass.', stats: [['Scrub per pass', '6 stains'], ['Pass interval', '0.9 s'], ['Scrub radius', '5 studs'], ['Reach', '12 studs']] },
  { id: 'watergun', power: 3.05, group: 'watergun', name: 'Watergun', tier: 'Standard', cost: { coins: 21500 }, color: '#2f6fd0', desc: 'Blast stubborn dirt from range. Refill at a tap.', stats: [['Tank', '60 L'], ['Clean rate', '1 stain/s'], ['Spray range', '18 studs'], ['Refill', '3 s']] },
  { id: 'golden', power: 13.5, group: 'watergun', name: 'Golden Watergun', tier: 'Golden', cost: { coins: 285000 }, color: '#ffc634', desc: 'A gold-plated gun with a much stronger jet, and it shines.', stats: [['Tank', '75 L'], ['Clean rate', '1.05 stain/s'], ['Spray range', '20 studs'], ['Refill', '2.5 s']] },
  { id: 'minigun', power: 28, group: 'watergun', name: 'Water Minigun', tier: 'Minigun', cost: { coins: 1030000 }, color: '#58e0c8', desc: 'Six spinning barrels shred even the toughest grime.', stats: [['Tank', '120 L'], ['Clean rate', '1.25 stain/s'], ['Spray range', '22 studs'], ['Refill', '3 s']] },
  { id: 'magnet', power: 19.5, group: 'magnet', name: 'Pool Magnet', tier: 'Magnet', cost: { coins: 540000 }, color: '#ff5a4e', desc: 'Pulls 10 items per pulse from anywhere in range.', stats: [['Items per pulse', '10'], ['Pulse interval', '2.5 s'], ['Pull range', '20 studs'], ['Carry capacity', '40 items']] },
  { id: 'cyclone', power: 59, group: 'cyclone', name: 'Hydro Cyclone', tier: 'Default', cost: { coins: 3700000 }, color: '#3a7fe0', desc: 'Vacuums the deep end clean: sucks up silt and litter together.', stats: [['Suction', '4 items/s'], ['Tank', '150 L'], ['Range', '14 studs'], ['Carry capacity', '60 items']] },
  // Scrubbers: a 4th hotbar slot in the pool level (one equipped). Their `power` is used only by that slot.
// `power` follows the exponential curve (x1.45 per tier, matching POOL_HARD_GROWTH) and prices grow
// x1.9 per tier, so each new tool takes a little longer to earn than the last.
  { id: 'poleBrush', power: 1.45, group: 'scrubber', name: 'Long-handle Pole Brush', tier: 'Pole', cost: { coins: 6000 }, color: '#4fc4e0', desc: 'Scrub the walls and floor right from the deck. Long reach, springy bristles.', stats: [['Scrub radius', '1.8 studs'], ['Reach', '24 studs'], ['Scrub speed', '1.4x'], ['Tough grime', '1x']] },
  { id: 'scraper', power: 4.4, group: 'scrubber', name: 'Scraper', tier: 'Scraper', cost: { coins: 41000 }, color: '#e0a14f', desc: 'A steel blade that peels the calcium ring and mould stains off fast.', stats: [['Scrub radius', '1.1 studs'], ['Reach', '11 studs'], ['Algae', '0.5x'], ['Tough grime', '7x']] },
  { id: 'powerScrubber', power: 9.3, group: 'scrubber', name: 'Power Scrubber', tier: 'Power', cost: { coins: 150000 }, color: '#e04f6a', desc: 'A spinning motor disc that chews through grime and flings foam everywhere.', stats: [['Scrub radius', '2.3 studs'], ['Reach', '12 studs'], ['Scrub speed', '2.4x'], ['Tough grime', '2x']] },
  { id: 'foamCannon', power: 41, group: 'scrubber', name: 'Foam Cannon', tier: 'Foam', cost: { coins: 1950000 }, color: '#b07dff', desc: 'Coat a patch in foam, let it soak, then one rinse sweep washes it all away.', stats: [['Foam patch', '3.6 studs'], ['Reach', '33 studs'], ['Soak time', '0.8 s'], ['Rinse', '1 sweep']] },
  // Franchise-only tools: sold once the Franchise Level reaches `franchise`.
  { id: 'steamLance', power: 85, group: 'watergun', name: 'Steam Lance', tier: 'Steam', franchise: 1, cost: { coins: 7000000 }, color: '#ff8a5a', desc: 'Superheated steam that melts grime off in a puff. Franchise Level 1+.', stats: [['Tank', '160 L'], ['Clean rate', 'very high'], ['Spray range', '24 studs'], ['Refill', '2 s']] },
  { id: 'ultrasonic', power: 123, group: 'brush', name: 'Ultrasonic Brush', tier: 'Sonic', franchise: 2, cost: { coins: 13500000 }, color: '#b07dff', desc: 'Vibrates grime loose with sound waves. Franchise Level 2+.', stats: [['Scrub per pass', '12 stains'], ['Pass interval', '0.5 s'], ['Scrub radius', '6 studs'], ['Reach', '12 studs']] },
  { id: 'roboCleaner', power: 1, group: 'robot', name: 'Auto Robot Cleaner', tier: 'Auto', cost: { coins: 600000 }, color: '#5fe0a8', desc: 'Crawls the drained floor on its own and slowly scrubs it. Point it at a spot to send it there.', stats: [['Scrub radius', '1.5 studs'], ['Crawl speed', '3 studs/s'], ['Works', 'on its own'], ['Floor only', 'yes']] },
]
export const DEFAULT_GEAR = { net: 'net', sponge: 'sponge' }

// The Starter Pack offer: a one-time bundle.
export const STARTER_PACK = { id: 'starter', name: 'Starter Pack', desc: '+25 Wins, the Pool Brush and a Skimmer Ray robot', cost: { coins: 4000 }, color: '#39d98a', grant: { wins: 25, tool: 'brush', pet: 'skimmer' } }
// The four rotating "LIMITED" offers in the top bar (STARTER_PACK + TOOLS ids).
export const OFFERS = ['starter', 'magnet', 'minigun', 'golden']
export const OFFER_CYCLE = 4 * 60 // s; the countdown restarts when it ends
export const offerItem = (id) => (id === 'starter' ? STARTER_PACK : TOOLS.find((t) => t.id === id))

// --- Robots ("Pets"): one equipped, it picks up litter and scrubs dirt in the pools ------------------
export const PETS = [
  { id: 'skimmer', name: 'Skimmer Ray', desc: 'A balanced helper for picking up litter and scrubbing floors.', cost: { wins: 45 }, stats: { pickup: 5.5, scrub: 7.2, speed: 5.5, radius: 0.58 } },
  { id: 'tread', name: 'Tread Tinker', desc: 'Quick tracks and grippers make it the fastest litter collector.', cost: { wins: 100 }, stats: { pickup: 4, scrub: 8.4, speed: 6.25, radius: 0.52 } },
  { id: 'bubble', name: 'Bubble Bit', desc: 'Scrubs more often and covers the widest area with each pass.', cost: { coins: 4600 }, stats: { pickup: 6.5, scrub: 6, speed: 5, radius: 0.75 } },
]

// --- Items: consumables from the pass, the wheel and group rewards ---------------------------------
export const ITEMS = [
  { id: 'scan', name: 'Scan Charge', desc: 'Reveals every hidden piece of litter in a pool for 30 s.', usable: 'pool' },
  { id: 'speed', name: 'Speed Boost', desc: '+25% movement speed for 5 minutes.', usable: 'now', minutes: 5, amount: 0.25 },
  { id: 'cleanTools', name: 'Clean Tools', desc: 'Every tool cleans twice as fast for one pool job.', usable: 'pool' },
]

// --- Upgrades (paid in Wins): 5 levels each -------------------------------------------------------------
// `step` is the bonus each level adds (fraction), `base` the first level's price in Wins.
export const UPGRADES = [
  { id: 'speed', name: 'Movement Speed', stat: 'Walking speed', step: 0.05, base: 25, max: 5, icon: 'speed' },
  { id: 'collect', name: 'Collection Speed', stat: 'Pickup speed', step: 0.12, base: 25, max: 5, icon: 'speed' },
  { id: 'power', name: 'Cleaning Power', stat: 'Dirt removed per hit', step: 0.25, base: 20, max: 5, icon: 'power' },
  { id: 'coins', name: 'Coin Bonus', stat: 'Coins earned from cleanup', step: 0.05, base: 35, max: 5, icon: 'coin' },
  { id: 'wins', name: 'Win Bonus', stat: 'Wins on completion', step: 0.1, base: 20, max: 5, icon: 'trophy' },
]
export const upgradeCost = (u, level) => Math.round(u.base * Math.pow(1.6, level))

// --- Wins packs (bought with Coins) ---------------------------------------------------------------------
export const WIN_PACKS = [
  { id: 'pocket', name: 'Pocket Pack', wins: 25, coins: 8000, size: 1 },
  { id: 'boost', name: 'Boost Pack', wins: 50, coins: 10500, size: 2 },
  { id: 'big', name: 'Big Pack', wins: 75, coins: 14700, size: 3 },
  { id: 'mega', name: 'Mega Pack', wins: 105, coins: 19000, size: 4 },
  { id: 'splash', name: 'Make a Splash', wins: 140, coins: 25000, size: 5, wide: true },
]
// At most `perDay` Wins packs a day (UTC); each one bought today costs `rise` times the one before,
// so Coins can't flood the Wins economy.
export const WIN_PACK_LIMIT = { perDay: 3, rise: 1.25 }
// The three quick packs beside the Upgrades panel.
export const QUICK_PACKS = [
  { id: 'pocket', label: 'SMALL' },
  { id: 'boost', label: 'MEDIUM' },
  { id: 'splash', label: 'LARGE' },
]

// --- Gamepasses (permanent, bought with Coins; kept through a Franchise Expansion) ------------------------
// Coin bonuses ADD to each other (rules.js coinMult): 1 + 2x Coins (+100%) + Plus (+50%) + upgrades + ...
export const GAMEPASSES = [
  { id: 'x2coins', name: '2x Coins', badge: '+100%', desc: '+100% Coins from your own cleanup work.', coins: 25000, icon: 'coin' },
  { id: 'proTools', name: 'Pro Tools', badge: '+25%', desc: 'Clean a 25% larger area with unlocked tools.', coins: 40000, icon: 'inventory' },
  { id: 'x2capacity', name: '2x Capacity', badge: '2x', desc: 'Double storage, endurance and tank capacity.', coins: 30000, icon: 'cart' },
  { id: 'water', name: 'Unlimited Water', badge: '∞', desc: 'Use any unlocked washer without running out of water.', coins: 30000, icon: 'water' },
  { id: 'bag', name: 'Unlimited Capacity', badge: '∞', desc: 'Carry unlimited litter, snow and ice. Unload at a bin to earn Coins.', coins: 60000, icon: 'bag' },
  { id: 'plus', name: 'Pool Plus', badge: '+50%', desc: '+50% Coins on everything, a gold name tag and a daily bonus spin.', coins: 250000, icon: 'plus' },
]
export const PLUS = { bonus: 0.5 }

// --- Free reward chest + Poolside Spin ----------------------------------------------------------------------
export const CHEST = { cooldown: 10 * 60, coins: [600, 1200] }
// Wedge ids match the server's SPIN_WEDGES (backend src/constants.ts), which rolls them; the
// client grants the prize. Listed clockwise from the top.
export const WHEEL = {
  cooldown: 15 * 60, // a free spin every 15 minutes (server clock online)
  cap: 5,
  pity: 50, // bad-luck protection: the jackpot (Bubble Bit) is guaranteed by this spin
  prizes: [
    { id: 'spins8', label: '+8 spins', kind: 'spins', amount: 8, weight: 2, color: '#8fe3f5', icon: 'ticket' },
    { id: 'bubbleBit', label: 'Bubble Bit', kind: 'pet', pet: 'bubble', weight: 2, color: '#d6a8f5', icon: 'robot', jackpot: true },
    { id: 'wins5', label: '+5', kind: 'wins', amount: 5, weight: 6, color: '#f59a9a', icon: 'trophy' },
    { id: 'scan1', label: '+1 scan', kind: 'item', item: 'scan', amount: 1, weight: 4.5, color: '#fbb36a', icon: 'scan' },
    { id: 'wins1', label: '+1', kind: 'wins', amount: 1, weight: 43.5, color: '#fbe38a', icon: 'trophy' },
    { id: 'xp25', label: '+25 XP', kind: 'xp', amount: 25, weight: 42, color: '#a8ecb6', icon: 'star' },
  ],
}
export const SPIN_PACKS = [
  { count: 1, coins: 2500, color: '#3fc4e8' },
  { count: 5, coins: 10500, color: '#f6c431' },
  { count: 10, coins: 16400, color: '#b07dff' },
]

// --- Daily Rewards: a 7-day calendar (server clock online), paid in Wins ---------------------------------------
export const DAILY_REWARDS = [5, 6, 8, 10, 12, 15, 20]
export const DAILY_SKIP = { coins: 4600 } // claim the rest of the calendar now

// --- Classes: rolled, not bought (server rolls online). Starter is the default ----------------------------------
// `bonus` keys: capacity, coins, area, tank, speed, wins (fractions).
export const CLASSES = [
  { id: 'starter', name: 'Starter Cleaner', desc: 'Starter class', weight: 0, colors: ['#1e5d86', '#123a5c'], bonus: {} },
  { id: 'bag', name: 'Bag Specialist', desc: '+12% collector capacity', weight: 25, colors: ['#2f9c62', '#1d6b44'], bonus: { capacity: 0.12 } },
  { id: 'coin', name: 'Coin Collector', desc: '+8% cleanup Coins', weight: 22, colors: ['#d8742a', '#a04f16'], bonus: { coins: 0.08 } },
  { id: 'brush', name: 'Brush Specialist', desc: '+12% cleaning area', weight: 19, colors: ['#4a5fc9', '#2e3d94'], bonus: { area: 0.12 } },
  { id: 'water', name: 'Water Specialist', desc: '+15% washer tank capacity', weight: 14, colors: ['#2a7fc9', '#1a5594'], bonus: { tank: 0.15 } },
  { id: 'cart', name: 'Cart Specialist', desc: '+10% land movement speed', weight: 11, colors: ['#9a3fc9', '#6a2694'], bonus: { speed: 0.1 } },
  { id: 'lucky', name: 'Lucky Cleaner', desc: '+15% Wins from restorations', weight: 8, colors: ['#c93f8a', '#94265f'], bonus: { wins: 0.15 } },
  { id: 'allRounder', name: 'All-Rounder', desc: 'All six class bonuses at once', weight: 1, colors: ['#d1a12a', '#9a6f14'], bonus: { capacity: 0.12, coins: 0.08, area: 0.12, tank: 0.15, speed: 0.1, wins: 0.15 } },
]
export const CLASS_SPIN = { coins: 2500 } // one roll (the first is free)
// Bad-luck protection: the rarest class is guaranteed by this roll (counted since the last one).
export const CLASS_PITY = 60

// --- Franchise Expansion (rebirth) -------------------------------------------------------------
// Once the last pool of the chain is finished, the player may expand: Coins, tools and pool unlocks
// reset; Wins, upgrades, robots, gamepasses, the pass, Mastery, the collection, titles and cosmetics
// stay. Each level adds `coins` (to the Coin bonus) and `power` (x cleaning power), and every pool's
// grime gets `hard` times tougher. The price grows x`growth` per level.
export const FRANCHISE = { base: 1500000, growth: 3, coins: 0.25, power: 0.1, hard: 1.35 }
// Name-tag titles (state.titles = earned, state.title = shown). Pool Mastery titles are
// 'master:<pool id>' (named after the pool); seasonal pass titles are 'season:<n>'.
export const TITLES = {
  franchise1: 'Franchise Owner',
  franchise2: 'Pool Mogul',
  franchise3: 'Splash Tycoon',
  franchise4: 'Aqua Baron',
  franchise5: 'Pool Legend',
  grimeSlayer: 'Grime Slayer',
  duckWhisperer: 'Duck Whisperer',
}
export function titleText(id, locations) {
  if (!id) return ''
  if (TITLES[id]) return TITLES[id]
  if (id.startsWith('master:')) return `${locations.find((l) => l.id === id.slice(7))?.name.replace(/ Pool$/, '') || 'Pool'} Master`
  if (id.startsWith('season:')) return `Season ${id.slice(7)} Star`
  return ''
}

// Districts: the plaza's look per Franchise Level (the last one repeats). See lobby/district.js.
export const DISTRICTS = [
  { id: 'winter', name: 'Snowy City' },
  { id: 'summer', name: 'Sunny Boardwalk' },
]
export const districtFor = (level) => DISTRICTS[Math.min(DISTRICTS.length - 1, level || 0)]

// --- Party pads / pool locations -----------------------------------------------
// In order: each pool opens once the one before it has 3 Mastery stars (or was finished 3 times), or
// early with Coins (permanent). Ids must match the server's PARTY_LOCATIONS (backend src/constants.ts).
// The pool level's look/size/grime per id is level/data.js VARIANTS (same ids).
// event = a seasonal pool outside the chain: open (free) only while its months run (0-based, local clock);
// it plays at the tier of the best pool the player has finished.
// The exponential curve: pool tier i pays POOL_PAY_GROWTH^i and its grime is POOL_HARD_GROWTH^i as tough
// (Recommended Power); tool power grows like the grime, tool prices faster (x1.9) than the pay.
export const POOL_PAY_GROWTH = 1.55
export const POOL_HARD_GROWTH = 1.45
const BASE_REWARD = 900
const r50 = (n) => Math.round(n / 50) * 50
const payAt = (i) => r50(BASE_REWARD * Math.pow(POOL_PAY_GROWTH, i))
export const LOCATIONS = [
  { id: 'backyard', name: 'Backyard Pool', colors: ['#5ad0ff', '#7cd67a'] },
  { id: 'kiddie', name: 'Kiddie Splash Pool', colors: ['#ffe066', '#ff8ac2'] },
  { id: 'bathhouse', name: 'Palm Bathhouse', colors: ['#ffcf7a', '#3fb5a8'] },
  { id: 'hottub', name: 'Rooftop Hot Tub', colors: ['#ff9a5a', '#7a4fd8'] },
  { id: 'hotel', name: 'Grand Hotel Pool', colors: ['#f2d38a', '#2a9ec9'] },
  { id: 'championship', name: 'Championship Pool', colors: ['#8fd6ff', '#2f6fd0'] },
  { id: 'olympic', name: 'Olympic Arena', colors: ['#ffffff', '#1e64d6'] },
  { id: 'aquapark', name: 'Grand Aquapark', colors: ['#ff7ab8', '#3d8cff'] },
  { id: 'manor', name: 'Abandoned Manor', colors: ['#6a5a8a', '#2a3a2a'] },
  { id: 'frozen', name: 'Frozen Winter Pool', colors: ['#d8f4ff', '#6fa8ff'], event: { name: 'Winter Event', months: [11, 0, 1] } },
  { id: 'autumn', name: 'Autumn Leaves Pool', colors: ['#ffb347', '#c2401c'], event: { name: 'Autumn Event', months: [8, 9, 10] } },
].map((l, i) => (l.event ? { ...l, tier: null, reward: payAt(0), unlockPrice: 0, hard: 1 } : { ...l, tier: i, reward: payAt(i), unlockPrice: i ? r50(payAt(i) * 5) : 0, hard: Math.round(Math.pow(POOL_HARD_GROWTH, i) * 100) / 100 }))
// Pay and Recommended Power at a pool tier (event pools borrow the player's best tier).
export const rewardAt = payAt
export const hardAt = (i) => Math.round(Math.pow(POOL_HARD_GROWTH, i) * 100) / 100
// Seasonal pool running right now? (non-event pools: always true)
export const eventLive = (loc, date = new Date()) => !loc?.event || loc.event.months.includes(date.getMonth())
// The ordered unlock chain (events excluded).
export const CHAIN = LOCATIONS.filter((l) => !l.event)
// --- Contracts (difficulty), picked by the party host at the pad --------------------------------------
// pay multiplies every Coin of the job, hard the grime toughness. timer: the job must be finished within
// par x timer to keep the contract's pay (else it pays like Normal). hazards: every pool hazard is on.
// needs: 'done' = finished that pool once, 'stars3' = 3 Mastery stars on it, 'franchise' = after the
// first Franchise Expansion and an Expert win there. Ids match the server's PARTY_CONTRACTS.
export const CONTRACTS = [
  { id: 'normal', name: 'Normal', pay: 1, hard: 1, color: '#3fc46a', desc: 'The standard job.' },
  { id: 'hard', name: 'Hard', pay: 1.6, hard: 1.5, color: '#f2a81d', desc: 'Grime x1.5 tougher. Pays x1.6.', needs: 'done' },
  { id: 'expert', name: 'Expert', pay: 2.5, hard: 2.2, timer: 1.5, color: '#e0503a', desc: 'Grime x2.2, beat 1.5x par to keep x2.5 pay.', needs: 'stars3' },
  { id: 'nightmare', name: 'Nightmare', pay: 4, hard: 3, timer: 1.5, hazards: true, color: '#8f3fd0', desc: 'Grime x3, every hazard, beat 1.5x par for x4 pay.', needs: 'franchise' },
]
export const contractById = (id) => CONTRACTS.find((c) => c.id === id) || CONTRACTS[0]

// --- Pool Mastery: 10 stars per pool, each a goal met once. Rewards at 5 and 10 (x the pool tier + 1).
export const MASTERY = [
  { id: 'clear', name: 'Finish it' },
  { id: 'two', name: 'Finish with 2 stars' },
  { id: 'three', name: 'Finish with 3 stars' },
  { id: 'treasure', name: 'Find every treasure in one run' },
  { id: 'fast', name: 'Finish under 75% of par' },
  { id: 'runs5', name: 'Finish it 5 times' },
  { id: 'hard', name: 'Win a Hard contract' },
  { id: 'expert', name: 'Win an Expert contract in time' },
  { id: 'runs15', name: 'Finish it 15 times' },
  { id: 'nightmare', name: 'Win a Nightmare contract in time' },
]
export const MASTERY_REWARDS = { 5: { wins: 10 }, 10: { wins: 30, title: true } }

// Party pads. Timings mirror the server (PARTY_* in backend src/constants.ts) for offline play.
export const PARTY = { sizeMax: 4, setup: 60, countdown: 15, full: 5, depart: 5, awayTime: 20 }
// The Daily Pool: its bonus (x the pay growth of your best pool tier) is paid on the first Daily
// Pool finished each day; later runs pay like the Backyard.
export const DAILY_POOL = { countdown: 8, reward: 1500, xp: 120 }

// --- Poolside Pass: 50 tiers of 300 XP, a free and a premium track -------------------------------------------------
// Reward = { wins, scan, speed, cleanTools, classSpin, pet, tool }.
function passTiers() {
  const tiers = []
  for (let i = 0; i < 50; i++) {
    const n = i + 1
    const free = { wins: 3 + Math.floor(i / 10) }
    const prem = { wins: 5 + Math.floor(i / 8) }
    if (n % 3 === 0) free.scan = 1
    if (n % 5 === 0) Object.assign(free, { wins: free.wins + 2, speed: 1 })
    if (n % 2 === 0) prem.scan = (prem.scan || 0) + 2
    if (n % 5 === 0) Object.assign(prem, { wins: prem.wins + 3, cleanTools: 1, speed: 1 })
    if (n % 10 === 0) prem.classSpin = 1
    if (n === 25) prem.pet = 'tread'
    if (n === 50) prem.tool = 'cyclone'
    tiers.push({ free, prem, gift: n % 5 === 0 })
  }
  return tiers
}
export const PASS = {
  xpPerTier: 300,
  tiers: passTiers(),
  premium: { coins: 15000 }, // per season
  nextTier: { coins: 2000 }, // buys one tier's worth of XP (x the pay growth of your best pool tier)
}
// Seasons: the pass resets every SEASON.days (XP, claims, premium) with a new theme. Each season's
// premium track adds its theme's tool skin (tier 10) and suds trail (tier 30); finishing the free
// track (tier 50) earns the season's title. Season 1 starts on SEASON.start (UTC).
export const SEASON = { days: 28, start: Date.UTC(2026, 11, 7) }
export const SEASON_THEMES = [
  { name: 'Splash Season', skin: 'skin:sunset', trail: 'trail:bubbles' },
  { name: 'Frost Season', skin: 'skin:frost', trail: 'trail:snow' },
  { name: 'Neon Nights', skin: 'skin:neonwave', trail: 'trail:neon' },
]
const SEASON_MS = SEASON.days * 86_400_000
export const seasonOf = (ms) => Math.max(1, Math.floor((ms - SEASON.start) / SEASON_MS) + 1)
export const seasonTheme = (n) => SEASON_THEMES[(Math.max(1, n) - 1) % SEASON_THEMES.length]
export const seasonEndsAt = (n) => SEASON.start + Math.max(1, n) * SEASON_MS
// A tier's reward this season (the season's cosmetics and title on top of PASS.tiers).
export function seasonReward(n, tier, track) {
  const r = { ...PASS.tiers[tier][track] }
  const th = seasonTheme(n)
  if (track === 'prem' && tier === 9) r.cosmetic = th.skin
  if (track === 'prem' && tier === 29) r.cosmetic = th.trail
  if (track === 'free' && tier === 49) r.title = 'season:' + n
  return r
}

// --- Cosmetics (Coins or Wins only; `season` ones come from the pass) -----------------------------------
// kind: skin (tints your tools in the pool), trail (scrub suds colours), truck (your truck's paint),
// cheer (the finish celebration). One of each kind is equipped (state.look).
export const COSMETICS = [
  { id: 'skin:gold', kind: 'skin', name: 'Gold Tools', color: '#ffc634', cost: { coins: 250000 } },
  { id: 'skin:ice', kind: 'skin', name: 'Ice Tools', color: '#9fe8ff', cost: { wins: 150 } },
  { id: 'skin:neon', kind: 'skin', name: 'Neon Tools', color: '#ff4fd8', glow: true, cost: { coins: 1500000 } },
  { id: 'skin:sunset', kind: 'skin', name: 'Sunset Tools', color: '#ff8a5a', season: true },
  { id: 'skin:frost', kind: 'skin', name: 'Frost Tools', color: '#bfe6ff', glow: true, season: true },
  { id: 'skin:neonwave', kind: 'skin', name: 'Neon Wave Tools', color: '#4dfff0', glow: true, season: true },
  { id: 'trail:gold', kind: 'trail', name: 'Gold Suds', colors: ['#ffd84a', '#fff2a8'], cost: { wins: 120 } },
  { id: 'trail:rainbow', kind: 'trail', name: 'Rainbow Suds', colors: ['#ff4d6d', '#ffd84a', '#4dd8ff', '#7dff8a', '#c77dff'], cost: { coins: 400000 } },
  { id: 'trail:bubbles', kind: 'trail', name: 'Bubblegum Suds', colors: ['#ff9bd2', '#ffd1ec'], season: true },
  { id: 'trail:snow', kind: 'trail', name: 'Snowflake Suds', colors: ['#e3f7ff', '#9fd8ff'], season: true },
  { id: 'trail:neon', kind: 'trail', name: 'Neon Suds', colors: ['#4dfff0', '#ff4fd8'], season: true },
  { id: 'truck:red', kind: 'truck', name: 'Fire Red Truck', color: '#e8362e', cost: { coins: 60000 } },
  { id: 'truck:pink', kind: 'truck', name: 'Flamingo Truck', color: '#ff7ab8', cost: { wins: 80 } },
  { id: 'truck:black', kind: 'truck', name: 'Midnight Truck', color: '#262a3a', cost: { coins: 300000 } },
  { id: 'cheer:confetti', kind: 'cheer', name: 'Mega Confetti', cost: { wins: 60 } },
  { id: 'cheer:fireworks', kind: 'cheer', name: 'Fireworks Finish', cost: { coins: 200000 } },
]
export const COSMETIC_KINDS = [
  ['skin', 'TOOL SKINS'],
  ['trail', 'SCRUB TRAILS'],
  ['truck', 'TRUCK PAINT'],
  ['cheer', 'CELEBRATIONS'],
]

// --- Daily tasks + achievements ----------------------------------------------------
// The daily task POOL: DAILY_TASK_COUNT of them are picked each UTC day (the same for everyone, by
// the date), and DAILY_REROLL.free of the day's unfinished tasks can be swapped for free (then for
// Coins). `stat` is the counter in state.stats that drives progress; `coins` grow with the player's
// best pool tier (like the pool pay). `needs`: 'hard' = only offered once Hard contracts exist.
export const DAILY_TASKS = [
  { id: 'chest', name: 'Claim 2 free rewards', stat: 'chests', goal: 2, coins: 500, xp: 70 },
  { id: 'spin', name: 'Spin the wheel 3 times', stat: 'spins', goal: 3, coins: 500, xp: 70 },
  { id: 'jobs', name: 'Finish 3 pool jobs', stat: 'restores', goal: 3, coins: 1100, xp: 140 },
  { id: 'three', name: 'Get 3 stars on 2 jobs', stat: 'threeStars', goal: 2, coins: 1400, xp: 170 },
  { id: 'speed', name: 'Beat the par time twice', stat: 'speedStars', goal: 2, coins: 1000, xp: 130 },
  { id: 'streak', name: 'Reach a x3 streak in 2 jobs', stat: 'streakStars', goal: 2, coins: 900, xp: 120 },
  { id: 'stains', name: 'Break 25 mould stains', stat: 'stains', goal: 25, coins: 800, xp: 110 },
  { id: 'litter', name: 'Net 200 pieces of litter', stat: 'litter', goal: 200, coins: 800, xp: 110 },
  { id: 'treasure', name: 'Find 4 hidden treasures', stat: 'treasures', goal: 4, coins: 900, xp: 120 },
  { id: 'mural', name: 'Uncover 2 floor murals', stat: 'murals', goal: 2, coins: 900, xp: 120 },
  { id: 'sections', name: 'Scrub 300 sections clean', stat: 'sections', goal: 300, coins: 1000, xp: 130 },
  { id: 'coop', name: 'Finish a job with a partner', stat: 'coopJobs', goal: 1, coins: 1200, xp: 150 },
  { id: 'hard', name: 'Finish a Hard (or harder) contract', stat: 'hardJobs', goal: 1, coins: 1400, xp: 170, needs: 'hard' },
  { id: 'party', name: 'Head out on 3 jobs', stat: 'parties', goal: 3, coins: 700, xp: 100 },
  { id: 'daily', name: 'Clean the Daily Pool', stat: 'dailyPools', goal: 1, coins: 700, xp: 100 },
]
export const DAILY_TASK_COUNT = 3
export const DAILY_REROLL = { free: 1, coins: 2500 } // after the free one: Coins (x pool pay growth)
export const ACHIEVEMENTS = [
  { id: 'walk1k', name: 'Plaza Explorer', desc: 'Walk 1 km', stat: 'walked', goal: 1000, coins: 1500 },
  { id: 'spender', name: 'Big Spender', desc: 'Spend 25,000 Coins', stat: 'spent', goal: 25000, coins: 3000 },
  { id: 'lucky', name: 'Lucky Splash', desc: 'Spin the wheel 10 times', stat: 'spins', goal: 10, coins: 2500 },
  { id: 'party5', name: 'Party Animal', desc: 'Launch 5 party jobs', stat: 'parties', goal: 5, coins: 4000 },
  { id: 'chest10', name: 'Treasure Hunter', desc: 'Open 10 free rewards', stat: 'chests', goal: 10, coins: 3500 },
  { id: 'collector', name: 'Collector', desc: 'Own 3 tools', stat: 'tools', goal: 3, coins: 5000 },
]

export const STALLS = [
  { id: 'pets', title: 'PETS SHOP', x: -28, z: -6, yaw: Math.PI / 2, awning: ['#21a88f', '#ffffff'], counter: '#1d8f7a', ring: '#5dff9e' },
  { id: 'upgrades', title: 'UPGRADES', x: -28, z: 5, yaw: Math.PI / 2, awning: ['#f6c431', '#ffffff'], counter: '#e8b021', ring: '#ffe066' },
  { id: 'shop', title: 'SHOP', x: -28, z: 16, yaw: Math.PI / 2, awning: ['#2f8fe0', '#ffffff'], counter: '#1f74c4', ring: '#6fd6ff' },
  { id: 'pass', title: 'POOL SIDE PASS', x: 28, z: -4, yaw: -Math.PI / 2, awning: ['#ff8a3d', '#ffffff'], counter: '#ef6d2b', ring: '#ffb35c' },
  { id: 'classes', title: 'CLASSES', x: 28, z: 7, yaw: -Math.PI / 2, awning: ['#8f5fe0', '#ffffff'], counter: '#7a48cf', ring: '#d38bff' },
]

export const BOARDS = [
  { id: 'level', title: 'PARTY LEVEL', icon: '▲', x: -22, z: 35, yaw: 0.25 },
  { id: 'dirt', title: 'DIRT CLEANED', icon: '●', x: -11, z: 37, yaw: 0.1 },
  { id: 'fastest', title: 'FASTEST CLEAR', icon: '◆', x: 11, z: 37, yaw: -0.1 },
  { id: 'restore', title: 'RESTORATIONS', icon: '★', x: 22, z: 35, yaw: -0.25 },
]
export const TOP_BOARD = { x: -26, z: 28, yaw: Math.PI / 2 - 0.45 }
export const CHEST_POS = { x: 23, z: 19 }
export const WHEEL_POS = { x: 27, z: 29, yaw: -Math.PI / 2 + 0.5 }
export const PEDESTALS = [
  { id: 'minigun', x: -11, z: -21, ring: '#3fd3ff' },
  { id: 'magnet', x: 0, z: -21, ring: '#ff5a4e' },
  { id: 'golden', x: 11, z: -21, ring: '#ffc634' },
]
export const DAILY_PADS = [
  { x: -6, z: 30 },
  { x: 6, z: 30 },
]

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
export const START_COINS = 1500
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
  { id: 'brush', power: 1.6, group: 'brush', name: 'Pool Brush', tier: 'Standard', cost: { coins: 9000 }, color: '#4fc47a', desc: 'Long-handled brush that scrubs the pool floor and walls.', stats: [['Scrub per pass', '3 stains'], ['Pass interval', '0.8 s'], ['Scrub radius', '3 studs'], ['Reach', '10 studs']] },
  { id: 'brushXL', power: 2.2, group: 'brush', name: 'Pool Brush XL', tier: 'XL', cost: { coins: 24000 }, color: '#2fae62', desc: 'A wider head clears twice the floor every pass.', stats: [['Scrub per pass', '6 stains'], ['Pass interval', '0.9 s'], ['Scrub radius', '5 studs'], ['Reach', '12 studs']] },
  { id: 'watergun', power: 1.8, group: 'watergun', name: 'Watergun', tier: 'Standard', cost: { coins: 12000 }, color: '#2f6fd0', desc: 'Blast stubborn dirt from range. Refill at a tap.', stats: [['Tank', '60 L'], ['Clean rate', '1 stain/s'], ['Spray range', '18 studs'], ['Refill', '3 s']] },
  { id: 'golden', power: 2, group: 'watergun', name: 'Golden Watergun', tier: 'Golden', cost: { coins: 34000 }, color: '#ffc634', desc: '5% faster than the standard gun, and it shines.', stats: [['Tank', '75 L'], ['Clean rate', '1.05 stain/s'], ['Spray range', '20 studs'], ['Refill', '2.5 s']] },
  { id: 'minigun', power: 2.5, group: 'watergun', name: 'Water Minigun', tier: 'Minigun', cost: { coins: 46000 }, color: '#58e0c8', desc: '25% faster cleaning from six spinning barrels.', stats: [['Tank', '120 L'], ['Clean rate', '1.25 stain/s'], ['Spray range', '22 studs'], ['Refill', '3 s']] },
  { id: 'magnet', power: 2.2, group: 'magnet', name: 'Pool Magnet', tier: 'Magnet', cost: { coins: 44000 }, color: '#ff5a4e', desc: 'Pulls 10 items per pulse from anywhere in range.', stats: [['Items per pulse', '10'], ['Pulse interval', '2.5 s'], ['Pull range', '20 studs'], ['Carry capacity', '40 items']] },
  { id: 'cyclone', power: 3, group: 'cyclone', name: 'Hydro Cyclone', tier: 'Default', cost: { coins: 60000 }, color: '#3a7fe0', desc: 'Vacuums the deep end clean: sucks up silt and litter together.', stats: [['Suction', '4 items/s'], ['Tank', '150 L'], ['Range', '14 studs'], ['Carry capacity', '60 items']] },
  // Scrubbers: a 4th hotbar slot in the pool level (one equipped). Their `power` is used only by that slot.
  { id: 'poleBrush', power: 1.4, group: 'scrubber', name: 'Long-handle Pole Brush', tier: 'Pole', cost: { coins: 7500 }, color: '#4fc4e0', desc: 'Scrub the walls and floor right from the deck. Long reach, springy bristles.', stats: [['Scrub radius', '1.8 studs'], ['Reach', '24 studs'], ['Scrub speed', '1.4x'], ['Tough grime', '1x']] },
  { id: 'scraper', power: 1.5, group: 'scrubber', name: 'Scraper', tier: 'Scraper', cost: { coins: 16000 }, color: '#e0a14f', desc: 'A steel blade that peels the calcium ring and mould stains off fast.', stats: [['Scrub radius', '1.1 studs'], ['Reach', '11 studs'], ['Algae', '0.5x'], ['Tough grime', '7x']] },
  { id: 'powerScrubber', power: 2.4, group: 'scrubber', name: 'Power Scrubber', tier: 'Power', cost: { coins: 32000 }, color: '#e04f6a', desc: 'A spinning motor disc that chews through grime and flings foam everywhere.', stats: [['Scrub radius', '2.3 studs'], ['Reach', '12 studs'], ['Scrub speed', '2.4x'], ['Tough grime', '2x']] },
  { id: 'foamCannon', power: 2.6, group: 'scrubber', name: 'Foam Cannon', tier: 'Foam', cost: { coins: 52000 }, color: '#b07dff', desc: 'Coat a patch in foam, let it soak, then one rinse sweep washes it all away.', stats: [['Foam patch', '3.6 studs'], ['Reach', '33 studs'], ['Soak time', '0.8 s'], ['Rinse', '1 sweep']] },
  { id: 'roboCleaner', power: 1, group: 'robot', name: 'Auto Robot Cleaner', tier: 'Auto', cost: { coins: 70000 }, color: '#5fe0a8', desc: 'Crawls the drained floor on its own and slowly scrubs it. Point it at a spot to send it there.', stats: [['Scrub radius', '1.5 studs'], ['Crawl speed', '3 studs/s'], ['Works', 'on its own'], ['Floor only', 'yes']] },
]
export const DEFAULT_GEAR = { net: 'net', sponge: 'sponge' }

// The Starter Pack offer: a one-time bundle.
export const STARTER_PACK = { id: 'starter', name: 'Starter Pack', desc: '+25 Wins, the Pool Brush and a Skimmer Ray robot', cost: { coins: 2500 }, color: '#39d98a', grant: { wins: 25, tool: 'brush', pet: 'skimmer' } }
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
// The three quick packs beside the Upgrades panel.
export const QUICK_PACKS = [
  { id: 'pocket', label: 'SMALL' },
  { id: 'boost', label: 'MEDIUM' },
  { id: 'splash', label: 'LARGE' },
]

// --- Gamepasses (permanent, bought with Coins) --------------------------------------------------------------
export const GAMEPASSES = [
  { id: 'x2coins', name: '2x Coins', badge: '2x', desc: 'Double base Coins for your own cleanup work.', coins: 2500, icon: 'coin' },
  { id: 'proTools', name: 'Pro Tools', badge: '+25%', desc: 'Clean a 25% larger area with unlocked tools.', coins: 8000, icon: 'inventory' },
  { id: 'x2capacity', name: '2x Capacity', badge: '2x', desc: 'Double storage, endurance and tank capacity.', coins: 12500, icon: 'cart' },
  { id: 'water', name: 'Unlimited Water', badge: '∞', desc: 'Use any unlocked washer without running out of water.', coins: 12500, icon: 'water' },
  { id: 'bag', name: 'Unlimited Capacity', badge: '∞', desc: 'Carry unlimited litter, snow and ice. Unload at a bin to earn Coins.', coins: 21000, icon: 'bag' },
  { id: 'plus', name: 'Pool Plus', badge: 'x2', desc: 'x2.0 Coins on everything, a gold name tag and a daily bonus spin.', coins: 60000, icon: 'plus' },
]
export const PLUS = { mult: 2 }

// --- Free reward chest + Poolside Spin ----------------------------------------------------------------------
export const CHEST = { cooldown: 10 * 60, coins: [600, 1200] }
// Wedge ids match the server's SPIN_WEDGES (backend src/constants.ts), which rolls them; the
// client grants the prize. Listed clockwise from the top.
export const WHEEL = {
  cooldown: 15 * 60, // a free spin every 15 minutes (server clock online)
  cap: 5,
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

// --- Party pads / pool locations -----------------------------------------------
// In order: each pool unlocks free by finishing the one before it, or early with Coins (permanent).
// Ids must match the server's PARTY_LOCATIONS (backend src/constants.ts).
// The pool level's look/size/grime per id is level/data.js VARIANTS (same ids).
// event = a seasonal pool outside the chain: open (free) only while its months run (0-based, local clock).
export const LOCATIONS = [
  { id: 'backyard', name: 'Backyard Pool', unlockPrice: 0, colors: ['#5ad0ff', '#7cd67a'], reward: 900 },
  { id: 'kiddie', name: 'Kiddie Splash Pool', unlockPrice: 6000, colors: ['#ffe066', '#ff8ac2'], reward: 1300 },
  { id: 'bathhouse', name: 'Palm Bathhouse', unlockPrice: 12000, colors: ['#ffcf7a', '#3fb5a8'], reward: 2200 },
  { id: 'hottub', name: 'Rooftop Hot Tub', unlockPrice: 18000, colors: ['#ff9a5a', '#7a4fd8'], reward: 2600 },
  { id: 'hotel', name: 'Grand Hotel Pool', unlockPrice: 22000, colors: ['#f2d38a', '#2a9ec9'], reward: 3200 },
  { id: 'championship', name: 'Championship Pool', unlockPrice: 26000, colors: ['#8fd6ff', '#2f6fd0'], reward: 3800 },
  { id: 'olympic', name: 'Olympic Arena', unlockPrice: 36000, colors: ['#ffffff', '#1e64d6'], reward: 4800 },
  { id: 'aquapark', name: 'Grand Aquapark', unlockPrice: 48000, colors: ['#ff7ab8', '#3d8cff'], reward: 5200 },
  { id: 'manor', name: 'Abandoned Manor', unlockPrice: 65000, colors: ['#6a5a8a', '#2a3a2a'], reward: 7000 },
  { id: 'frozen', name: 'Frozen Winter Pool', unlockPrice: 0, colors: ['#d8f4ff', '#6fa8ff'], reward: 4000, event: { name: 'Winter Event', months: [11, 0, 1] } },
  { id: 'autumn', name: 'Autumn Leaves Pool', unlockPrice: 0, colors: ['#ffb347', '#c2401c'], reward: 4000, event: { name: 'Autumn Event', months: [8, 9, 10] } },
]
// Seasonal pool running right now? (non-event pools: always true)
export const eventLive = (loc, date = new Date()) => !loc?.event || loc.event.months.includes(date.getMonth())
// The ordered unlock chain (events excluded).
export const CHAIN = LOCATIONS.filter((l) => !l.event)
// Party pads. Timings mirror the server (PARTY_* in backend src/constants.ts) for offline play.
export const PARTY = { sizeMax: 4, setup: 60, countdown: 15, full: 5, depart: 5, awayTime: 20 }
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
  premium: { coins: 4600 },
  nextTier: { coins: 2000 }, // buys one tier's worth of XP
}

// --- Daily tasks + achievements ----------------------------------------------------
// `stat` is the counter in state.stats that drives progress.
export const DAILY_TASKS = [
  { id: 'chest', name: 'Claim the free reward', stat: 'chests', goal: 1, coins: 400, xp: 60 },
  { id: 'spin', name: 'Spin the wheel', stat: 'spins', goal: 1, coins: 400, xp: 60 },
  { id: 'walk', name: 'Walk 400 m around the plaza', stat: 'walked', goal: 400, coins: 600, xp: 90 },
  { id: 'party', name: 'Head out on a party job', stat: 'parties', goal: 1, coins: 900, xp: 120 },
  { id: 'shops', name: 'Visit 3 stalls', stat: 'visits', goal: 3, coins: 500, xp: 70 },
]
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

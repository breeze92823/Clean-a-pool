// Pool level tunables: layout (level-local metres, +X east, +Z south; the whole
// level sits at OFFSET in the world, far past the plaza's fog), economy and the
// rental gadgets. Every price is in Coins (project rule: no premium currency).

export const OFFSET = { x: 800, z: 0 } // world position of the level origin

// --- Layout ---------------------------------------------------------------------------
export const TRUCK = { x: 0, z: -35, len: 10, width: 3.4, cargoLen: 6.6 } // back doors face +Z (the house)
export const SPAWN = { x: 0, y: 1.05, z: -36.2, facing: 0 } // inside the cargo box, looking out the back
export const FRONT_FENCE_Z = -24
export const GATE = { x: 0, half: 1.9 }
export const HOUSE = { x0: -11, x1: 11, z0: -15, z1: -3 }
export const YARD = { x0: -24, x1: 24, z0: -24, z1: 32 }
// Pool interior (the water / basin), deck at y = 0. POOL and STEPS are LIVE objects: each job
// switches them to its pool type's shape (setPoolShape), so read their fields at use time.
export const POOL = { x0: -9, x1: 9, z0: 7, z1: 17, depth: 2, water: -0.32, cell: 1.8, shape: 'backyard', ladder: true, board: true }
export const STEPS = { n: 5, run: 0.55, z0: 7, z1: 9.8 } // along the west wall, descending eastward
// Pool types (by VARIANTS[i].shape). Must stay inside the yard: x within +-12 (rentals at x -19,
// shed from x 15.5, the guide's ring nodes sit 2.6 m off the sides), z within 5..19 (tap / bucket
// at z ~2.5, shed from z 17.5 east of x 14). water stays at -0.32 for every shape (intro, trash).
export const POOL_SHAPES = {
  backyard: { x0: -9, x1: 9, z0: 7, z1: 17, depth: 2, ladder: true, board: true, steps: { n: 5, run: 0.55, z0: 7, z1: 9.8 } },
  kiddie: { x0: -4.5, x1: 4.5, z0: 7, z1: 12.5, depth: 0.7, ladder: false, board: false, steps: { n: 2, run: 0.6, z0: 7, z1: 9 } },
  hottub: { x0: -2.4, x1: 2.4, z0: 7, z1: 11.8, depth: 1.1, ladder: false, board: false, steps: { n: 2, run: 0.55, z0: 7, z1: 8.6 } },
  hotel: { x0: -10.5, x1: 10.5, z0: 6, z1: 18, depth: 1.8, ladder: true, board: false, steps: { n: 5, run: 0.55, z0: 6, z1: 9.2 } },
  olympic: { x0: -12, x1: 12, z0: 5, z1: 19, depth: 2.4, ladder: true, board: false, steps: { n: 6, run: 0.5, z0: 5, z1: 7.6 } },
  manor: { x0: -8, x1: 8, z0: 7, z1: 17, depth: 2.2, ladder: true, board: true, steps: { n: 5, run: 0.55, z0: 7, z1: 9.6 } },
  lagoon: { x0: -7.5, x1: 7.5, z0: 7, z1: 16, depth: 1.6, ladder: true, board: false, steps: { n: 4, run: 0.6, z0: 7, z1: 9.6 } },
}
export function setPoolShape(id) {
  const s = POOL_SHAPES[id] || POOL_SHAPES.backyard
  const { steps, ...rest } = s
  Object.assign(POOL, rest, { shape: POOL_SHAPES[id] ? id : 'backyard' })
  Object.assign(STEPS, steps)
  return POOL.shape
}
export const SHED = { x: 18, z: 20, w: 5, d: 5 } // pump shed with the drain valve (door faces -X)
export const BIN = { x: -6, z: 1.2 }
export const BUCKET = { x: -2.4, z: 2.2 }
export const RENTALS = [
  { id: 'gun', name: 'Hydro Blaster', desc: 'Sprays grime off from range', price: 400, x: -19, z: 6, color: '#3fd3ff' },
  { id: 'bot', name: 'Skimmer Bot', desc: 'Skims floating trash for you', price: 650, x: -19, z: 12.5, color: '#9b6bff' },
  { id: 'bag', name: 'Mega Net', desc: '+20 net space this job', price: 300, x: -19, z: 19, color: '#39d98a' },
]

// --- Intro cutscene (first play only, before the tutorial job) ---------------------------
export const INTRO_LINES = {
  welcome: "Come on in. Pool's ready!",
  headsUp: 'Heads up!',
  later: "Uh... we'll get it in the morning.",
  morning: 'The next morning...',
  help: 'Okay. We need help.',
  call1: 'Pool Cleaning? We had a party last night.',
  call2: 'Can you come clean the pool this morning?',
}

// --- Economy --------------------------------------------------------------------------------
export const NET_BASE = 28 // items the starter net holds
export const NET_PER_LEVEL = 4 // per Net Size upgrade level
export const ITEM_COINS = 1.2 // per item emptied into the bin (before multipliers)
export const SECTION_COINS = 6 // per section scrubbed clean
export const SPONGE_CAPACITY = 1.0 // dirt a sponge soaks up (1 = 100 %)
export const SPONGE_SOAK = 0.55 // sponge dirt per unit of grime removed (Net Size upgrades soften it)
// A new player's first job keeps the scrub step short (no one finished all of it): softer grime,
// a sponge that never gets dirty (the rinse/bucket loop starts on the next job), and once `goal`
// of the sections are clean the rest sparkle clean on their own.
export const TUT_SCRUB = { goal: 0.5, hard: 0.6, soak: 0, autoEvery: 0.05 }
export const SCRUB_RATE = 0.85 // grime per second at power 1 (one section is 1.0)
export const DRAIN_TIME = 9 // s to empty the pool
export const REFILL_TIME = 5 // s for the clean refill
export const REACH = { net: 6.5, sponge: 3.6, gun: 11, poleBrush: 8, scraper: 3.6, powerScrubber: 3.8, foamCannon: 11, roboCleaner: 14 }

// Per pool location (by index in lobby LOCATIONS): trash count, grime, payout factor.
// stains = black mould spots that break with a pop, treasures = hidden finds, leaves = sunken leaves.
// shape = POOL_SHAPES id, mural = MURALS id (pool.js), par = seconds for the speed star,
// leafTint = sunken-leaf colours (null = the default brown mix).
export const VARIANTS = [
  { id: 'backyard', shape: 'backyard', mural: 'dolphin', par: 540, trash: 110, grime: 1, water: '#5d8f6a', stains: 6, treasures: 3, leaves: 70 },
  { id: 'kiddie', shape: 'kiddie', mural: 'duckling', par: 300, trash: 60, grime: 1.05, water: '#6a9a6a', stains: 4, treasures: 2, leaves: 35 },
  { id: 'bathhouse', shape: 'backyard', mural: 'starfish', par: 660, trash: 140, grime: 1.15, water: '#5f8a58', stains: 9, treasures: 4, leaves: 90 },
  { id: 'hottub', shape: 'hottub', mural: 'bubbles', par: 270, trash: 45, grime: 1.5, water: '#6b8a4e', stains: 8, treasures: 3, leaves: 20 },
  { id: 'hotel', oil: 4, shape: 'hotel', mural: 'compass', par: 720, trash: 160, grime: 1.2, water: '#55866a', stains: 11, treasures: 5, leaves: 100 },
  { id: 'championship', oil: 6, shape: 'backyard', mural: 'sun', par: 780, trash: 170, grime: 1.3, water: '#57805c', stains: 12, treasures: 5, leaves: 110 },
  { id: 'olympic', crust: 0.6, shape: 'olympic', mural: 'laurel', par: 1020, trash: 220, grime: 1.35, water: '#4f7e5e', stains: 16, treasures: 7, leaves: 140 },
  { id: 'aquapark', crust: 0.8, oil: 3, shape: 'backyard', mural: 'octopus', par: 900, trash: 200, grime: 1.45, water: '#4f7a56', stains: 15, treasures: 6, leaves: 130 },
  { id: 'manor', ice: 6, crust: 0.5, shape: 'manor', mural: 'ghost', par: 960, trash: 190, grime: 1.7, water: '#3c4f2e', stains: 24, treasures: 8, leaves: 140, leafTint: ['#3a2a1a', '#4a3520', '#2e2a20', '#3d3a22'] },
  // Event pools (LOCATIONS[i].event): open only while their season runs.
  { id: 'frozen', ice: 8, shape: 'lagoon', mural: 'snowflake', par: 600, trash: 120, grime: 1.2, water: '#7fa6a8', stains: 8, treasures: 6, leaves: 40 },
  { id: 'autumn', shape: 'lagoon', mural: 'maple', par: 600, trash: 120, grime: 1.1, water: '#6e7a44', stains: 6, treasures: 5, leaves: 140, leafTint: ['#d9531e', '#e8892a', '#c23a1c', '#e8b62a'] },
]
// Special dirt per pool (above): oil = oil slicks on the water, crust = calcium crust on the floor
// (0..1), ice = floating ice floes over the litter. Hazards switch on from a pool tier (lobby
// LOCATIONS tier) and all at once on Nightmare contracts (hazards.js).
export const HAZARDS = {
  leaves: { tier: 4 }, // leaves blow onto the drained floor (also any pool with its own leaf colours)
  wind: { tier: 2 }, // gusts push the litter and blow some back in
  frog: { tier: 3 }, // a muddy frog hops across the floor
  rain: { tier: 5 }, // a shower makes the grime tougher for a while
}
// Coins for the special dirt (x the pool's pay growth, like the rest of the job).
export const HAZARD_COINS = { oil: 10, ice: 6, frog: 25 }
// Speed-star par time per VARIANTS index (kept for older callers; VARIANTS[i].par is the source).
export const PAR_TIME = VARIANTS.map((v) => v.par)
// Variant for a lobby LOCATIONS id (falls back to the first).
export const variantFor = (id) => VARIANTS.find((v) => v.id === id) || VARIANTS[0]

// --- Scrubbing feel -------------------------------------------------------------------------
// Brush radius in metres (grows with tool power, see index.js) and grime removed per
// second under the brush centre at power 1 (a texel starts at 0.2..1 algae).
export const BRUSH = { sponge: 0.5, turbo: 0.62, gun: 0.6, poleBrush: 0.55, scraper: 0.46, powerScrubber: 0.7, robot: 0.45 }
export const SCRUB_TEXEL = 3.4
// Scrubber slot tools (lobby TOOLS group 'scrubber'): rate = x SCRUB_TEXEL, algae = x on the R
// channel, tough = grime.stamp power on the G channel (calcium ring + mould stains).
export const SCRUBBERS = {
  poleBrush: { rate: 1.0, algae: 1, tough: 1 },
  scraper: { rate: 1.0, algae: 0.5, tough: 7 },
  powerScrubber: { rate: 1.25, algae: 1, tough: 2 },
}
// Foam cannon: hold USE to coat a patch (coat s to full), it soaks, then the jet rinses the whole
// patch in one sweep (rinse = grime per texel per s, fade = coat lost per s while rinsing).
export const FOAM = { radius: 1.1, coat: 1.1, soak: 0.8, rinse: 26, fade: 2.6, max: 24, tough: 5 }
// Auto robot cleaner: crawl speed (m/s), turn rate (rad/s), scrub rate (x SCRUB_TEXEL), coin share.
export const ROBOT = { speed: 0.9, turn: 2.2, rate: 0.55, coins: 0.5 }
export const BUCKET_RINSES = 5 // rinses before the bucket water is too dirty (refill at the tap)
export const TAP = { x: 7.5, z: 2.6 } // garden standpipe between the house and the pool
// Scrub streak: keep cleaning without a pause (> STREAK_GAP s) to climb the tiers.
export const STREAK_GAP = 1.4
export const STREAK = [
  { t: 0, mult: 1, word: '' },
  { t: 5, mult: 1.5, word: 'SQUEAKY!' },
  { t: 12, mult: 2, word: 'SPOTLESS!' },
  { t: 22, mult: 3, word: 'SPARKLING!!' },
]
export const STAIN_COINS = 4 // per mould stain broken
export const MURAL_COINS = 60 // the whole floor picture uncovered

// Hidden in the grime: treasures (collected) and critters (rescued). weight = spawn share.
// Each new kind found adds +1 % to scrubbing coins (see the Collection book).
export const TREASURES = [
  { id: 'duck', name: 'Rubber Duck', coins: 15, weight: 14 },
  { id: 'key', name: 'Old Brass Key', coins: 20, weight: 12 },
  { id: 'boat', name: 'Toy Boat', coins: 20, weight: 11 },
  { id: 'shades', name: 'Lost Sunglasses', coins: 25, weight: 10 },
  { id: 'bauble', name: 'Golden Bauble', coins: 30, weight: 10 },
  { id: 'coin', name: 'Ancient Coin', coins: 40, weight: 7 },
  { id: 'watch', name: 'Lost Watch', coins: 45, weight: 6 },
  { id: 'pearl', name: 'Pearl', coins: 50, weight: 5 },
  { id: 'ring', name: 'Diamond Ring', coins: 80, weight: 3 },
  { id: 'frog', name: 'Frosty Frog', coins: 25, weight: 9, critter: true },
  { id: 'snail', name: 'Pool Snail', coins: 15, weight: 9, critter: true },
]

// Trash kinds: weight = share of the spawn mix, size = net space it takes.
export const TRASH = [
  { id: 'cup', weight: 22, size: 1 },
  { id: 'wrapper', weight: 18, size: 1 },
  { id: 'branch', weight: 16, size: 1 },
  { id: 'gift', weight: 10, size: 1 },
  { id: 'bauble', weight: 10, size: 1 },
  { id: 'duck', weight: 6, size: 1 },
  { id: 'bottle', weight: 8, size: 1 },
  { id: 'cane', weight: 8, size: 1 },
  { id: 'sack', weight: 2, size: 4 },
]

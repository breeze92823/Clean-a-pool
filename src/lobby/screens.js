// The lobby's full screens, laid out like the reference: Poolside Spin, Daily Rewards, Inventory
// (Tools / Pets / Items), Shop (Gamepasses / Wins), Upgrades, Poolside Pass and Classes.
// Server-owned systems (spin, daily calendar, class roll) go through economy.js; everything else
// is the local save (state.js). Prices are Coins or Wins only.
import * as bloxity from '../bloxity.js'
import './screens.css'
import { CLASS_SPIN, CLASSES, COSMETIC_KINDS, COSMETICS, DAILY_REWARDS, DAILY_SKIP, DAILY_TASKS, GAMEPASSES, LOCATIONS, seasonEndsAt, seasonReward, seasonTheme, titleText, TITLES, ITEMS, PASS, PETS, QUICK_PACKS, SPIN_PACKS, TOOL_GROUPS, TOOLS, UPGRADES, WHEEL, WIN_PACK_LIMIT, WIN_PACKS, upgradeCost } from './data.js'
import { economy, grantWedge } from './economy.js'
import { fmt } from './hud.js'
import { ICON, ticket, XICON } from './icons.js'
import * as S from './state.js'

const COIN = ICON.coin.replace('coin-ic', 'cur')
const WIN = ICON.trophy.replace('coin-ic', 'cur')
const costHtml = (c) => (c?.wins ? `${WIN}<b>${fmt(c.wins)}</b>` : `${COIN}<b>${fmt(c?.coins || 0)}</b>`)
const clock = (ms) => {
  const s = Math.max(0, Math.ceil(ms / 1000))
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}
const ITEM_ICON = { scan: XICON.scan, speed: XICON.speed, cleanTools: XICON.cleanTools }
// A small picture of a cosmetic: its colours, with an emoji for the kind.
const KIND_EMOJI = { skin: '🧽', trail: '🫧', truck: '🚚', cheer: '🎆' }
function swatch(c) {
  const cols = c.colors || (c.color ? [c.color, c.color] : ['#ff4d6d', '#ffd84a', '#4dd8ff'])
  const bg = cols.length > 1 ? `linear-gradient(135deg, ${cols.join(', ')})` : cols[0]
  return `<span class="cos-sw ${c.glow ? 'glow' : ''}" style="background:${bg}">${c.id === 'cheer:confetti' ? '🎊' : KIND_EMOJI[c.kind]}</span>`
}

export function createScreens({ hud, sfx, thumb, celebrate, spinWheel }) {
  const h = hud.el
  const tap = hud.tap

  // Runs a purchase with feedback. ok: the result; cost: what it needed (for the message).
  function bought(btn, ok, msg, cost) {
    if (ok) {
      sfx.buy()
      celebrate(msg)
      return true
    }
    sfx.error()
    btn?.classList.remove('shake')
    void btn?.offsetWidth
    btn?.classList.add('shake')
    hud.toast(cost?.wins ? 'Not enough Wins!' : 'Not enough Coins!', '#ff6b6b')
    return false
  }

  // A screen that re-renders itself whenever the save or the server state changes.
  function screen(cls, build, { backdropClose = true } = {}) {
    let root = null
    const offs = []
    const refresh = () => root && build(root)
    hud.openScreen({
      cls,
      backdropClose,
      build(r) {
        root = r
        offs.push(S.onChange(refresh), economy.onChange(refresh))
        build(r)
      },
      refresh,
      onClose() {
        offs.forEach((f) => f())
        root = null
      },
    })
    return refresh
  }

  // Standard panel chrome: icon + title (+ chip) + close.
  function panel(parent, { icon, title, sub, chip, cls = '', tabs = '' }) {
    const p = h('div', `sc-panel ${cls}`)
    const head = h('div', 'sc-head', `<span class="sc-icon">${icon || ''}</span><div class="sc-title"><h2 class="stroke">${title}</h2>${sub ? `<div class="sc-sub">${sub}</div>` : ''}</div>${tabs}${chip ? `<span class="sc-chip">${chip}</span>` : ''}`)
    const x = h('button', 'sc-x', ICON.close)
    x.setAttribute('aria-label', 'Close')
    tap(x, () => hud.close())
    head.appendChild(x)
    const body = h('div', 'sc-body')
    p.append(head, body)
    parent.appendChild(p)
    return { p, head, body }
  }
  const winsChip = () => `${WIN}<b>${fmt(S.state.wins)}</b><small>WINS</small>`

  // ============================== POOLSIDE SPIN ==============================
  let wheelAngle = 0 // deg, kept between openings
  let spinning = false
  function spin() {
    let ticker = 0
    const refresh = screen('scr-spin', (root) => {
      economy.refresh()
      const sp = economy.spin
      const free = sp.spins > 0
      if (!root.firstChild) {
        root.innerHTML = `
          <div class="spin-title"><b>POOLSIDE SPIN</b><span class="spin-timer"></span></div>
          <button class="sc-x spin-x" aria-label="Close">${ICON.close}</button>
          <div class="spin-packs"></div>
          <div class="spin-stage"><div class="spin-rim">${'<i></i>'.repeat(24)}</div><div class="spin-wheel"></div><div class="spin-ptr"></div><div class="spin-hub">${XICON.fan}</div></div>
          <div class="spin-side"><button class="odds-btn">Prize odds</button><div class="spin-note"></div><div class="odds-list"></div></div>
          <div class="spin-go-wrap"><button class="spin-go stroke">SPIN</button><div class="spin-count stroke"></div><button class="spin-ad stroke">WATCH AD · +1 SPIN</button></div>`
        tap(root.querySelector('.spin-x'), () => hud.close())
        // Wheel faces: a conic gradient with the prize labels on top, rotated as one.
        const wheel = root.querySelector('.spin-wheel')
        const n = WHEEL.prizes.length
        wheel.style.background = `conic-gradient(${WHEEL.prizes.map((p, i) => `${p.color} ${(i * 360) / n}deg ${((i + 1) * 360) / n}deg`).join(',')})`
        WHEEL.prizes.forEach((p, i) => {
          const icon = p.kind === 'pet' ? `<img src="${thumb(p.pet)}" alt=""/>` : p.icon === 'ticket' ? ticket('#f6c431') : p.icon === 'scan' ? XICON.scan : p.icon === 'star' ? ICON.star.replace('class=""', '') : WIN
          const lab = h('div', `wedge ${p.jackpot ? 'jackpot' : ''}`, `${p.jackpot ? '<em>JACKPOT</em>' : ''}<span class="w-ic">${icon}</span><b>${p.label}</b><small>${p.weight}%</small>`)
          lab.style.transform = `rotate(${(i + 0.5) * (360 / n)}deg)`
          wheel.appendChild(lab)
        })
        wheel.style.transform = `rotate(${wheelAngle}deg)`
        // Odds list.
        root.querySelector('.odds-list').innerHTML = [...WHEEL.prizes].sort((a, b) => b.weight - a.weight).map((p) => `<div><span>${p.label}</span><b>${p.weight}%</b></div>`).join('')
        tap(root.querySelector('.odds-btn'), () => root.querySelector('.spin-side').classList.toggle('show-odds'))
        // Spin packs.
        const packs = root.querySelector('.spin-packs')
        for (const pk of SPIN_PACKS) {
          const c = h('div', 'pack-card', `<span class="pk-ic">${ticket(pk.color, pk.count === 1 ? 1 : pk.count === 5 ? 2 : 3)}</span><b>${pk.count} spin${pk.count > 1 ? 's' : ''}</b>`)
          const b = h('button', 'pk-buy', costHtml({ coins: pk.coins }))
          tap(b, () => bought(b, economy.buySpins(pk.count), `+${pk.count} spin${pk.count > 1 ? 's' : ''}!`, { coins: pk.coins }))
          c.appendChild(b)
          packs.appendChild(c)
        }
        tap(root.querySelector('.spin-go'), () => go(root))
        const ad = root.querySelector('.spin-ad')
        ad.hidden = !bloxity.adsAvailable()
        tap(ad, async () => {
          if (ad.disabled) return
          ad.disabled = true
          const ok = await economy.adSpin()
          ad.disabled = false
          if (ok) celebrate('+1 spin!')
          else hud.toast('No ad reward this time, try again later', '#ffb36b')
        })
        clearInterval(ticker)
        ticker = setInterval(() => {
          if (!root.isConnected) return clearInterval(ticker)
          timer(root)
        }, 500)
      }
      timer(root)
      const goBtn = root.querySelector('.spin-go')
      goBtn.textContent = spinning ? 'SPINNING' : 'SPIN'
      goBtn.classList.toggle('off', spinning || !free)
      root.querySelector('.spin-count').textContent = `${sp.spins} spin${sp.spins === 1 ? '' : 's'} available`
      const jp = S.jackpotPityLeft()
      root.querySelector('.spin-note').textContent = `${free ? '' : `No spins left. A free spin arrives every ${WHEEL.cooldown / 60} minutes. `}Jackpot guaranteed within ${jp} spin${jp > 1 ? 's' : ''}.`
    })
    void refresh
  }
  function timer(root) {
    const sp = economy.spin
    const t = root.querySelector('.spin-timer')
    if (!t) return
    const capped = sp.spins >= WHEEL.cap
    t.textContent = capped ? 'Spins full' : sp.spins > 0 && sp.nextAt - Date.now() > WHEEL.cooldown * 1000 - 2000 ? 'Free spin ready' : `Next free spin in ${clock(sp.nextAt - Date.now())}`
    if (sp.spins > 0 && !capped && t.textContent.startsWith('Next')) t.textContent = `Free spin ready · next in ${clock(sp.nextAt - Date.now())}`
  }
  async function go(root) {
    if (spinning || economy.spin.spins < 1) {
      if (!spinning) {
        sfx.error()
        hud.toast('No spins left: buy a pack or wait for a free one', '#ffb36b')
      }
      return
    }
    spinning = true
    hud.rerender()
    const r = await economy.spinOnce()
    if (!r?.ok) {
      spinning = false
      hud.rerender()
      sfx.error()
      return hud.toast(r?.reason === 'server' ? 'The server did not answer. Try again.' : 'No spins left!', '#ff6b6b')
    }
    const n = WHEEL.prizes.length
    const idx = WHEEL.prizes.findIndex((p) => p.id === r.id)
    const seg = 360 / n
    const from = wheelAngle
    // Land the wedge's centre (plus a little jitter) under the pointer after 5 full turns.
    const target = 360 - (idx + 0.5) * seg + (Math.random() - 0.5) * seg * 0.6
    const to = from - (from % 360) + 360 * 5 + target
    wheelAngle = to
    const wheel = root.querySelector('.spin-wheel')
    const dur = 4.6
    if (wheel) {
      wheel.style.transition = `transform ${dur}s cubic-bezier(0.12, 0.7, 0.12, 1)`
      wheel.style.transform = `rotate(${to}deg)`
    }
    spinWheel((from * Math.PI) / 180, (to * Math.PI) / 180, dur)
    // Ticks slow down with the wheel.
    let last = Math.floor(from / seg)
    const t0 = performance.now()
    const tick = () => {
      const k = Math.min(1, (performance.now() - t0) / (dur * 1000))
      const e = 1 - Math.pow(1 - k, 3.2)
      const a = from + (to - from) * e
      const cur = Math.floor(a / seg)
      if (cur !== last) {
        last = cur
        sfx.tick(cur)
      }
      if (k < 1) requestAnimationFrame(tick)
      else {
        spinning = false
        if (wheel) wheel.style.transition = 'none'
        const msg = grantWedge(r.id)
        const p = WHEEL.prizes[idx]
        sfx.win(!!p.jackpot)
        celebrate(`You won ${msg}!`, p.kind === 'wins' ? 'wins' : null, !!p.jackpot)
        hud.rerender()
      }
    }
    requestAnimationFrame(tick)
  }

  // ============================== DAILY REWARDS ==============================
  let dailyMsg = ''
  function daily() {
    screen('scr-daily', (root) => {
      economy.refresh()
      const d = economy.daily
      root.innerHTML = ''
      const { body } = panel(root, { icon: ICON.star.replace('class=""', ''), title: 'DAILY REWARDS', chip: winsChip(), cls: 'daily-panel' })
      const row = h('div', 'day-row')
      DAILY_REWARDS.forEach((n, i) => {
        const claimed = d.claimed.includes(i)
        const open = i < d.unlocked && !claimed
        const gems = i < 2 ? 1 : i < 4 ? 2 : 3
        const c = h('div', `day-card ${claimed ? 'claimed' : open ? 'open' : ''}`, `<div class="d-title">DAY ${i + 1}</div><div class="d-ic">${Array.from({ length: gems }, () => WIN).join('')}</div><div class="d-amt">+${n} WINS</div>`)
        const b = h('button', 'd-btn', claimed ? 'CLAIMED' : open ? 'CLAIM' : 'LOCKED')
        if (open)
          tap(b, async () => {
            b.classList.add('off')
            const ok = await economy.claimDaily(i)
            if (ok) {
              dailyMsg = `+${n} Wins added to your balance!`
              sfx.win()
              celebrate(`+${n} Wins!`, 'wins')
            } else {
              sfx.error()
              dailyMsg = 'That day could not be claimed. Try again.'
            }
            hud.rerender()
          })
        c.appendChild(b)
        row.appendChild(c)
      })
      body.appendChild(row)
      const left = d.nextAt - Date.now()
      body.appendChild(h('div', 'day-msg', dailyMsg || (economy.dailyClaimable() ? 'A reward is waiting for you!' : `Next reward in ${Math.floor(left / 3600000)}h ${Math.floor((left % 3600000) / 60000)}m`)))
      const rest = DAILY_REWARDS.reduce((s, n, i) => s + (d.claimed.includes(i) ? 0 : n), 0)
      if (rest > 0) {
        const skip = h('button', 'skip-btn', `<span><b class="stroke">SKIP REWARDS</b><small>CLAIM ALL NOW · +${rest} WINS</small></span><span class="sk-price">${costHtml(DAILY_SKIP)}</span>`)
        tap(skip, async () => {
          skip.classList.add('off')
          const days = await economy.skipDaily()
          if (days === null) return bought(skip, false, '', DAILY_SKIP)
          if (days.length) {
            dailyMsg = `+${days.reduce((s, i) => s + DAILY_REWARDS[i], 0)} Wins added to your balance!`
            sfx.buy()
            celebrate('All daily rewards claimed!', 'wins', true)
          } else hud.toast('Nothing left to claim (refunded)', '#ffb36b')
          hud.rerender()
        })
        root.appendChild(skip)
      }
    })
  }

  // ============================== INVENTORY ==============================
  let invTab = 'tools'
  let invSel = 'net'
  function inventory(tab = invTab) {
    invTab = tab
    screen('scr-inv', (root) => {
      root.innerHTML = ''
      const side = h('div', 'side-tabs')
      for (const [id, label] of [['tools', 'TOOLS'], ['pets', 'PETS'], ['items', 'ITEMS']]) {
        const b = h('button', `side-tab stroke ${invTab === id ? 'on' : ''}`, label)
        tap(b, () => {
          invTab = id
          hud.rerender()
        })
        side.appendChild(b)
      }
      root.appendChild(side)
      const title = { tools: 'INVENTORY', pets: 'PETS', items: 'ITEMS' }[invTab]
      const { body } = panel(root, { icon: ICON.inventory.replace('class="ic"', ''), title, chip: invTab === 'pets' ? winsChip() : '', cls: 'inv-panel' })
      if (invTab === 'tools') toolsTab(root, body)
      else if (invTab === 'pets') petsTab(body)
      else itemsTab(body)
    })
  }
  function toolsTab(root, body) {
    for (const g of TOOL_GROUPS) {
      body.appendChild(h('h3', 'grp', g.name.toUpperCase()))
      const row = h('div', 'tile-row')
      for (const t of TOOLS.filter((x) => x.group === g.id)) {
        const owned = S.owns(t.id)
        const eq = S.state.gear[g.id] === t.id
        const tile = h('button', `tool-tile ${invSel === t.id ? 'sel' : ''} ${eq ? 'eq' : ''}`, `<img src="${thumb(t.id)}" alt="" draggable="false"/><small>${eq ? 'EQUIPPED' : owned ? 'OWNED' : 'LOCKED'}</small><b>${t.tier.toUpperCase()}</b>`)
        tap(tile, () => {
          invSel = t.id
          hud.rerender()
        })
        row.appendChild(tile)
      }
      body.appendChild(row)
    }
    // Detail.
    const t = TOOLS.find((x) => x.id === invSel) || TOOLS[0]
    const owned = S.owns(t.id)
    const eq = S.state.gear[t.group] === t.id
    const det = h('div', 'sc-panel tool-detail', `<div class="td-pic"><img src="${thumb(t.id)}" alt=""/></div><h3>${t.name}</h3><span class="td-pill ${eq ? 'eq' : owned ? 'own' : ''}">${eq ? 'EQUIPPED' : owned ? 'OWNED' : 'LOCKED'}</span><p>${t.desc}</p><h4>BASE STATS</h4>${t.group !== 'robot' ? `<div class="st pow"><span>Cleaning Power</span><b>⚡ ${t.power}</b></div>` : ''}${t.stats.map(([k, v]) => `<div class="st"><span>${k}</span><b>${v}</b></div>`).join('')}`)
    const gated = !owned && t.franchise && (S.state.franchise || 0) < t.franchise
    const act = eq ? h('button', 'big-btn gray', 'EQUIPPED') : owned ? h('button', 'big-btn blue', 'EQUIP') : gated ? h('button', 'big-btn gray', `🔒 FRANCHISE LV ${t.franchise}`) : h('button', 'big-btn green', costHtml(t.cost))
    if (gated) tap(act, () => hud.toast(`Unlocks at Franchise Level ${t.franchise}: expand at the Franchise office (UPGRADES).`, '#ffb36b'))
    else if (!eq)
      tap(act, () => {
        if (owned) {
          S.equipTool(t.id)
          sfx.join()
        } else bought(act, S.buyTool(t.id), `${t.name} unlocked!`, t.cost)
      })
    det.appendChild(act)
    root.appendChild(det)
  }
  function petsTab(body) {
    body.appendChild(h('div', 'intro', 'Equip one robot to slowly pick up litter and scrub dirt.'))
    const row = h('div', 'pet-row')
    for (const p of PETS) {
      const owned = !!S.state.pets[p.id]
      const eq = S.state.pet === p.id
      const st = p.stats
      const c = h('div', `pet-card ${eq ? 'eq' : ''}`, `<div class="pc-pic"><img src="${thumb(p.id)}" alt=""/></div><h3>${p.name.toUpperCase()}</h3><p>${p.desc}</p><div class="pc-stats"><div><small>PICKUP TIME</small><b>${st.pickup} s</b></div><div><small>SCRUB TIME</small><b>${st.scrub} s</b></div><div><small>TRAVEL SPEED</small><b>${st.speed} studs/s</b></div><div><small>SCRUB RADIUS</small><b>${st.radius} studs</b></div></div>`)
      const b = eq ? h('button', 'big-btn gray', 'EQUIPPED') : owned ? h('button', 'big-btn blue', 'EQUIP') : h('button', 'big-btn green', costHtml(p.cost))
      if (!eq)
        tap(b, () => {
          if (owned) {
            S.equipPet(p.id)
            sfx.join()
          } else bought(b, S.buyPet(p.id), `${p.name} joined your crew!`, p.cost)
        })
      c.appendChild(b)
      row.appendChild(c)
    }
    body.appendChild(row)
    const cur = PETS.find((p) => p.id === S.state.pet)
    const foot = h('div', 'pet-foot', `<span>${cur ? `Equipped: ${cur.name}` : 'No robot equipped'}</span>`)
    const un = h('button', `big-btn gray ${cur ? 'live' : ''}`, 'UNEQUIP')
    tap(un, () => cur && (S.equipPet(null), sfx.close()))
    foot.appendChild(un)
    body.appendChild(foot)
  }
  function itemsTab(body) {
    const have = ITEMS.filter((it) => (S.state.items[it.id] || 0) > 0)
    const boost = S.state.speedUntil > S.now() ? `<div class="item-live">${XICON.speed}<span>Speed Boost active · ${clock((S.state.speedUntil - S.now()) * 1000)}</span></div>` : ''
    if (!have.length) {
      body.appendChild(h('div', 'empty', `${boost}No items yet. The Poolside Pass awards boosts. Find Scan Charges in the Poolside Pass or on the Poolside Spin.`))
      return
    }
    if (boost) body.appendChild(h('div', '', boost))
    const rows = h('div', 'item-rows')
    for (const it of have) {
      const r = h('div', 'item-row', `<span class="it-ic">${ITEM_ICON[it.id]}</span><div><b>${it.name} <em>x${S.state.items[it.id]}</em></b><p>${it.desc}</p></div>`)
      const b = it.usable === 'now' ? h('button', 'big-btn green', 'USE') : h('button', 'big-btn gray', 'USE IN A POOL')
      if (it.usable === 'now')
        tap(b, () => {
          if (S.useItem(it.id)) {
            sfx.levelUp()
            celebrate(`${it.name} active!`)
          }
        })
      r.appendChild(b)
      rows.appendChild(r)
    }
    body.appendChild(rows)
  }

  // ============================== SHOP ==============================
  let shopTab = 'passes'
  function shop(tab = shopTab) {
    shopTab = tab
    screen('scr-shop', (root) => {
      const keep = root.querySelector('.sc-body')?.scrollTop || 0
      root.innerHTML = ''
      const tabs = `<div class="shop-tabs"><button data-t="passes" class="shop-tab stroke ${shopTab === 'passes' ? 'on' : ''}">GAMEPASSES</button><button data-t="wins" class="shop-tab stroke ${shopTab === 'wins' ? 'on' : ''}">WINS</button><button data-t="cosmetics" class="shop-tab stroke ${shopTab === 'cosmetics' ? 'on' : ''}">COSMETICS</button></div>`
      const { body, head } = panel(root, { icon: ICON.shop.replace('class="ic"', ''), title: 'SHOP', tabs, cls: 'shop-panel' })
      for (const b of head.querySelectorAll('.shop-tab'))
        tap(b, () => {
          shopTab = b.dataset.t
          hud.rerender()
          root.querySelector(`#shop-${shopTab}`)?.scrollIntoView({ behavior: 'smooth' })
        })
      // Gamepasses.
      const gp = h('div', 'shop-sec', '<h3 class="sec-title stroke">GAMEPASSES</h3>')
      gp.id = 'shop-passes'
      const grid = h('div', 'gp-layout')
      const feat = h('div', 'gp-feature', `<div class="gp-burst">${ICON.star.replace('class=""', '')}</div><div class="gp-name stroke">POOLSIDE PASS PREMIUM</div><div class="gp-chips"><span class="stroke">PREMIUM TRACK</span><span class="stroke">EXTRA REWARDS</span><span class="stroke">UNLOCK WITH XP</span></div>`)
      const fb = h('button', `gold-btn ${S.state.passPremium ? 'owned' : ''}`, S.state.passPremium ? 'OWNED ✓' : costHtml(PASS.premium))
      if (!S.state.passPremium) tap(fb, () => bought(fb, S.buyPassPremium(), 'Premium Pass unlocked!', PASS.premium))
      feat.appendChild(fb)
      grid.appendChild(feat)
      const cards = h('div', 'gp-cards')
      for (const g of GAMEPASSES) {
        const owned = !!S.state.passes[g.id]
        const ic = { coin: COIN, inventory: ICON.inventory.replace('class="ic"', ''), cart: XICON.cart, water: XICON.water, bag: XICON.bag, plus: ICON.plusBadge.replace('class=""', '') }[g.icon]
        const c = h('div', 'gp-card', `<span class="gp-ic">${ic}</span><span class="gp-badge stroke">${g.badge}</span><h4 class="stroke">${g.name.toUpperCase()}</h4><p>${g.desc}</p>`)
        const b = h('button', `gold-btn ${owned ? 'owned' : ''}`, owned ? 'OWNED ✓' : costHtml({ coins: g.coins }))
        if (!owned) tap(b, () => bought(b, S.buyGamepass(g.id), `${g.name} unlocked!`, { coins: g.coins }))
        c.appendChild(b)
        cards.appendChild(c)
      }
      grid.appendChild(cards)
      gp.appendChild(grid)
      body.appendChild(gp)
      // Wins packs.
      const wp = h('div', 'shop-sec', '<h3 class="sec-title stroke">WINS</h3>')
      wp.id = 'shop-wins'
      wp.appendChild(h('div', 'wp-limit', winPackNote()))
      const packs = h('div', 'wp-grid')
      for (const p of WIN_PACKS) {
        const c = h('div', `wp-card ${p.wide ? 'wide' : ''}`, `<div class="wp-name stroke">${p.name.toUpperCase()}</div><div class="wp-ic">${Array.from({ length: Math.min(4, p.size) }, () => WIN).join('')}</div><div class="wp-amt stroke">+${p.wins} WINS</div>`)
        c.appendChild(winPackButton(p, 'gold-btn'))
        packs.appendChild(c)
      }
      wp.appendChild(packs)
      body.appendChild(wp)
      body.appendChild(cosmeticsSection())
      body.scrollTop = keep
    })
  }

  // Cosmetics (Coins or Wins; pass ones show how to earn them) + name-tag titles.
  function cosmeticsSection() {
    const sec = h('div', 'shop-sec', '<h3 class="sec-title stroke">COSMETICS</h3>')
    sec.id = 'shop-cosmetics'
    for (const [kind, label] of COSMETIC_KINDS) {
      sec.appendChild(h('h4', 'cos-kind stroke', label))
      const grid = h('div', 'cos-grid')
      for (const c of COSMETICS.filter((x) => x.kind === kind)) {
        const owned = !!S.state.cosmetics?.[c.id]
        const eq = S.state.look?.[kind] === c.id
        if (c.season && !owned) continue // pass rewards appear once earned
        const card = h('div', `cos-card ${eq ? 'eq' : ''}`, `${swatch(c)}<b>${c.name}</b>${c.season ? '<small>Season reward</small>' : ''}`)
        const b = eq ? h('button', 'gold-btn owned', 'EQUIPPED ✓') : owned ? h('button', 'gold-btn', 'EQUIP') : h('button', 'gold-btn', costHtml(c.cost))
        tap(b, () => {
          if (eq) {
            S.equipCosmetic(kind, '')
            return sfx.close()
          }
          if (owned) {
            S.equipCosmetic(kind, c.id)
            return sfx.join()
          }
          bought(b, S.buyCosmetic(c.id), `${c.name} unlocked!`, c.cost)
        })
        card.appendChild(b)
        grid.appendChild(card)
      }
      sec.appendChild(grid)
    }
    // Titles shown on your name tag (earned: Mastery, Franchise, the pass, playing).
    sec.appendChild(h('h4', 'cos-kind stroke', 'TITLES'))
    const ids = Object.keys(S.state.titles || {})
    const tg = h('div', 'cos-grid')
    if (!ids.length) tg.appendChild(h('p', 'cos-none', `Earn titles from Pool Mastery (10★), Franchise Levels, the season pass and playing (${Object.values(TITLES).slice(5).join(', ')}).`))
    for (const id of ids) {
      const on = S.state.title === id
      const card = h('div', `cos-card ${on ? 'eq' : ''}`, `<span class="cos-sw">🏷</span><b>${titleText(id, LOCATIONS)}</b>`)
      const b = h('button', `gold-btn ${on ? 'owned' : ''}`, on ? 'SHOWN ✓' : 'SHOW')
      tap(b, () => {
        S.setTitle(on ? '' : id)
        sfx.join()
      })
      card.appendChild(b)
      tg.appendChild(card)
    }
    sec.appendChild(tg)
    return sec
  }

  // Wins packs: WIN_PACK_LIMIT.perDay a day, each one today pricier than the last.
  const winPackNote = () => {
    const left = WIN_PACK_LIMIT.perDay - S.winPacksToday()
    return left > 0 ? `${left} of ${WIN_PACK_LIMIT.perDay} Wins packs left today · each one costs more` : 'Sold out for today · new stock at 00:00 UTC'
  }
  function winPackButton(p, cls) {
    const soldOut = S.winPacksToday() >= WIN_PACK_LIMIT.perDay
    const cost = { coins: S.winPackPrice(p) }
    const b = h('button', `${cls} ${soldOut ? 'off' : ''}`, soldOut ? 'SOLD OUT' : costHtml(cost))
    tap(b, () => {
      if (soldOut) return hud.toast('Wins packs are sold out until tomorrow', '#ffb36b')
      bought(b, S.buyWinPack(p.id), `+${p.wins} Wins!`, cost)
    })
    return b
  }

  // Daily task reroll: the first one each day is free, then Coins.
  function rerollButton(t, cls) {
    const cost = S.rerollCost()
    const b = h('button', cls, cost ? `↻ ${costHtml({ coins: cost })}` : '↻ FREE')
    b.title = 'Swap this task for another'
    tap(b, () => {
      const r = S.rerollTask(t)
      if (r) {
        sfx.join()
        hud.toast(`New task: ${DAILY_TASKS.find((x) => x.id === r.id)?.name}`, '#7dd8ff')
      } else bought(b, false, '', { coins: cost })
    })
    return b
  }

  // ============================== UPGRADES ==============================
  function upgrades() {
    screen('scr-upg', (root) => {
      root.innerHTML = ''
      const { body } = panel(root, { icon: XICON.wrench, title: 'UPGRADES', chip: winsChip(), cls: 'upg-panel' })
      for (const u of UPGRADES) {
        const lv = S.state.upgrades[u.id] || 0
        const max = lv >= u.max
        const pct = (x) => `+${Math.round(x * 100)}%`
        const ic = { speed: XICON.stopwatch, power: '', coin: COIN, trophy: WIN }[u.icon] || ''
        const r = h('div', 'upg-row', `<span class="upg-ic">${ic}</span><div class="upg-main"><h4>${u.name.toUpperCase()}</h4><div>${u.stat} ${pct(lv * u.step)}${max ? ' (MAX)' : ` → <em>${pct((lv + 1) * u.step)}</em>`}</div><div class="upg-bars">${Array.from({ length: u.max }, (_, i) => `<i class="${i < lv ? 'on' : ''}"></i>`).join('')}</div></div>`)
        const cost = { wins: upgradeCost(u, lv) }
        const b = h('button', `upg-buy ${max ? 'max' : ''}`, max ? 'MAX' : `<b>${fmt(cost.wins)}</b>${WIN}`)
        if (!max) tap(b, () => bought(b, S.buyUpgrade(u.id), `${u.name} Lv ${lv + 1}!`, cost))
        r.appendChild(b)
        body.appendChild(r)
      }
      const side = h('div', 'quick-packs')
      for (const q of QUICK_PACKS) {
        const p = WIN_PACKS.find((w) => w.id === q.id)
        const c = h('div', 'qp', `<div class="qp-ic">${Array.from({ length: q.label === 'SMALL' ? 1 : q.label === 'MEDIUM' ? 2 : 3 }, () => WIN).join('')}</div><b>${q.label}</b><small>+${p.wins} Wins</small>`)
        c.appendChild(winPackButton(p, 'qp-buy'))
        side.appendChild(c)
      }
      side.appendChild(h('div', 'wp-limit', winPackNote()))
      root.appendChild(side)
    })
  }

  // ============================== POOLSIDE PASS ==============================
  let passTab = 'rewards'
  let passScroll = null
  const rewardBits = (r) => {
    const bits = []
    if (r.wins) bits.push([WIN, `+${r.wins}`, 'Wins'])
    if (r.scan) bits.push([XICON.scan, `+${r.scan}`, r.scan > 1 ? 'Scan Charges' : 'Scan Charge'])
    if (r.speed) bits.push([XICON.speed, `+${r.speed}`, 'Speed Boost'])
    if (r.cleanTools) bits.push([XICON.cleanTools, `+${r.cleanTools}`, 'Clean Tools'])
    if (r.classSpin) bits.push([ticket('#b07dff'), `+${r.classSpin}`, 'Class Spin'])
    if (r.pet) bits.push([`<img src="${thumb(r.pet)}" alt=""/>`, '', PETS.find((p) => p.id === r.pet).name])
    if (r.tool) bits.push([`<img src="${thumb(r.tool)}" alt=""/>`, '', TOOLS.find((t) => t.id === r.tool).name])
    if (r.cosmetic) {
      const c = COSMETICS.find((x) => x.id === r.cosmetic)
      if (c) bits.push([swatch(c), '', c.name])
    }
    if (r.title) bits.push(['<span class="title-ic">🏷</span>', '', `Title: ${titleText(r.title, LOCATIONS)}`])
    return bits
  }
  function pass(tab = passTab) {
    passTab = tab
    screen('scr-pass', (root) => {
      const track = root.querySelector('.pass-grid')
      if (track) passScroll = track.scrollLeft
      root.innerHTML = ''
      const lv = S.level()
      const nextTier = Math.min(PASS.tiers.length - 1, lv)
      const season = S.state.season || 1
      const nb = rewardBits(seasonReward(season, nextTier, 'free'))
      const left = Math.max(0, seasonEndsAt(season) - Date.now())
      const ends = left > 86_400_000 ? `${Math.floor(left / 86_400_000)}d left` : `${Math.floor(left / 3_600_000)}h left`
      const { body } = panel(root, { icon: ticket('#2fd3c4'), title: `SEASON ${season} · ${seasonTheme(season).name.toUpperCase()}`, sub: `${ends} · Tier ${nextTier + 1}: ${nb.map((b) => `${b[1]} ${b[2]}`).join(', ')}`, cls: 'pass-panel' })
      const into = S.state.passXP % PASS.xpPerTier
      const top = h('div', 'pass-top', `<button data-t="rewards" class="pt-tab stroke ${passTab === 'rewards' ? 'on' : ''}">REWARDS</button><button data-t="tasks" class="pt-tab stroke ${passTab === 'tasks' ? 'on' : ''}">DAILY TASKS</button><div class="pass-bar"><span>TIER ${lv} / ${PASS.tiers.length}</span><div class="pb"><i style="width:${lv >= PASS.tiers.length ? 100 : (into / PASS.xpPerTier) * 100}%"></i><b>${lv >= PASS.tiers.length ? 'MAX' : `${into} / ${PASS.xpPerTier} XP`}</b></div></div>`)
      for (const b of top.querySelectorAll('.pt-tab'))
        tap(b, () => {
          passTab = b.dataset.t
          hud.rerender()
        })
      body.appendChild(top)
      if (passTab === 'tasks') {
        const rows = h('div', 'task-rows')
        for (const t of S.dailyTasks()) {
          const p = S.taskProgress(t)
          const done = p >= t.goal
          const claimed = S.taskClaimed(t)
          const coins = S.taskCoins(t)
          const r = h('div', 'task-row', `<div><b>${t.name}</b><small>+${fmt(coins)} Coins · +${t.xp} XP</small><div class="tb"><i style="width:${(p / t.goal) * 100}%"></i></div></div>`)
          if (!done && !claimed) r.appendChild(rerollButton(t, 'big-btn blue reroll'))
          const b = h('button', `big-btn ${claimed ? 'gray' : done ? 'gold' : 'gray'}`, claimed ? 'DONE ✓' : done ? 'CLAIM' : `${fmt(p)}/${fmt(t.goal)}`)
          if (done && !claimed) tap(b, () => S.claimTask(t) && (sfx.win(), celebrate(`+${fmt(coins)} Coins`, 'coins')))
          r.appendChild(b)
          rows.appendChild(r)
        }
        body.appendChild(rows)
      } else {
        const grid = h('div', 'pass-grid')
        const labels = h('div', 'pg-labels', '<span></span><span class="free">FREE</span><span class="prem">PREMIUM</span>')
        grid.appendChild(labels)
        PASS.tiers.forEach((tier, i) => {
          const col = h('div', `pg-col ${i === nextTier ? 'cur' : ''}`, `<div class="pg-head ${tier.gift ? 'gift' : ''}">${tier.gift ? XICON.gift : ''}TIER ${i + 1}</div>`)
          for (const track of ['free', 'prem']) {
            const bits = rewardBits(seasonReward(season, i, track))
            const claimed = !!S.state.passClaimed[`${i}_${track}`]
            const can = S.passClaimable(i, track)
            const cell = h('div', `pg-cell ${track} ${bits.length > 1 ? 'multi' : ''} ${claimed ? 'claimed' : ''}`, `<div class="pg-bits">${bits.map((b) => `<div class="bit"><span class="bi">${b[0]}</span><b>${b[1]}</b><small>${b[2]}</small></div>`).join('')}</div>`)
            const b = h('button', `pg-btn ${can ? 'can' : ''}`, claimed ? 'CLAIMED' : can ? 'CLAIM' : track === 'prem' && !S.state.passPremium && lv > i ? 'PREMIUM' : 'LOCKED')
            if (can)
              tap(b, () => {
                if (S.claimPass(i, track)) {
                  sfx.win()
                  celebrate(`Tier ${i + 1} reward claimed!`)
                }
              })
            cell.appendChild(b)
            col.appendChild(cell)
          }
          grid.appendChild(col)
        })
        body.appendChild(grid)
        requestAnimationFrame(() => {
          grid.scrollLeft = passScroll ?? Math.max(0, (nextTier - 1) * (grid.querySelector('.pg-col')?.offsetWidth || 200))
        })
      }
      // Bottom bar.
      const bar = h('div', 'pass-bottom')
      const prev = h('button', 'pb-btn sq', '‹')
      const next = h('button', 'pb-btn sq', '›')
      const scrollBy = (d) => {
        const g = root.querySelector('.pass-grid')
        if (g) g.scrollBy({ left: d * (g.querySelector('.pg-col')?.offsetWidth || 200) * 3, behavior: 'smooth' })
      }
      tap(prev, () => scrollBy(-1))
      tap(next, () => scrollBy(1))
      const ntCost = S.nextTierCost()
      const nt = h('button', 'pb-btn', `NEXT TIER <span>${costHtml(ntCost)}</span>`)
      tap(nt, () => bought(nt, S.buyNextTier(), 'Tier up!', ntCost))
      const dr = h('button', 'pb-btn', 'DAILY REWARDS')
      tap(dr, () => daily())
      const n = S.passClaimableCount()
      const ca = h('button', `pb-btn green ${n ? '' : 'off'}`, `CLAIM ALL${n ? ` (${n})` : ''}`)
      tap(ca, () => {
        let got = 0
        PASS.tiers.forEach((_t, i) => ['free', 'prem'].forEach((k) => S.claimPass(i, k) && got++))
        if (got) {
          sfx.win(true)
          celebrate(`${got} pass reward${got > 1 ? 's' : ''} claimed!`, null, got > 3)
        }
      })
      const pr = h('button', `pb-btn gold ${S.state.passPremium ? 'owned' : ''}`, S.state.passPremium ? 'PREMIUM ✓' : `PREMIUM <span>${costHtml(PASS.premium)}</span>`)
      if (!S.state.passPremium) tap(pr, () => bought(pr, S.buyPassPremium(), 'Premium Pass unlocked!', PASS.premium))
      bar.append(prev, next, nt, dr, ca, pr)
      body.appendChild(bar)
    })
  }

  // ============================== CLASSES ==============================
  let browse = 0
  let rolling = false
  let rollHi = -1
  let shownCls = null // the class shown while a roll is being revealed (the result is already saved)
  function classes() {
    browse = Math.max(0, CLASSES.findIndex((c) => c.id === S.state.cls))
    screen(
      'scr-classes',
      (root) => {
        root.innerHTML = ''
        const cur = shownCls ? CLASSES.find((c) => c.id === shownCls) : S.cls()
        // Left: the class list with odds.
        const left = h('div', 'sc-panel cls-list', `<div class="sc-head"><span class="sc-icon">${ICON.star.replace('class=""', '')}</span><div class="sc-title"><h2 class="stroke">CLASSES</h2></div></div>`)
        const list = h('div', 'sc-body')
        CLASSES.forEach((c, i) => {
          const tag = c.weight ? `${c.weight}%` : 'STARTER'
          const row = h('button', `cls-row ${rollHi === i ? 'hi' : ''} ${cur.id === c.id ? 'eq' : ''}`, `<div><b>${c.name.toUpperCase()}</b><small>${cur.id === c.id ? 'EQUIPPED · ' : ''}${c.desc}</small></div><span class="cls-tag">${tag}</span>`)
          row.style.background = `linear-gradient(90deg, ${c.colors[0]}, ${c.colors[1]})`
          tap(row, () => {
            browse = i
            hud.rerender()
          })
          list.appendChild(row)
        })
        left.appendChild(list)
        root.appendChild(left)
        // Centre: the browsed class name.
        const b = CLASSES[browse]
        const mid = h('div', 'cls-mid', `<div class="cm-row"><button class="cm-arrow stroke">&lt;</button><h2 class="stroke">${b.name.toUpperCase()}</h2><button class="cm-arrow stroke">&gt;</button></div><div class="cm-sub stroke">${b.desc}${b.weight ? ` · ${b.weight}% chance` : ''}</div>`)
        const [pa, na] = mid.querySelectorAll('.cm-arrow')
        tap(pa, () => {
          browse = (browse + CLASSES.length - 1) % CLASSES.length
          hud.rerender()
        })
        tap(na, () => {
          browse = (browse + 1) % CLASSES.length
          hud.rerender()
        })
        root.appendChild(mid)
        // Right: preview + roll buttons.
        const right = h('div', 'sc-panel cls-prev', `<div class="sc-head"><span class="sc-icon">${ICON.star.replace('class=""', '')}</span><div class="sc-title"><h2 class="stroke">CLASSES PREVIEW</h2></div></div>`)
        const rb = h('div', 'sc-body')
        rb.appendChild(h('p', 'cp-note', 'A spin equips its result. You can roll your current class again.'))
        rb.appendChild(h('div', 'cp-cur', `<span>${CLASSES.indexOf(cur) + 1}</span><div><b>${cur.name.toUpperCase()}</b><small>${cur.desc}</small></div>`))
        const pityLeft = S.classPityLeft()
        rb.appendChild(h('p', 'cp-pity', `🍀 All-Rounder guaranteed within <b>${pityLeft}</b> roll${pityLeft > 1 ? 's' : ''}`))
        const buy = h('button', 'cp-btn buy', `BUY 1 SPIN · ${fmt(CLASS_SPIN.coins)} ${COIN}`)
        const credit = h('button', `cp-btn ${S.state.classSpins ? '' : 'off'}`, `USE SPIN CREDIT · ${S.state.classSpins}`)
        const earned = h('div', 'cp-btn info', `EARNED SPINS · ${S.state.stats.classEarned || 0}`)
        const main = h('button', `cp-go ${rolling ? 'off' : ''}`, rolling ? 'SPINNING...' : S.state.classFreeUsed ? 'ROLL A CLASS' : 'FIRST SPIN FREE')
        tap(buy, () => {
          if (rolling) return
          if (!S.canAfford(CLASS_SPIN)) return bought(buy, false, '', CLASS_SPIN)
          sfx.buy()
          void roll('coins')
        })
        tap(credit, () => {
          if (rolling || !S.state.classSpins) return
          void roll('credit')
        })
        tap(main, () => {
          if (rolling) return
          if (!S.state.classFreeUsed) return void roll('free')
          if (S.state.classSpins) return void roll('credit')
          if (!S.canAfford(CLASS_SPIN)) return bought(main, false, '', CLASS_SPIN)
          sfx.buy()
          void roll('coins')
        })
        rb.append(buy, credit, earned, h('div', 'cp-gap'), main)
        right.appendChild(rb)
        root.appendChild(right)
        const leave = h('button', 'leave-big stroke cls-leave', 'LEAVE')
        tap(leave, () => hud.close())
        root.appendChild(leave)
      },
      { backdropClose: false },
    )
  }
  // Rolls on the server (its odds); the list lights up and slows down onto the result.
  async function roll(pay) {
    rolling = true
    hud.rerender()
    const id = await economy.rollClass(pay)
    if (!id) {
      rolling = false
      sfx.error()
      hud.toast('The roll did not go through, try again', '#ffb36b')
      return hud.rerender()
    }
    const target = CLASSES.findIndex((c) => c.id === id)
    // Save the result now (a reload mid-reveal keeps it); the light-up below only reveals it.
    shownCls = S.state.cls
    S.setClass(id)
    let i = 1
    const steps = 22 + ((target - 1 + CLASSES.length * 3) % (CLASSES.length - 1))
    let n = 0
    const step = () => {
      rollHi = 1 + ((i - 1) % (CLASSES.length - 1)) // never the starter row
      i++
      n++
      sfx.tick(n)
      hud.rerender()
      if (n < steps || rollHi !== target) setTimeout(step, 50 + Math.pow(n / steps, 3) * 260)
      else {
        rolling = false
        shownCls = null
        browse = target
        sfx.win(CLASSES[target].weight <= 8)
        celebrate(`You are a ${CLASSES[target].name}!`, null, CLASSES[target].weight <= 8)
        setTimeout(() => {
          rollHi = -1
          hud.rerender()
        }, 1200)
      }
    }
    step()
  }

  return { spin, daily, inventory, shop, upgrades, pass, classes }
}

// The smaller panels: daily tasks, achievements, the coin multiplier and the party team select
// (location + size). The big screens (shop, inventory, upgrades, pass, spin, daily rewards,
// classes) are in screens.js. Every price is in Coins or Wins (no premium currency anywhere).
import { ACHIEVEMENTS, CHAIN, CONTRACTS, districtFor, eventLive, FRANCHISE, LOCATIONS, MASTERY, PARTY, TOOLS } from './data.js'
import { fmt } from './hud.js'
import { ICON } from './icons.js'
import * as S from './state.js'
import { locationPlace, locationUrl } from './locationArt.js'

const HOME = `<svg viewBox="0 0 100 100"><path d="M14 50 L50 16 L86 50" fill="none" stroke="#0d1b3d" stroke-width="9" stroke-linejoin="round" stroke-linecap="round"/><path d="M24 46 V86 H76 V46 L50 22 Z" fill="#ff8a6b" stroke="#0d1b3d" stroke-width="6" stroke-linejoin="round"/><rect x="40" y="58" width="20" height="28" fill="#5fd3ff" stroke="#0d1b3d" stroke-width="5"/><path d="M14 50 L50 16 L86 50" fill="none" stroke="#e8362e" stroke-width="6" stroke-linejoin="round" stroke-linecap="round"/></svg>`
const LOCK = `<svg viewBox="0 0 100 100"><rect x="22" y="44" width="56" height="44" rx="8" fill="#fff" stroke="#8a5a00" stroke-width="6"/><path d="M34 44 V32 a16 16 0 0 1 32 0 V44" fill="none" stroke="#8a5a00" stroke-width="8"/></svg>`

export const fmtPow = (p) => (p >= 10 ? Math.round(p).toString() : p.toFixed(1))
const coinBtn = (price, cls = '') => `<button class="buy ${cls}">${ICON.coin.replace('coin-ic', '')}<span>${fmt(price)}</span></button>`

export function createPanels({ hud, sfx, celebrate }) {
  const { el, tap } = hud

  // Runs a purchase: feedback on success / failure, then re-renders the panel.
  function attempt(button, ok, msg, rerender) {
    if (ok) {
      sfx.buy()
      celebrate(msg)
      rerender?.()
    } else {
      sfx.error()
      button.classList.remove('shake')
      void button.offsetWidth
      button.classList.add('shake')
      hud.toast('Not enough Coins!', '#ff6b6b')
    }
  }

  function card(parent, { img, name, desc, tag }) {
    const c = el('div', 'card', `${tag ? `<span class="tagline">${tag}</span>` : ''}<img alt="" draggable="false" src="${img}"/><div class="c-name">${name}</div><div class="c-desc">${desc}</div>`)
    parent.appendChild(c)
    return c
  }
  function action(parent, html, fn) {
    const wrap = el('div', '', html)
    const b = wrap.firstChild
    tap(b, () => fn(b))
    parent.appendChild(b)
    return b
  }

  // --- Tools grid (shop + inventory share it) ---
  const open = {
    daily() {
      hud.open({
        title: 'DAILY TASKS',
        accent: '#2fa84f',
        render(body, _t, rerender) {
          const reset = new Date()
          reset.setUTCHours(24, 0, 0, 0)
          const hrs = Math.max(0, (reset - Date.now()) / 3600000)
          body.appendChild(el('p', 'note', `New tasks in ${Math.floor(hrs)}h ${Math.floor((hrs % 1) * 60)}m. Rewards also fill your Pool Pass. ↻ swaps a task (first swap each day is free).`))
          const rows = el('div', 'rows')
          for (const t of S.dailyTasks()) {
            const p = S.taskProgress(t)
            const done = p >= t.goal
            const claimed = S.taskClaimed(t)
            const coins = S.taskCoins(t)
            const r = el('div', 'row', `${ICON.star.replace('<svg class=""', '<svg class="r-ic"')}<div class="r-main"><div class="r-name">${t.name}</div><div class="r-desc">+${fmt(coins)} Coins · +${t.xp} XP</div><div class="bar"><i style="width:${(p / t.goal) * 100}%"></i></div></div>`)
            if (claimed) action(r, '<button class="buy gray">Done ✓</button>', () => {})
            else if (done) action(r, '<button class="buy gold">CLAIM</button>', () => S.claimTask(t) && (sfx.win(), celebrate(`+${fmt(coins)} Coins`, 'coins'), rerender()))
            else {
              const cost = S.rerollCost()
              action(r, `<button class="buy blue">↻ ${cost ? fmt(cost) : 'FREE'}</button>`, (b) => {
                const got = S.rerollTask(t)
                if (got) {
                  sfx.join()
                  rerender()
                } else attempt(b, false)
              })
              action(r, `<button class="buy gray">${fmt(p)}/${fmt(t.goal)}</button>`, () => {})
            }
            rows.appendChild(r)
          }
          body.appendChild(rows)
        },
      })
    },
    achievements() {
      hud.open({
        title: 'ACHIEVEMENTS',
        accent: '#2f6fd0',
        render(body, _t, rerender) {
          const rows = el('div', 'rows')
          for (const a of ACHIEVEMENTS) {
            const p = S.achProgress(a)
            const claimed = !!S.state.achClaimed[a.id]
            const r = el('div', 'row', `${ICON.trophy.replace('coin-ic', 'r-ic')}<div class="r-main"><div class="r-name">${a.name}</div><div class="r-desc">${a.desc} · +${fmt(a.coins)} Coins</div><div class="bar"><i style="width:${(p / a.goal) * 100}%"></i></div></div>`)
            if (claimed) action(r, '<button class="buy gray">Done ✓</button>', () => {})
            else if (p >= a.goal) action(r, '<button class="buy gold">CLAIM</button>', () => S.claimAch(a) && (sfx.win(true), celebrate(`${a.name}!`, 'coins'), rerender()))
            else action(r, `<button class="buy gray">${fmt(p)}/${fmt(a.goal)}</button>`, () => {})
            rows.appendChild(r)
          }
          body.appendChild(rows)
        },
      })
    },
    mult() {
      hud.open({
        title: 'COIN MULTIPLIER',
        accent: '#f2a81d',
        render(body) {
          const c = S.cls()
          // Every bonus adds to the base (x1 + all of them).
          const lines = [
            ['Base', 'x1.0'],
            ['2x Coins pass', S.state.passes.x2coins ? '+100%' : 'not owned'],
            ['Pool Plus', S.state.passes.plus ? '+50%' : 'not owned'],
            ['Coin Bonus upgrade', `+${Math.round(S.upgradeBonus('coins') * 100)}%`],
            ['Class', c.bonus.coins ? `+${Math.round(c.bonus.coins * 100)}% (${c.name})` : c.name],
          ]
          const rows = el('div', 'rows')
          for (const [a, b] of lines) rows.appendChild(el('div', 'row', `<div class="r-main"><div class="r-name">${a}</div></div><b>${b}</b>`))
          rows.appendChild(el('div', 'row', `<div class="r-main"><div class="r-name">Total on cleanup Coins</div></div><b style="font-size:22px">x${S.coinMult().toFixed(2)}</b>`))
          body.appendChild(rows)
        },
      })
    },
    // Franchise Expansion (rebirth): what it costs, gives, resets and keeps.
    franchise() {
      let armed = false
      hud.open({
        title: 'FRANCHISE EXPANSION',
        accent: '#8f5fe0',
        render(body, _t, rerender) {
          const F = S.state.franchise || 0
          const pct = (x) => `+${Math.round(x * 100)}%`
          const ready = S.franchiseReady()
          const cost = S.franchiseCost()
          const last = CHAIN[CHAIN.length - 1]
          const next = districtFor(F + 1)
          const tool = TOOLS.find((t) => t.franchise === F + 1)
          body.appendChild(el('p', 'note', `Franchise Level <b>★${F}</b> · ${districtFor(F).name}. Expand to open a new branch: start the pools again with permanent bonuses.`))
          const rows = el('div', 'rows')
          const line = (a, b) => rows.appendChild(el('div', 'row', `<div class="r-main"><div class="r-name">${a}</div></div><b>${b}</b>`))
          line('Coin bonus (adds to your multiplier)', `${pct(F * FRANCHISE.coins)} → <em>${pct((F + 1) * FRANCHISE.coins)}</em>`)
          line('Cleaning power', `x${(1 + F * FRANCHISE.power).toFixed(1)} → <em>x${(1 + (F + 1) * FRANCHISE.power).toFixed(1)}</em>`)
          line('Grime toughness (every pool)', `x${Math.pow(FRANCHISE.hard, F).toFixed(2)} → <em>x${Math.pow(FRANCHISE.hard, F + 1).toFixed(2)}</em>`)
          line('Plaza district', `${next.name}${F + 1 > 0 && F === 0 ? ' (new look!)' : ''}`)
          if (tool) line('New tool for sale', tool.name)
          if (F === 0) line('Contracts', 'Nightmare contracts unlock')
          body.appendChild(rows)
          body.appendChild(el('p', 'note', '<b>Resets:</b> Coins, tools and pool unlocks. <b>Keeps:</b> Wins, upgrades, robots, gamepasses, the Pool Pass, Mastery, collection, titles and cosmetics.'))
          const need = el('div', `fran-need ${ready ? 'ok' : ''}`, ready ? `✔ ${last.name} finished this run` : `Finish ${last.name} this run to expand`)
          body.appendChild(need)
          const b = el('button', `start-btn stroke fran-go ${ready && S.state.coins >= cost ? '' : 'off'}`, armed ? 'TAP AGAIN TO EXPAND' : `EXPAND · ${fmt(cost)} COINS`)
          tap(b, () => {
            if (!ready) return hud.toast(`Finish ${last.name} first`, '#ffb36b')
            if (S.state.coins < cost) return attempt(b, false)
            if (!armed) {
              armed = true
              return rerender()
            }
            if (S.expandFranchise()) {
              sfx.win(true)
              celebrate(`Franchise ★${S.state.franchise}! Welcome to ${districtFor(S.state.franchise).name}`, null, true)
              hud.close()
            } else attempt(b, false)
          })
          body.appendChild(b)
        },
      })
    },
    teamLocation(onPick, onLeave) {
      hud.open({
        title: 'CHOOSE YOUR LOCATION',
        accent: '#1f7f99',
        icon: HOME,
        centered: true,
        leave: onLeave,
        render(body, _t, rerender) {
          const next = CHAIN.find((l) => !S.poolOpen(l.id))
          const prev = next && CHAIN[CHAIN.indexOf(next) - 1]
          const power = S.gearPower() * S.franchisePower() * (1 + S.upgradeBonus('power')) * (1 + (S.cls().bonus.area || 0))
          body.appendChild(el('div', 'team-hint', `${next ? `Get a 3-star run on ${prev.name} (or finish it 3 times) to unlock ${next.name}.` : 'Every pool is open. Pick one!'} Your cleaning power: <b>${fmtPow(power)}</b>`))
          const track = el('div', 'loc-track')
          // Live event pools first, then the chain; out-of-season event pools last.
          const order = [...LOCATIONS.filter((l) => l.event && eventLive(l)), ...CHAIN, ...LOCATIONS.filter((l) => l.event && !eventLive(l))]
          order.forEach((loc) => {
            const open = S.poolOpen(loc.id)
            const i = CHAIN.indexOf(loc)
            const before = CHAIN[i - 1]
            const tag = loc.event ? (open ? `${loc.event.name.toUpperCase()} · LIMITED` : `${loc.event.name} · back next season`) : open ? `ORDER ${i + 1}` : `3★ run or 3 runs on ${before.name} (best ${S.state.pools.best[before.id] || 0}★ · ${S.state.pools.runs[before.id] || 0}/3)`
            // Recommended Power: weaker tools still clean, just slower (soft gate).
            const rec = S.poolHard(loc)
            const weak = power < rec
            const card = el('div', `loc-card ${open ? 'open' : 'locked'}${loc.event ? ' event' : ''}`, `<div class="loc-pic"><img alt="" draggable="false" src="${locationUrl(loc.id)}"/></div><div class="loc-name">${loc.event ? '★' : `${i + 1}.`} ${loc.name.toUpperCase()}</div><div class="loc-place">${locationPlace(loc.id)}${loc.event ? "" : ` · <span class="loc-mastery">★ ${S.poolStars(loc.id)}/10</span>`}</div><div class="loc-pow ${weak ? 'weak' : ''}">⚡ Power ${fmtPow(rec)}${weak ? ' · tools too weak' : ''}</div><div class="loc-sub">${tag}</div>`)
            if (open) {
              tap(card, () => {
                sfx.join()
                onPick(loc)
              })
            } else {
              const pic = card.querySelector('.loc-pic')
              pic.appendChild(el('div', 'loc-lock', `<div class="lk">${LOCK}</div><div class="lt stroke">LOCKED</div>`))
              if (loc.event) {
                track.appendChild(card)
                return
              }
              const btn = el('button', 'unlock-early', `<span>Unlock Early<small>PERMANENT ACCESS</small></span><span class="ue-price">${ICON.coin.replace('coin-ic', '')}${fmt(loc.unlockPrice)}</span>`)
              tap(btn, () => attempt(btn, S.unlockPool(loc.id), `${loc.name} unlocked!`, rerender))
              pic.appendChild(btn)
            }
            track.appendChild(card)
          })
          body.appendChild(track)
        },
      })
    },
    // Team select, step 2 (when the pool has more than Normal): the contract, plus the pool's Mastery.
    teamContract(loc, onPick, onLeave) {
      hud.open({
        title: 'CHOOSE A CONTRACT',
        accent: '#c25a10',
        icon: ICON.star,
        centered: true,
        leave: onLeave,
        render(body) {
          const stars = S.poolStars(loc.id)
          body.appendChild(el('div', 'team-hint', `${loc.name}: harder contracts pay more. Mastery <b>${stars}/10 ★</b>`))
          const row = el('div', 'contract-row')
          const base = S.poolHard(loc)
          for (const c of CONTRACTS) {
            const open = S.contractOpen(loc.id, c.id)
            const why = c.needs === 'done' ? 'Finish this pool once' : c.needs === 'stars3' ? 'Get 3 Mastery stars here' : 'Franchise Expansion + an Expert win here'
            const card = el('button', `contract-card ${open ? '' : 'locked'}`, `<b class="stroke" style="color:${c.color}">${c.name.toUpperCase()}</b><span class="cc-pay">x${c.pay} PAY</span><small>${c.desc}</small><span class="cc-pow">⚡ Power ${fmtPow(base * c.hard)}</span>${open ? '' : `<em>🔒 ${why}</em>`}`)
            tap(card, () => {
              if (!open) {
                sfx.error()
                return hud.toast(`Locked: ${why}`, '#ffb36b')
              }
              sfx.join()
              onPick(c.id)
            })
            row.appendChild(card)
          }
          body.appendChild(row)
          // Mastery goals for this pool.
          const list = el('div', 'mastery-list')
          for (const m of MASTERY) list.appendChild(el('div', `mastery-goal ${S.hasMastery(loc.id, m.id) ? 'on' : ''}`, `<i>★</i>${m.name}`))
          body.appendChild(list)
        },
      })
    },
    // Team select, step 3: how many players may join (1-4) and Friends Only. onStart({ size, friendsOnly }).
    teamSize(onStart, onLeave) {
      const pick = { size: 1, friendsOnly: false }
      hud.open({
        title: 'ASSEMBLE YOUR PARTY',
        accent: '#3fb6e0',
        icon: ICON.star,
        centered: true,
        leave: onLeave,
        render(body, _t, rerender) {
          body.parentElement.classList.add('team-panel')
          body.appendChild(el('div', 'team-hint', 'Choose how many players can join your party.'))
          const row = el('div', 'size-row')
          for (let n = 1; n <= PARTY.sizeMax; n++) {
            const b = el('button', `size-btn stroke ${pick.size === n ? 'on' : ''}`, String(n))
            tap(b, () => {
              pick.size = n
              rerender()
            })
            row.appendChild(b)
          }
          body.appendChild(row)
          const check = el('div', 'check-row', `<button class="check" aria-label="Friends only">${pick.friendsOnly ? '✓' : ''}</button><span>FRIENDS ONLY</span>`)
          tap(check, () => {
            pick.friendsOnly = !pick.friendsOnly
            rerender()
          })
          body.appendChild(check)
          const start = el('button', 'start-btn stroke', 'START CLEANING')
          tap(start, () => {
            hud.current = null
            hud.close()
            onStart({ ...pick })
          })
          body.appendChild(start)
        },
      })
    },
  }
  return open
}

// The pool level's HUD, layered over the lobby HUD (which keeps the coin pill,
// toasts, panels and fades; its plaza-only parts hide while body.in-level).
// Objective banner, Shop/Upgrades, bottom-left meter, progress panel + Scan,
// timer, hotbar, waypoint marker, hold-to-act cards, score popups and, on
// touch screens, a big hold-to-use button.
import './level.css'
import { ICON } from '../lobby/icons.js'
import { LICON } from './icons.js'

const el = (tag, cls, html = '') => {
  const e = document.createElement(tag)
  if (cls) e.className = cls
  e.innerHTML = html
  return e
}

export function createLevelHud({ sfx, onShop, onUpgrades, onBook, onScan, onSlot, onUse, onCard }) {
  const root = el('div', 'lv')
  document.body.appendChild(root)
  const stop = (node) => {
    node.addEventListener('pointerdown', (e) => e.stopPropagation())
    node.addEventListener('click', (e) => e.stopPropagation())
  }
  const tap = (node, fn) => {
    stop(node)
    node.addEventListener('click', () => {
      sfx.click()
      fn()
    })
  }

  const objective = el('div', 'lv-obj stroke')
  const left = el('div', 'lv-left')
  const shop = el('button', 'lv-menu', `${ICON.shop}<span class="lbl stroke">SHOP</span><span class="key">B</span>`)
  const upg = el('button', 'lv-menu', `${ICON.upgrades}<span class="lbl stroke">UPGRADES</span><span class="key">Tab</span>`)
  const book = el('button', 'lv-menu', `${LICON.book.replace('lv-ic', 'ic')}<span class="lbl stroke">BOOK</span><span class="key">K</span>`)
  tap(shop, onShop)
  tap(upg, onUpgrades)
  tap(book, () => onBook?.())
  left.append(shop, upg, book)

  const meter = el('div', 'lv-meter', `<span class="m-ic"></span><span><div class="m-val stroke"></div><div class="m-lbl stroke"></div></span>`)
  const prog = el(
    'div',
    'lv-prog',
    `<div class="lv-row"><span class="p-ic">${LICON.bag}</span><div class="p-body"><div class="p-head stroke"><span>COLLECT TRASH</span><b class="t-pct">0.0%</b></div><div class="lv-bar"><i class="t-bar"></i></div></div></div>
     <div class="lv-row"><span class="p-ic">${LICON.sponge}</span><div class="p-body"><div class="p-head stroke"><span class="s-lbl">SECTIONS 0/80</span><b class="s-pct">0.0%</b></div><div class="lv-bar"><i class="s-bar"></i></div></div></div>
     <div class="scan-row"><span class="key">H</span><button class="scan stroke">SCAN</button></div>`,
  )
  const scanBtn = prog.querySelector('.scan')
  tap(scanBtn, onScan)
  const timer = el('div', 'lv-timer stroke', '00:00')
  const hotbar = el('div', 'lv-hotbar')
  const marker = el('div', 'lv-marker', `<div class="mk-box"></div><div class="mk-dist"></div><div class="mk-arrow"></div>`)
  const cards = el('div', 'lv-cards')
  const pops = el('div', 'lv-pops')
  const flash = el('div', 'lv-flash')
  const edge = el('div', 'lv-edge')
  // Scrub streak meter beside the crosshair.
  const streak = el('div', 'lv-streak', `<div class="st-mult stroke">x1</div><div class="st-word stroke"></div><div class="st-bar"><i></i></div>`)
  // "You found..." banner (treasures, critters, murals).
  const finds = el('div', 'lv-finds')
  const use = el('button', 'lv-use stroke', 'USE')
  stop(use)
  use.addEventListener('pointerdown', (e) => {
    e.preventDefault()
    use.classList.add('on')
    onUse(true)
  })
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) use.addEventListener(ev, () => {
    if (!use.classList.contains('on')) return
    use.classList.remove('on')
    onUse(false)
  })
  root.append(edge, objective, left, meter, prog, timer, hotbar, marker, cards, pops, streak, finds, flash, use)

  let slotEls = []
  let shownObj = ''
  let cardKey = ''
  const cardEls = new Map()
  const api = {
    root,
    show(on) {
      document.body.classList.toggle('in-level', on)
    },
    objective(text) {
      if (text === shownObj) return
      shownObj = text
      objective.classList.remove('pop')
      objective.textContent = text || ''
      objective.style.display = text ? '' : 'none'
      void objective.offsetWidth
      if (text) objective.classList.add('pop')
    },
    meter(icon, value, label, alert = false) {
      const ic = meter.querySelector('.m-ic')
      if (ic.dataset.icon !== icon) {
        ic.dataset.icon = icon
        ic.innerHTML = LICON[icon]
      }
      meter.querySelector('.m-val').textContent = value
      meter.querySelector('.m-lbl').textContent = label
      meter.classList.toggle('alert', alert)
    },
    progress(trashPct, done, total, sectPct) {
      prog.querySelector('.t-pct').textContent = `${trashPct.toFixed(1)}%`
      prog.querySelector('.t-bar').style.width = `${trashPct}%`
      prog.querySelector('.s-lbl').textContent = `SECTIONS ${done}/${total}`
      prog.querySelector('.s-pct').textContent = `${sectPct.toFixed(1)}%`
      prog.querySelector('.s-bar').style.width = `${sectPct}%`
    },
    // limit: a timed contract's deadline (s); the clock shows it and turns red once past.
    timer(s, limit = 0) {
      const mmss = (v) => `${String(Math.floor(v / 60)).padStart(2, '0')}:${String(Math.floor(v % 60)).padStart(2, '0')}`
      const txt = limit ? `${mmss(s)} / ${mmss(limit)}` : mmss(s)
      if (timer.textContent !== txt) timer.textContent = txt
      timer.classList.toggle('limit', !!limit)
      timer.classList.toggle('late', !!limit && s > limit)
    },
    // slots: [{ id, key, label, icon }]
    slots(list) {
      hotbar.innerHTML = ''
      slotEls = list.map((s, i) => {
        const b = el('button', 'slot', `<span class="key">${s.key}</span>${LICON[s.icon]}<span class="s-name">${s.label}</span>`)
        b.dataset.id = s.id
        tap(b, () => onSlot(i))
        hotbar.appendChild(b)
        return b
      })
    },
    activeSlot(id, pulseId = null) {
      for (const b of slotEls) {
        b.classList.toggle('on', b.dataset.id === id)
        b.classList.toggle('pulse', b.dataset.id === pulseId)
      }
    },
    // Waypoint marker at screen (x, y); `edge` = clamped to the screen edge.
    marker(info) {
      if (!info) {
        marker.style.display = 'none'
        return
      }
      marker.style.display = ''
      const box = marker.querySelector('.mk-box')
      if (box.dataset.icon !== info.icon) {
        box.dataset.icon = info.icon
        box.innerHTML = LICON[info.icon]
      }
      marker.querySelector('.mk-dist').textContent = info.dist
      marker.querySelector('.mk-dist').style.display = info.dist ? '' : 'none'
      marker.style.transform = `translate(${Math.round(info.x)}px, ${Math.round(info.y)}px)`
      const arrow = marker.querySelector('.mk-arrow')
      arrow.style.display = info.edge ? '' : 'none'
      if (info.edge) arrow.style.transform = `rotate(${info.angle}rad)`
    },
    // [{ id, key, label, icon, hold, progress, done }]
    cards(list) {
      const key = list.map((c) => c.id + (c.done ? '1' : '0')).join(',')
      if (key !== cardKey) {
        cardKey = key
        cards.innerHTML = ''
        cardEls.clear()
        for (const c of list) {
          const touch = document.body.classList.contains('touch-ui')
          const b = el('button', `lv-card ${c.done ? 'done' : ''}`, `<span class="fill"></span>${c.hold ? '<span class="hold">HOLD</span>' : ''}<span class="key">${c.done ? LICON.check : touch ? 'TAP' : c.key}</span>${LICON[c.icon]}<span class="c-lbl stroke">${c.label}</span>`)
          stop(b)
          b.addEventListener('pointerdown', (e) => {
            e.preventDefault()
            onCard(c.id, true)
          })
          for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(ev, () => onCard(c.id, false))
          cards.appendChild(b)
          cardEls.set(c.id, b)
        }
      }
      for (const c of list) {
        const b = cardEls.get(c.id)
        if (b) b.querySelector('.fill').style.height = `${Math.round((c.progress || 0) * 100)}%`
      }
    },
    popup(x, y, text, color = '#ffe56b') {
      if (pops.childElementCount > 14) pops.firstChild.remove()
      const p = el('div', 'pop stroke', text)
      p.style.left = `${x}px`
      p.style.top = `${y}px`
      p.style.color = color
      pops.appendChild(p)
      setTimeout(() => p.remove(), 1100)
    },
    // Big juicy word popup ("SHINY!") at screen (x, y).
    word(x, y, text, color = '#7dffb0') {
      if (pops.childElementCount > 14) pops.firstChild.remove()
      const p = el('div', 'pop word stroke', text)
      p.style.left = `${x}px`
      p.style.top = `${y}px`
      p.style.color = color
      pops.appendChild(p)
      setTimeout(() => p.remove(), 1300)
    },
    // Scrub streak: { tier, mult, word, k (0..1 to the next tier), live (still scrubbing) } or null.
    streak(info) {
      if (!info || info.mult <= 1 && info.k < 0.02) {
        if (streak.classList.contains('on')) streak.classList.remove('on')
        return
      }
      streak.classList.add('on')
      streak.classList.toggle('idle', !info.live)
      const m = `x${info.mult}`
      const mEl = streak.firstChild
      if (mEl.textContent !== m) {
        mEl.textContent = m
        streak.classList.remove('bump')
        void streak.offsetWidth
        streak.classList.add('bump')
        streak.style.setProperty('--c', ['#ffffff', '#7dffb0', '#5fe0ff', '#ffd84a'][info.tier] || '#ffd84a')
      }
      const w = streak.children[1]
      if (w.textContent !== info.word) w.textContent = info.word
      streak.querySelector('.st-bar i').style.width = `${Math.round(info.k * 100)}%`
    },
    // Coloured glow round the screen edge (streak tiers); 0 = off.
    edgeGlow(k, color = '#5fe0ff') {
      edge.style.opacity = String(k)
      if (edge.dataset.c !== color) {
        edge.dataset.c = color
        edge.style.setProperty('--c', color)
      }
    },
    // { img, name, sub, tag } -> slides in under the objective for a few seconds.
    find(info) {
      const f = el('div', 'lv-find', `${info.img ? `<img alt="" src="${info.img}"/>` : ''}<div><div class="f-tag stroke">${info.tag || 'FOUND!'}</div><div class="f-name stroke">${info.name}</div><div class="f-sub stroke">${info.sub || ''}</div></div>`)
      while (finds.childElementCount > 2) finds.firstChild.remove()
      finds.appendChild(f)
      setTimeout(() => f.classList.add('out'), 2900)
      setTimeout(() => f.remove(), 3400)
    },
    flash(color = 'rgba(255,255,255,0.6)') {
      flash.style.background = color
      flash.classList.remove('go')
      void flash.offsetWidth
      flash.classList.add('go')
    },
    scanCooldown(k) {
      scanBtn.style.setProperty('--cd', `${Math.round(k * 100)}%`)
      scanBtn.classList.toggle('cooling', k > 0)
    },
    pulseMenu(on) {
      upg.classList.toggle('glow', on)
    },
  }
  return api
}

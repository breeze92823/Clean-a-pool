// The lobby HUD shell: offers bar, currency, side menus, multiplier, world
// prompt, toasts, countdown, screen fade, flying coins and the modal panel.
// Panel contents live in panels.js. Layout keeps clear of the platform's
// reserved areas (bloxity.onReservedAreas) and scales to fit small screens.
import './hud.css'
import * as bloxity from '../bloxity.js'
import { COARSE_POINTER } from '../config.js'
import { OFFER_CYCLE, OFFERS, offerItem } from './data.js'
import { ICON } from './icons.js'
import { baseMult, claimableCount, franchiseCost, franchiseReady, onChange, owns, passClaimableCount, state } from './state.js'

const el = (tag, cls, html = '') => {
  const e = document.createElement(tag)
  if (cls) e.className = cls
  e.innerHTML = html
  return e
}
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))
export const fmt = (n) => Math.round(n).toLocaleString('en-US')

export function createHud({ sfx, onMenu, onOffer, onPrompt, onMute, thumb }) {
  const root = el('div', 'hud')
  document.body.appendChild(root)
  const tap = (node, fn) => {
    node.addEventListener('click', (e) => {
      e.stopPropagation()
      sfx.click()
      fn(e)
    })
    node.addEventListener('pointerdown', (e) => e.stopPropagation())
  }

  // --- Offers bar ---
  const offers = el('div', 'hud-offers')
  const offerEls = OFFERS.map((id, i) => {
    const t = offerItem(id)
    const b = el('button', 'offer', `<span class="o-title stroke" style="color:${['#5ff0ff', '#ff5a5a', '#5ff0ff', '#ffd84a'][i]}">${t.name.toUpperCase()}</span><span class="o-burst" style="--c:${t.color}66"></span><img class="o-img" alt="" draggable="false"/><span class="o-price stroke">${ICON.coin}<b>${fmt(t.cost.coins)}</b></span><span class="o-timer stroke">LIMITED 4:00</span>`)
    tap(b, () => onOffer(id))
    offers.appendChild(b)
    return { id, b, img: b.querySelector('.o-img'), price: b.querySelector('.o-price b'), timer: b.querySelector('.o-timer') }
  })
  root.appendChild(offers)
  const OFFER_ROTATE = 6 // seconds each offer stays up
  let offerIdx = 0
  let offerClock = 0

  // --- Currency ---
  const cur = el('div', 'hud-currency')
  const coinPill = el('div', 'pill coins', `<span class="amount stroke">0</span>${ICON.coin}`)
  const plusBtn = el('button', 'plus-btn', ICON.plus)
  plusBtn.setAttribute('aria-label', 'Get more coins')
  coinPill.appendChild(plusBtn)
  tap(plusBtn, () => onMenu('shop'))
  const winPill = el('div', 'pill wins', `<span class="amount stroke">0</span>${ICON.trophy}`)
  const muteRow = el('div', 'mute-row')
  const musicBtn = el('button', 'icon-btn', ICON.music)
  const sfxBtn = el('button', 'icon-btn', ICON.sound)
  musicBtn.setAttribute('aria-label', 'Music on/off')
  sfxBtn.setAttribute('aria-label', 'Sound on/off')
  tap(musicBtn, () => onMute('music'))
  tap(sfxBtn, () => onMute('sfx'))
  muteRow.append(musicBtn, sfxBtn)
  cur.append(coinPill, winPill, muteRow)
  root.appendChild(cur)

  // --- Side menus ---
  const menuBtn = (id, icon, text) => {
    const b = el('button', 'menu-btn', `${icon}<span class="lbl stroke">${text}</span><span class="badge"></span>`)
    b.setAttribute('aria-label', text)
    tap(b, () => onMenu(id))
    return b
  }
  const left = el('div', 'hud-side hud-left')
  const right = el('div', 'hud-side hud-right')
  const btn = {
    upgrades: menuBtn('upgrades', ICON.upgrades, 'UPGRADES'),
    daily: menuBtn('daily', ICON.daily, 'DAILY TASKS'),
    inventory: menuBtn('inventory', ICON.inventory, 'INVENTORY'),
    shop: menuBtn('shop', ICON.shop, 'SHOP'),
    achievements: menuBtn('achievements', ICON.achievements, 'ACHIEVEMENTS'),
    pass: menuBtn('pass', ICON.pass, 'POOL PASS'),
  }
  left.append(btn.upgrades, btn.daily, btn.inventory)
  right.append(btn.shop, btn.achievements, btn.pass)
  root.append(left, right)

  // --- Bottom-left: multiplier + Plus ---
  const bl = el('div', 'hud-bl')
  const multEl = el('button', 'mini', `${ICON.smile}<span class="stroke">x1.0</span>`)
  const plusEl = el('button', 'mini gold', `${ICON.plusBadge}<span class="stroke">GET PLUS</span>`)
  const franEl = el('button', 'mini fran', `${ICON.star}<span class="stroke">FRANCHISE</span><span class="badge"></span>`)
  franEl.setAttribute('aria-label', 'Franchise Expansion')
  tap(multEl, () => onMenu('mult'))
  tap(plusEl, () => onMenu('plus'))
  tap(franEl, () => onMenu('franchise'))
  bl.append(multEl, plusEl, franEl)
  root.appendChild(bl)

  // --- Prompt ---
  const prompt = el('button', 'hud-prompt', `<span class="key stroke">${COARSE_POINTER ? 'GO' : 'E'}</span><span class="p-body"><div class="p-title stroke"></div><div class="p-action"></div></span>`)
  const pTitle = prompt.querySelector('.p-title')
  const pAction = prompt.querySelector('.p-action')
  const pKey = prompt.querySelector('.key')
  tap(prompt, () => onPrompt())
  root.appendChild(prompt)

  // --- Toasts / centre / fade / fly layer / modal ---
  const toasts = el('div', 'hud-toasts')
  const center = el('div', 'hud-center', `<div class="c-big stroke"></div><div class="c-small stroke"></div><button class="c-btn stroke" style="display:none">LEAVE</button>`)
  const fade = el('div', 'hud-fade', `<div class="bubbles"></div><div><div class="f-text stroke"></div><div class="f-sub"></div></div>`)
  const bubbles = fade.querySelector('.bubbles')
  for (let i = 0; i < 26; i++) {
    const b = document.createElement('i')
    const s = 10 + Math.random() * 40
    b.style.cssText = `left:${Math.random() * 100}%;width:${s}px;height:${s}px;animation-duration:${3 + Math.random() * 4}s;animation-delay:${-Math.random() * 6}s`
    bubbles.appendChild(b)
  }
  const modal = el('div', 'hud-modal')
  const leaveBar = el('div', 'hud-leavebar', `<div class="lb-text stroke"></div><button class="leave-big stroke">LEAVE</button>`)
  let leaveBarFn = null
  tap(leaveBar.querySelector('button'), () => leaveBarFn?.())
  root.appendChild(leaveBar)
  root.append(toasts, center, fade, modal)
  const cLeave = center.querySelector('.c-btn')
  let leaveFn = null
  tap(cLeave, () => leaveFn?.())

  // --- Live values ---
  let shownCoins = state.coins
  let shownWins = state.wins
  const coinAmt = coinPill.querySelector('.amount')
  const winAmt = winPill.querySelector('.amount')
  coinAmt.textContent = fmt(shownCoins)
  winAmt.textContent = fmt(shownWins)
  function refresh() {
    multEl.querySelector('span').textContent = `x${baseMult().toFixed(1)}`
    plusEl.style.display = state.passes.plus ? 'none' : ''
    franEl.querySelector('span').textContent = state.franchise ? `FRANCHISE ★${state.franchise}` : 'FRANCHISE'
    franEl.querySelector('.badge').classList.toggle('on', franchiseReady() && state.coins >= franchiseCost())
    franEl.querySelector('.badge').textContent = '!'
    musicBtn.classList.toggle('off', state.muted.music)
    sfxBtn.classList.toggle('off', state.muted.sfx)
    const n = claimableCount()
    for (const b of [btn.daily, btn.achievements]) {
      const badge = b.querySelector('.badge')
      badge.classList.toggle('on', n > 0)
      badge.textContent = '!'
    }
    const pn = passClaimableCount()
    const pb = btn.pass.querySelector('.badge')
    pb.classList.toggle('on', pn > 0)
    pb.textContent = String(pn)
    for (const o of offerEls) {
      const owned = owns(o.id)
      o.b.classList.toggle('owned', owned)
      o.price.textContent = owned ? 'OWNED' : fmt(offerItem(o.id).cost.coins)
    }
    showOffer(offerIdx)
  }
  // One offer at a time (rotating), so the deals don't crowd the screen. Owned ones are skipped.
  function showOffer(i) {
    const n = offerEls.length
    let pick = -1
    for (let k = 0; k < n; k++) {
      const j = (i + k) % n
      if (!owns(offerEls[j].id)) {
        pick = j
        break
      }
    }
    offers.hidden = pick < 0
    if (pick < 0) return
    if (pick !== offerIdx || !offerEls[pick].b.classList.contains('on')) {
      for (const o of offerEls) o.b.classList.remove('on')
      offerEls[pick].b.classList.add('on')
    }
    offerIdx = pick
  }
  onChange(refresh)
  refresh()

  // --- Layout around the platform's reserved areas ---
  let reserved = []
  let api = null
  bloxity.onReservedAreas((areas) => {
    reserved = areas
    // Windows open below Boxity's toolbar (hud.css); banner room is measured again when it moves.
    const toolbar = areas.filter((a) => a.id === 'toolbar').reduce((m, a) => Math.max(m, a.top + a.height), 0)
    root.style.setProperty('--toolbar', `${toolbar}px`)
    if (api) api.windowId++
    layout()
  })
  function bottomOf(x0, x1, y0 = 0) {
    let b = 0
    for (const a of reserved) if (a.left < x1 && a.left + a.width > x0 && a.top + a.height > y0) b = Math.max(b, a.top + a.height)
    return b
  }
  // Natural size of a side menu laid out as a column or as a row.
  function measure(side, row) {
    side.classList.toggle('as-row', row)
    return { w: side.offsetWidth, h: side.offsetHeight }
  }
  function layout() {
    const W = window.innerWidth
    const H = window.innerHeight
    const touch = document.body.classList.contains('touch-ui')
    const narrow = W < 640
    const portrait = H > W
    // Phone portrait: icon-sized side menus and badges so the middle of the screen stays clear.
    const compact = portrait && W < 600
    root.classList.toggle('compact', compact)
    // Currency (top right).
    const curScale = clamp(Math.min(H / 700, W / 560), 0.55, 1)
    root.style.setProperty('--cur-scale', curScale.toFixed(3))
    const curW = cur.offsetWidth * curScale + 16
    const curBottom = 8 + cur.offsetHeight * curScale
    // Offers: centred in the gap between the reserved toolbar and the currency...
    root.style.setProperty('--offers-scale', 1)
    const ow = offers.offsetWidth
    const oh = offers.offsetHeight
    const toolbarRight = reserved.filter((a) => a.top < 20).reduce((m, a) => Math.max(m, a.left + a.width), 0)
    let cx = (toolbarRight + (W - curW)) / 2
    let scale = Math.min(1, (W - toolbarRight - curW - 12) / ow, (H * 0.26) / oh)
    let top = 8
    if (compact) {
      // Phone portrait: the single offer tucks under the currency on the right (clear of chat),
      // and the right menu column moves down below it (see rt below).
      scale = clamp(Math.min((W * 0.3) / ow, (H * 0.13) / oh), 0.5, 0.85)
      top = curBottom + 4
      cx = W - 8 - (ow * scale) / 2
    } else if (scale < 0.62 && portrait) {
      // ...or, on a tall narrow screen, a full-width row under the toolbar, chat and currency.
      top = Math.max(bottomOf(0, W), curBottom) + 6
      scale = Math.min(1, (W - 16) / ow, (H * 0.2) / oh)
      cx = W / 2
    }
    scale = Math.max(0.36, scale)
    root.style.setProperty('--offers-x', `${cx}px`)
    root.style.setProperty('--offers-scale', scale.toFixed(3))
    root.style.setProperty('--offers-top', `${top}px`)
    const offersBottom = top + oh * scale
    const offersL = cx - (ow * scale) / 2
    const offersR = cx + (ow * scale) / 2
    const colMax = W * (compact ? 0.22 : narrow ? 0.27 : 0.2) // widest a side column may get
    // Bottom-left badges.
    const blScale = clamp(Math.min(H / 700, W / 480), 0.6, 1)
    root.style.setProperty('--bl-scale', blScale.toFixed(3))
    const blTop = H - bl.offsetHeight * blScale - 12
    // A side menu fits its box as a column, or as a row when that is bigger (short screens).
    const fit = (side, avail) => {
      const c = measure(side, false)
      const cs = Math.min(avail / c.h, colMax / c.w, 1)
      const r = measure(side, true)
      const rs = Math.min(avail / r.h, (W * 0.36) / r.w, 0.85)
      const row = rs > cs * 1.25
      side.classList.toggle('as-row', row)
      return { scale: clamp(row ? rs : cs, 0.36, 1), w: row ? r.w : c.w }
    }
    // Left: below the reserved areas (and the offers when they overlap), above the badges.
    const lw = measure(left, false).w
    let lt = Math.max(bottomOf(0, lw + 30), portrait ? H * 0.24 : 0, 8)
    if (offersL < lw + 20) lt = Math.max(lt, offersBottom + 4)
    const L = fit(left, blTop - lt - 10)
    root.style.setProperty('--left-top', `${lt}px`)
    root.style.setProperty('--left-scale', L.scale.toFixed(3))
    // Right: below the currency (and offers), above the touch buttons.
    const rw = measure(right, false).w
    let rt = Math.max(curBottom + 8, portrait ? H * 0.26 : 0)
    if (offersR > W - rw - 20) rt = Math.max(rt, offersBottom + 4)
    const tt = touch ? document.querySelector('.touch-top')?.getBoundingClientRect().top || H * 0.62 : H - 10
    const R = fit(right, tt - rt - 10)
    root.style.setProperty('--right-top', `${rt}px`)
    root.style.setProperty('--right-scale', R.scale.toFixed(3))
  }
  window.addEventListener('resize', layout)
  new MutationObserver(layout).observe(document.body, { attributes: true, attributeFilter: ['class'] })
  document.fonts?.ready?.then(layout)

  // --- API ---
  let toastCount = 0
  api = {
    root,
    layout,
    setThumbs() {
      for (const o of offerEls) o.img.src = thumb(o.id)
    },
    tick(dt, t) {
      // Animated counters.
      if (shownCoins !== state.coins) {
        const d = state.coins - shownCoins
        shownCoins = Math.abs(d) < 1 ? state.coins : shownCoins + d * Math.min(1, dt * 8)
        coinAmt.textContent = fmt(shownCoins)
      }
      if (shownWins !== state.wins) {
        shownWins = state.wins
        winAmt.textContent = fmt(shownWins)
        winPill.classList.remove('bump')
        void winPill.offsetWidth
        winPill.classList.add('bump')
      }
      const left = OFFER_CYCLE - (Math.floor(t) % OFFER_CYCLE)
      const txt = `LIMITED ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`
      if (offerEls[0].timer.textContent !== txt) for (const o of offerEls) o.timer.textContent = txt
      offerClock += dt
      if (offerClock >= OFFER_ROTATE) {
        offerClock = 0
        showOffer(offerIdx + 1)
      }
    },
    bumpCoins() {
      coinPill.classList.remove('bump')
      void coinPill.offsetWidth
      coinPill.classList.add('bump')
    },
    // Prompt at screen position (x, y) or hidden (null).
    prompt(info, x, y) {
      if (!info) {
        prompt.classList.remove('show')
        return
      }
      if (pTitle.textContent !== info.title) pTitle.textContent = info.title
      const tone = info.tone || 'go'
      if (prompt.dataset.tone !== tone) prompt.dataset.tone = tone
      const key = `${info.action}|${info.cost ? `${info.cost.wins || 0}/${info.cost.coins || 0}` : ''}`
      if (pAction.dataset.k !== key) {
        pAction.dataset.k = key
        const c = info.cost
        pAction.innerHTML = c
          ? `<span class="p-verb stroke">${info.action}</span><span class="p-price ${c.wins ? 'wins' : ''}">${c.wins ? ICON.trophy : ICON.coin}<span class="stroke">${fmt(c.wins || c.coins || 0)}</span></span>`
          : `<span class="p-verb stroke">${info.action}</span>`
      }
      pKey.textContent = document.body.classList.contains('touch-ui') ? 'GO' : 'E'
      prompt.style.left = `${Math.round(x)}px`
      prompt.style.top = `${Math.round(y)}px`
      prompt.classList.add('show')
    },
    toast(text, color = '#ffffff') {
      if (toastCount > 3) toasts.firstChild?.remove()
      const t = el('div', 'toast stroke')
      t.textContent = text
      t.style.color = color
      toasts.appendChild(t)
      toastCount++
      setTimeout(() => {
        t.remove()
        toastCount--
      }, 2600)
    },
    center(big, small = '', leave = null) {
      if (!big) {
        center.classList.remove('show')
        return
      }
      center.querySelector('.c-big').textContent = big
      center.querySelector('.c-small').textContent = small
      cLeave.style.display = leave ? '' : 'none'
      leaveFn = leave
      center.classList.add('show')
    },
    fade(on, text = '', sub = '') {
      fade.querySelector('.f-text').textContent = text
      fade.querySelector('.f-sub').textContent = sub
      fade.classList.toggle('on', on)
    },
    // Coins (or trophies) fly from a screen point to the currency pill.
    fly(x, y, n = 10, kind = 'coin') {
      const target = (kind === 'coin' ? coinPill : winPill).querySelector('svg.coin-ic').getBoundingClientRect()
      const tx = target.left + target.width / 2
      const ty = target.top + target.height / 2
      for (let i = 0; i < n; i++) {
        const f = el('div', 'fly', kind === 'coin' ? ICON.coin : ICON.trophy)
        const sx = x + (Math.random() - 0.5) * 120
        const sy = y + (Math.random() - 0.5) * 80
        f.style.left = `${sx}px`
        f.style.top = `${sy}px`
        f.style.transitionDelay = `${i * 0.04}s, ${0.65 + i * 0.04}s`
        f.firstChild.style.cssText = 'width:100%;height:100%'
        root.appendChild(f)
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            f.style.transform = `translate(${tx - sx}px, ${ty - sy}px) scale(0.8)`
            f.style.opacity = '0'
          }),
        )
        setTimeout(() => {
          f.remove()
          if (i % 3 === 0) sfx.coin(i % 5)
          if (i === n - 1) api.bumpCoins()
        }, 800 + i * 40)
      }
    },
    // Modal panel: { title, accent, tabs?: [{id, label}], tab, render(body, tab, rerender) }.
    // A full custom screen: spec.build(root, api) lays out its own DOM (screens.js); spec.onClose.
    openScreen(spec) {
      document.exitPointerLock?.()
      api.current?.onClose?.()
      modal.innerHTML = ''
      modal.className = `hud-modal show bare ${spec.cls || ''}`
      const root = el('div', 'screen-root')
      modal.appendChild(root)
      modal.onpointerdown = (e) => {
        e.stopPropagation()
        if (e.target === modal && spec.backdropClose !== false) api.close()
      }
      api.current = spec
      api.rerender = () => spec.refresh?.()
      spec.build(root)
      api.windowId++
      sfx.open()
    },
    open(spec) {
      document.exitPointerLock?.()
      modal.innerHTML = ''
      modal.className = 'hud-modal show'
      const panel = el('div', 'panel')
      panel.style.setProperty('--accent', spec.accent || '#2f8fe0')
      const head = el('div', `panel-head ${spec.centered ? 'centered' : ''}`, `${spec.icon ? `<span class="p-icon">${spec.icon}</span>` : ''}<h2 class="stroke">${spec.title}</h2>`)
      if (!spec.leave) {
        const close = el('button', 'panel-close', ICON.close)
        close.setAttribute('aria-label', 'Close')
        tap(close, () => api.close())
        head.appendChild(close)
      }
      panel.appendChild(head)
      let tab = spec.tab || spec.tabs?.[0]?.id
      const tabsEl = el('div', 'tabs')
      const body = el('div', 'panel-body')
      const render = () => {
        const scroll = body.scrollTop
        body.innerHTML = ''
        spec.render(body, tab, render)
        body.scrollTop = scroll
        for (const b of tabsEl.children) b.classList.toggle('on', b.dataset.id === tab)
      }
      if (spec.tabs) {
        for (const t of spec.tabs) {
          const b = el('button', 'tab', t.label)
          b.dataset.id = t.id
          tap(b, () => {
            tab = t.id
            render()
          })
          tabsEl.appendChild(b)
        }
        panel.appendChild(tabsEl)
      }
      panel.appendChild(body)
      modal.appendChild(panel)
      // Team-select screens: no X, no backdrop close; a big LEAVE under the panel instead.
      if (spec.leave) {
        const leave = el('button', 'leave-big stroke', 'LEAVE')
        tap(leave, () => {
          api.current = null // its onClose must not run: leave() decides what happens
          modal.classList.remove('show')
          modal.innerHTML = ''
          api.windowId++
          spec.leave()
        })
        modal.appendChild(leave)
      }
      modal.onpointerdown = (e) => {
        e.stopPropagation()
        if (e.target === modal && !spec.leave) api.close()
      }
      api.current = spec
      api.rerender = render
      render()
      api.windowId++
      sfx.open()
    },
    close() {
      if (!modal.classList.contains('show')) return
      modal.className = 'hud-modal'
      modal.innerHTML = ''
      api.current?.onClose?.()
      api.current = null
      api.windowId++
      sfx.close()
    },
    isOpen: () => modal.classList.contains('show'),
    // Bottom-centre LEAVE while standing on a party pad (text above it, or null to hide).
    leaveBar(text, fn) {
      leaveBarFn = fn
      leaveBar.classList.toggle('show', text != null)
      if (text != null) {
        const t = leaveBar.querySelector('.lb-text')
        if (t.textContent !== text) t.textContent = text
      }
    },
    current: null,
    windowId: 0, // changes whenever a window opens or closes (platform.js measures banner room)
    rerender: () => {},
    el,
    tap,
  }
  layout()
  return api
}

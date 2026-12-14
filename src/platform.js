// The game's side of Boxity's platform features (docs.bloxity.io), apart from Gems: ad breaks and
// screen banners, emotes, chat bubbles, leaderboards, badges and event knobs. Every one of them
// is a no-op without the SDK.
import * as THREE from 'three'
import * as bloxity from './bloxity.js'
import * as analytics from './analytics.js'
import { openPositions, skipFor, windowParts, WINDOW_SLOTS } from './adroom.js'
import { createEmotePlayer } from './avatar/emotes.js'
import { setPaused } from './lobby/audio.js'
import { setKnobs } from './knobs.js'
import './adroom.css'
import { on, send } from './net.js'

// Boards the game server reports to (backend src/platform.ts BOARDS): declaring them here is what
// shows the trophy button. The client never submits scores.
const BOARDS = [
  { id: 'coins', label: 'Coins', mode: 'latest', format: 'compact' },
  { id: 'pass_xp', label: 'Pass XP', format: 'compact' },
  { id: 'dirt', label: 'Dirt Cleaned', format: 'compact' },
  { id: 'restores', label: 'Pools Restored', format: 'number' },
  { id: 'fastest', label: 'Fastest Clear', order: 'asc', format: 'time' },
]
// No menu screen (the game starts in the plaza) and no death screen (nobody can die).
// Banners are only asked for around a window (adroom.js); while walking and cleaning the HUD has the edges.
const SCREENS = { lobby: {}, panel: { slots: WINDOW_SLOTS }, results: { slots: WINDOW_SLOTS }, gameplay: {} }
const WINDOW_SIZES = Object.fromEntries(WINDOW_SLOTS.map((s) => [s.position, s.sizes[0]]))

export function createPlatform({ player, playerGroup, lobby }) {
  let paused = false
  let screen = ''
  let reported = ''
  let shownWindow = -1
  let dirty = false // the window resized or grew since its banner room was measured
  let watched = [] // the window parts `resized` observes
  const resized = new ResizeObserver(() => {
    dirty = true
  })
  window.addEventListener('resize', () => {
    dirty = true
  })
  const emote = createEmotePlayer()

  bloxity.defineLeaderboards(BOARDS)
  bloxity.declareScreens(SCREENS)

  bloxity.onAdBreak(
    () => {
      paused = true
      setPaused(true)
    },
    () => {
      paused = false
      setPaused(false)
    },
  )

  // Tells Boxity the screen showing, and which banner positions to leave empty on it.
  function reportScreen(name) {
    const parts = name === 'panel' || name === 'results' ? windowParts() : []
    // Only on new parts: observe() reports once by itself, which would re-measure every frame.
    if (parts.length !== watched.length || parts.some((el, i) => el !== watched[i])) {
      resized.disconnect()
      for (const el of parts) resized.observe(el)
      watched = parts
    }
    const open = openPositions(parts)
    // The HUD behind the window makes way for the banners (adroom.css).
    document.body.classList.toggle('ad-room', open.length > 0 && bloxity.isEmbedded())
    const key = `${name}|${open}`
    if (key === reported) return
    reported = key
    const sizes = Object.fromEntries(open.map((p) => [p, WINDOW_SIZES[p]]))
    // A phone-width bottom banner: let Boxity pick from the declared sizes.
    if (window.innerWidth < 744) delete sizes['bottom-center']
    bloxity.adScreen(name, { skip: skipFor(open), sizes })
  }

  function stopEmote() {
    if (!emote.active) return
    emote.stop()
    send('emote', { id: '' })
  }
  bloxity.onPlayerEvent((event, data) => {
    if (event === 'play_emote' && typeof data === 'string') {
      void emote.play(data)
      send('emote', { id: data })
    } else if (event === 'stop_emote') stopEmote()
    else if (event === 'pointer_lock_changed' && data === false) {
      document.exitPointerLock?.()
      analytics.menuOpened() // Boxity's menu opened over the game (e.g. from its toolbar)
    }
  })

  // Chat bubbles over heads (Boxity draws the chat itself).
  bloxity.onChat((message) => {
    const target = message.isLocalPlayer ? playerGroup : lobby.playerByUserId(message.userId)
    if (target) bloxity.showBubble(THREE, target, message)
  })

  bloxity.onBadgeEarned((badge) => lobby.celebrate(`Badge earned: ${badge?.name || ''}`))
  on('knobs', setKnobs)
  on('status', (s) => {
    if (s === 'offline') setKnobs({})
  })

  return {
    emote,
    get paused() {
      return paused
    },
    // Each frame, after the avatar animator. `name` is the screen now showing.
    update(name) {
      const win = lobby.hud.windowId
      if (name !== screen || win !== shownWindow || dirty) {
        screen = name
        shownWindow = win
        dirty = false
        reportScreen(name)
      }
      // An emote stops as soon as the player moves.
      if (emote.active && (!player.grounded || Math.hypot(player.velocity.x, player.velocity.z) > 0.5)) stopEmote()
      emote.update()
    },
  }
}

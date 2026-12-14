// The game's side of Boxity's platform features (docs.bloxity.io), apart from Gems: ad breaks and
// screen banners, emotes, chat bubbles, leaderboards, badges and event knobs. Every one of them
// is a no-op without the SDK.
import * as THREE from 'three'
import * as bloxity from './bloxity.js'
import { createEmotePlayer } from './avatar/emotes.js'
import { setPaused } from './lobby/audio.js'
import { setKnobs } from './knobs.js'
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
const SCREENS = { lobby: {}, panel: {}, results: {}, gameplay: {} }

export function createPlatform({ player, playerGroup, lobby }) {
  let paused = false
  let screen = ''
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
    else if (event === 'pointer_lock_changed' && data === false) document.exitPointerLock?.()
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
      if (name !== screen) {
        screen = name
        bloxity.adScreen(name)
      }
      // An emote stops as soon as the player moves.
      if (emote.active && (!player.grounded || Math.hypot(player.velocity.x, player.velocity.z) > 0.5)) stopEmote()
      emote.update()
    },
  }
}

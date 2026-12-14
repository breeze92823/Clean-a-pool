// Boxity event knobs: the values the game server passes on while an event runs (backend
// src/platform.ts declares them and their ranges). Defaults when no event, or offline.
const DEFAULTS = { coins: 1, xp: 1, moveSpeed: 1, jumpPower: 1, weather: 'snow' }
export const knobs = { ...DEFAULTS }
const listeners = new Set()
export const onKnobs = (fn) => (listeners.add(fn), () => listeners.delete(fn))

const range = (v, min, max) => (Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : 1)

// `knobs` message { coinsMultiplier, xpMultiplier, moveSpeed, jumpPower, weather }.
export function setKnobs(m) {
  Object.assign(knobs, {
    coins: range(m?.coinsMultiplier, 1, 3),
    xp: range(m?.xpMultiplier, 1, 3),
    moveSpeed: range(m?.moveSpeed, 0.8, 1.5),
    jumpPower: range(m?.jumpPower, 0.8, 1.5),
    weather: m?.weather === 'none' ? 'none' : DEFAULTS.weather,
  })
  for (const fn of listeners) fn(knobs)
}

// Weekly city leaderboard (server `cityBoard`, backend src/cityboard.ts): the latest board, kept for
// the plaza boards, the CITY WEEKLY panel and the job results. Finished jobs are reported with
// `jobResult` { location, time, stars } (level/index.js). Offline there is no city board.
import * as bloxity from '../bloxity.js'
import { on, online, send } from '../net.js'

const subs = new Set()
export const city = { board: null, at: 0 }
on('cityBoard', (m) => {
  if (!m || !Array.isArray(m.fastest)) return
  city.board = m
  city.at = Date.now()
  for (const fn of subs) fn(m)
})
on('status', (s) => {
  if (s === 'online') send('cityBoard', {})
})
export const onCity = (fn) => (subs.add(fn), () => subs.delete(fn))
export const myName = () => (bloxity.displayName?.() || 'Player').slice(0, 24)
// 1-based rank of `name` in a row list, or 0.
export const rankOf = (rows, name = myName()) => (rows || []).findIndex((r) => r.name === name) + 1
export function reportJob(location, time, stars) {
  if (!online()) return false
  return send('jobResult', { location, time: Math.round(time * 10) / 10, stars })
}
export const fmtTime = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
// "3d 4h" until the weekly reset.
export function resetIn(board, now = Date.now()) {
  const ms = Math.max(0, (board?.resetsAt || 0) - now)
  const h = Math.floor(ms / 3600000)
  return h >= 24 ? `${Math.floor(h / 24)}d ${h % 24}h` : `${h}h ${Math.floor((ms % 3600000) / 60000)}m`
}

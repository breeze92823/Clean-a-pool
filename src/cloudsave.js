// The server's side of the player's progress. When the server keeps this player (signed in or
// guest, with a database) every change is an action it applies with the same rules
// (rules/rules.js) and its `profile` replaces the local copy. Nothing the client holds is ever
// uploaded, so editing it changes nothing on the server.
import * as S from './lobby/state.js'
import { net, on, send } from './net.js'

let persistent = false // the server keeps this session's progress
let seq = 0 // last action sent
const waiting = new Map() // seq -> resolve
let answered = null
// Resolves once the server has said what this player's progress is (or that it can't be reached).
const ready = new Promise((resolve) => (answered = resolve))
export const cloudReady = (ms) => Promise.race([ready, new Promise((resolve) => setTimeout(resolve, ms))])

function settle(n, value) {
  waiting.get(n)?.(value)
  waiting.delete(n)
}
// Sends one action; resolves to its result, false when refused, null when it went unanswered.
function act(type, args) {
  const n = ++seq
  return new Promise((resolve) => {
    waiting.set(n, resolve)
    if (!send('act', { seq: n, type, args })) return settle(n, null)
    setTimeout(() => settle(n, null), 6000)
  })
}
function drop() {
  persistent = false
  S.setAuthority(null)
  for (const n of [...waiting.keys()]) settle(n, null)
}

on('persistence', (m) => {
  persistent = !!m?.persistent
  seq = 0
  if (!persistent) {
    S.setAuthority(null) // no database: progress lasts this session only
    answered()
  }
})
on('actResult', (m) => settle(m?.seq, m?.ok ? m.result : false))
on('profile', (m) => {
  // Behind our latest action: a newer one is on its way.
  if (!persistent || !m?.state || m.seq < seq) return
  S.setAuthority(act, net.clockOffset)
  S.adopt(m.state)
  answered()
})
on('serverError', () => answered())
on('identity', drop) // signing in or out: the server sends the other player's progress
on('status', (s) => {
  if (s === 'online' && persistent) {
    seq = 0 // actions lost with the dropped socket never arrive
    send('sync')
  } else if (s === 'offline') {
    drop()
    answered()
  }
})

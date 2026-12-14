// Co-op scrubbing: the members of a launched party share one pool. Every client builds the same
// pool from the jobId (seed), then each member's brush stamps, picked trash and the drain valve are
// relayed through the server (backend src/coop.ts) and applied to the others' copies, so grime one
// player scrubs off disappears for everyone. Solo / offline jobs never touch the network.
//
// Messages: `coopJoin` { jobId } -> `coopJoined` { ok } + `coopRoster` { jobId, active, names } to
// all; `coopEvent` { jobId, t, d } -> the others get `coopEvent` { from, t, d }; `coopLeave`.
// Event data are flat number arrays: stamps = STAMP_LEN numbers per stamp (point, normal, radius,
// amount, power, algae), clear = finished section indexes (stamps alone can drift by a few %),
// trash = item indexes, phase = [1] (drain valve opened).
import { net, on, online, send } from '../net.js'

export const STAMP_LEN = 10
const MAX_STAMPS = 64 // per event (server COOP_DATA_MAX = 640 numbers)
const BUF_STAMPS = 2048 // buffered at most between flushes (a burst flushes early)
const FLUSH = 0.1 // s between stamp batches (~10 messages/s while scrubbing)
const r3 = (v) => Math.round(v * 1000) / 1000

// Stable 31-bit seed from a jobId, so every member generates the same pool.
export function seedFor(jobId) {
  let h = 2166136261
  for (let i = 0; i < jobId.length; i++) h = Math.imul(h ^ jobId.charCodeAt(i), 16777619)
  return ((h >>> 0) % 0xfffffe) + 1
}

// handlers: { stamps(arr, from), clear(indexes, from), trash(indexes, from), phase(code, from), roster(names, partners) }
export function createCoop(handlers) {
  let jobId = ''
  let buf = []
  let other = []
  let flushT = 0
  const roster = { active: [], names: [] }
  const lastSeen = new Map() // sessionId -> seconds since its last stamps

  on('coopRoster', (m) => {
    if (!jobId || m?.jobId !== jobId) return
    const before = new Set(roster.active)
    roster.active = Array.isArray(m.active) ? m.active : []
    roster.names = Array.isArray(m.names) ? m.names : []
    for (const sid of [...lastSeen.keys()]) if (!roster.active.includes(sid)) lastSeen.delete(sid)
    const joined = roster.active.map((sid, i) => (!before.has(sid) && sid !== net.sessionId ? roster.names[i] : null)).filter(Boolean)
    handlers.roster?.(api.partnerNames, joined)
  })
  on('coopEvent', (m) => {
    if (!jobId || !m || !Array.isArray(m.d)) return
    if (m.t === 'stamps') {
      lastSeen.set(m.from, 0)
      handlers.stamps?.(m.d, m.from)
    } else if (m.t === 'clear') handlers.clear?.(m.d, m.from)
    else if (m.t === 'trash') handlers.trash?.(m.d, m.from)
    else if (m.t === 'phase') handlers.phase?.(m.d[0], m.from)
  })
  on('status', (s) => {
    // Back online after a drop: rejoin the same job (the server forgot us on disconnect).
    if (s === 'online' && jobId) send('coopJoin', { jobId })
  })

  function flush() {
    if (!jobId) return
    while (buf.length) {
      const d = buf.splice(0, MAX_STAMPS * STAMP_LEN)
      send('coopEvent', { jobId, t: 'stamps', d })
    }
    if (other.length) {
      for (const [t, d] of other) send('coopEvent', { jobId, t, d })
      other = []
    }
  }

  const api = {
    get on() {
      return !!jobId
    },
    get jobId() {
      return jobId
    },
    // Their session ids, for drawing them in the pool.
    get partnerIds() {
      return new Set(jobId ? roster.active.filter((sid) => sid !== net.sessionId) : [])
    },
    // Other members currently in the pool.
    get partners() {
      return Math.max(0, roster.active.filter((sid) => sid !== net.sessionId).length)
    },
    get partnerNames() {
      return roster.active.map((sid, i) => (sid !== net.sessionId ? roster.names[i] : null)).filter(Boolean)
    },
    // The other members still in the pool who have an account: { id, name }.
    get partnerAccounts() {
      return roster.active
        .filter((sid) => sid !== net.sessionId)
        .map((sid) => ({ id: net.room?.state?.players?.get(sid)?.userId || '', name: net.room?.state?.players?.get(sid)?.username || 'Player' }))
        .filter((p) => p.id)
    },
    // Partners who scrubbed in the last `s` seconds (shared streak / team combo).
    activeWithin(s) {
      let n = 0
      for (const t of lastSeen.values()) if (t <= s) n++
      return n
    },
    // A party job with others on it, while online: join the relay.
    start(job) {
      api.stop()
      if (job?.kind !== 'party' || !job.jobId || (job.members?.length || 0) < 2 || !online()) return false
      jobId = job.jobId
      roster.active = []
      roster.names = []
      lastSeen.clear()
      send('coopJoin', { jobId })
      return true
    },
    stop() {
      if (!jobId) return
      flush()
      send('coopLeave', { jobId })
      jobId = ''
      buf = []
      other = []
    },
    // One local brush stamp (grime.stamp arguments).
    stamp(p, n, radius, amount, opt) {
      if (!jobId || buf.length >= BUF_STAMPS * STAMP_LEN) return
      buf.push(r3(p.x), r3(p.y), r3(p.z), r3(n.x), r3(n.y), r3(n.z), r3(radius), Math.round(amount * 1e5) / 1e5, r3(opt?.power ?? 1), r3(opt?.algae ?? 1))
    },
    clear(index) {
      if (jobId) other.push(['clear', [index]])
    },
    trash(index) {
      if (jobId) other.push(['trash', [index]])
    },
    phase(code) {
      if (jobId) other.push(['phase', [code]])
    },
    update(dt) {
      for (const [k, t] of lastSeen) lastSeen.set(k, t + dt)
      if (!jobId) return
      flushT -= dt
      if (flushT <= 0 || other.length || buf.length >= MAX_STAMPS * STAMP_LEN) {
        flushT = FLUSH
        flush()
      }
    },
  }
  return api
}

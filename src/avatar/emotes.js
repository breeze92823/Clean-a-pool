// Boxity emotes: the catalogue's clips (bone rotations in degrees, as deltas over the bind pose)
// played on a standard rig on top of the locomotion animator.
import { Euler, Quaternion } from 'three'
import * as bloxity from '../bloxity.js'

const DEG = Math.PI / 180
let catalogue = null // id -> clip
function load() {
  catalogue ||= fetch(`${bloxity.environment().apiUrl}/v1/avatar/emotes`)
    .then((r) => r.json())
    .then((d) => new Map((d?.emotes || []).map((e) => [String(e.id), e.clip || e])))
    .catch(() => {
      catalogue = null // try again with the next emote
      return new Map()
    })
  return catalogue
}

function sample(keys, t) {
  if (t <= keys[0][0]) return keys[0].slice(1)
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i]
    const b = keys[i + 1]
    if (t > b[0]) continue
    const k = (t - a[0]) / (b[0] - a[0] || 1)
    const s = k * k * (3 - 2 * k)
    return [1, 2, 3].map((j) => a[j] + (b[j] - a[j]) * s)
  }
  return keys[keys.length - 1].slice(1)
}

const q = new Quaternion()
const euler = new Euler()

// One character's emote state. `bind(model)` right after a model is built, before it animates.
export function createEmotePlayer() {
  let bones = new Map() // name -> { bone, rest }
  let clip = null
  let started = 0
  let wanted = ''

  function stop() {
    if (clip) {
      for (const name of Object.keys(clip.tracks)) {
        const b = bones.get(name)
        if (b) b.bone.quaternion.copy(b.rest)
      }
    }
    clip = null
    wanted = ''
  }

  return {
    stop,
    bind(model) {
      bones = new Map()
      model.traverse((o) => {
        if (o.name) bones.set(o.name, { bone: o, rest: o.quaternion.clone() })
      })
    },
    get active() {
      return !!wanted
    },
    // startedAt: local epoch ms.
    async play(id, startedAt = Date.now()) {
      stop()
      wanted = id
      const found = (await load()).get(id)
      if (wanted !== id) return
      if (!found?.tracks) return stop()
      clip = found
      started = startedAt
    },
    // After the animator, every frame.
    update() {
      if (!clip) return
      let t = Math.max(0, (Date.now() - started) / 1000)
      if (clip.loop) t %= clip.len || 1
      else if (t > clip.len) return stop()
      for (const [name, keys] of Object.entries(clip.tracks)) {
        const b = bones.get(name)
        const v = b && keys.length && sample(keys, t)
        if (v) b.bone.quaternion.copy(b.rest).multiply(q.setFromEuler(euler.set(v[0] * DEG, v[1] * DEG, v[2] * DEG, 'XYZ')))
      }
    },
  }
}

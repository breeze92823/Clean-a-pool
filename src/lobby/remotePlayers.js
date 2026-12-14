// Other real players in the room (server roster `players`): a character each, eased toward the
// pose they send ~10x/s, walking/idle animation from their speed, a name tag, their pet, and
// their Bloxity look when they sent one (`avatar` JSON { equipped, proportions, skin }). In a pool
// job `act` adds the tool they hold and what they are doing with it (avatar/held.js).
import { Group } from 'three'
import { label } from '../propkit.js'
import { makeAnimator, disposeAnimator } from '../avatar/animator.js'
import { buildDefaultCharacter } from '../avatar/character.js'
import { createEmotePlayer } from '../avatar/emotes.js'
import { createHeld } from '../avatar/held.js'
import { buildLook, disposeLook } from '../avatar/look.js'
import * as bloxity from '../bloxity.js'
import { net } from '../net.js'
import { itemModel } from './items.js'

export function createRemotePlayers(scene) {
  const others = new Map() // sessionId -> entry
  let room = '' // the session the roster was last read for

  function make(sid, p) {
    const root = new Group()
    root.position.set(p.x, p.y, p.z)
    const e = { root, model: null, anim: null, tag: null, name: '', avatar: null, userId: '', emoteKey: '', emote: createEmotePlayer(), petId: '', pet: null, yaw: p.yaw, speed: 0, gen: 0, held: createHeld(root) }
    setModel(e, buildDefaultCharacter())
    scene.add(root)
    others.set(sid, e)
    return e
  }
  function setModel(e, model) {
    if (e.model) e.root.remove(e.model)
    disposeAnimator(e.anim)
    disposeLook(e.model)
    e.emote.bind(model)
    e.model = model
    e.root.add(model)
    e.anim = makeAnimator(model)
  }
  async function dress(e, json, verified) {
    const mine = ++e.gen
    let look = null
    try {
      look = json ? JSON.parse(json) : null
    } catch {
      look = null
    }
    const equipped = look?.equipped || null
    const model = await buildLook({
      equipped,
      proportions: look?.proportions || null,
      skinTextureUrl: look?.skin || undefined,
      // Boxity's verified key when the server has it, else one built from what they sent.
      outfitKey: verified || (equipped ? bloxity.getOutfitKeyFor({ ...equipped, proportions: look.proportions }) : ''),
      remote: true,
    }).catch(() => null)
    if (!model) return
    if (mine !== e.gen) return disposeLook(model)
    setModel(e, model)
  }
  function remove(sid) {
    const e = others.get(sid)
    if (!e) return
    e.gen++
    disposeAnimator(e.anim)
    disposeLook(e.model)
    scene.remove(e.root)
    if (e.pet) scene.remove(e.pet)
    others.delete(sid)
  }

  return {
    count: () => others.size,
    name: (sid) => net.room?.state?.players?.get(sid)?.username || 'Player',
    // The character of the player with this Boxity id (chat bubbles), or null.
    byUserId: (id) => (id ? [...others.values()].find((e) => e.userId === id)?.root || null : null),
    // `only`: draw just these sessions (the team in a pool); everyone when not given.
    update(dt, t, only) {
      const players = net.room?.state?.players
      if (!players) {
        for (const sid of [...others.keys()]) remove(sid)
        return
      }
      const seen = new Set()
      const joining = room !== net.sessionId // first look at this room: they were here already
      room = net.sessionId
      players.forEach((p, sid) => {
        if (sid === net.sessionId) return
        seen.add(sid)
        let e = others.get(sid)
        if (!e) {
          e = make(sid, p)
          if (p.username) bloxity.reportPlayer(p.username, joining)
        }
        e.userId = p.userId
        e.root.visible = !only || only.has(sid)
        if (e.pet) e.pet.visible = e.root.visible
        // Name tag, with the Franchise Level / title badge in gold when there is one.
        const tagKey = `${p.username}|${p.badge || ''}`
        if (e.name !== tagKey) {
          e.name = tagKey
          if (e.tag) e.root.remove(e.tag)
          e.tag = label(p.badge ? `${p.badge} · ${p.username || 'Player'}` : p.username || 'Player', 0.5, { color: p.badge ? '#ffe27a' : '#ffffff', outline: '#0b1a3a' })
          e.tag.position.y = 2.5
          e.root.add(e.tag)
        }
        const lookKey = `${p.outfitKey}|${p.avatar}`
        if (e.avatar !== lookKey) {
          e.avatar = lookKey
          void dress(e, p.avatar, p.outfitKey)
        }
        const k = Math.min(1, dt * 10)
        const r = e.root.position
        r.x += (p.x - r.x) * k
        r.y += (p.y - r.y) * k
        r.z += (p.z - r.z) * k
        const d = Math.atan2(Math.sin(p.yaw - e.yaw), Math.cos(p.yaw - e.yaw))
        e.yaw += d * k
        e.root.rotation.y = e.yaw
        e.speed += (p.speed - e.speed) * k
        // A pool has floors above and below the street (truck bed, basin): there only a change of
        // height reads as airborne.
        const grounded = only ? Math.abs(p.y - r.y) < 0.3 : p.y < 0.4
        e.held.update(dt, p.act || '')
        e.anim?.update(dt, { grounded, speed: e.speed, verticalVelocity: 0, turn: 0 }, e.held.overlay)
        if (e.emoteKey !== p.emote) {
          e.emoteKey = p.emote
          const [id, at] = (p.emote || '').split(':')
          if (id) void e.emote.play(id, Number(at) - net.clockOffset)
          else e.emote.stop()
        }
        e.emote.update()
        e.held.place(e.model)
        const petId = p.pet || '' // equipped robot
        if (petId !== e.petId) {
          e.petId = petId
          if (e.pet) scene.remove(e.pet)
          e.pet = petId ? itemModel(petId, { baked: true, shadows: false }) : null
          if (e.pet) {
            e.pet.scale.setScalar(0.9)
            scene.add(e.pet)
          }
        }
        if (e.pet) {
          const fx = r.x - Math.sin(e.yaw) * 1.6 + Math.cos(e.yaw)
          const fz = r.z - Math.cos(e.yaw) * 1.6 - Math.sin(e.yaw)
          e.pet.position.x += (fx - e.pet.position.x) * Math.min(1, dt * 5)
          e.pet.position.z += (fz - e.pet.position.z) * Math.min(1, dt * 5)
          e.pet.position.y = r.y + 0.42 + Math.sin(t * 3) * 0.05
          e.pet.rotation.y = e.yaw - Math.PI / 2
        }
      })
      for (const sid of [...others.keys()]) if (!seen.has(sid)) remove(sid)
    },
  }
}

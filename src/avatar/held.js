// What another player is doing in a pool job, acted out on their character: the tool in their
// hands, arms / torso posed over the locomotion animation, and the job gestures (emptying the net,
// wringing the sponge, opening the valve, carrying the bucket). Driven by the `act` string each
// client sends with its pose: "tool|gesture|pitch|carry" (level/index.js `action`), where gesture is
// '' | use | empty | rinse | refill | pick | valve and pitch is degrees looked down.
import { ConeGeometry, Group, IcosahedronGeometry, MeshBasicMaterial, TorusGeometry, Vector3 } from 'three'
import { add, box, cyl, mat } from '../lobby/kit.js'
import { makeBucket } from '../level/models.js'
import { PLAYER_DIMS, RIG_HEIGHT } from '../config.js'
import { BONE_INDEX } from './rig.js'

const H = PLAYER_DIMS.height
const ARM_RIG = 2.4 // shoulder -> hand, rig units (character.js)
const RAD = Math.PI / 180
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v)
const UP = new Vector3(0, 1, 0)
const BUCKET_SCALE = 0.45

// Tools held out on a long pole, with the head where the player is looking: how far it reaches (m).
const REACH = { net: 2.4, poleBrush: 2.1, magnet: 2 }

let shared = null // geometries / materials no kit cache covers
function res() {
  return (shared ||= {
    foam: new IcosahedronGeometry(0.07, 0),
    horseshoe: new TorusGeometry(0.2, 0.07, 8, 14, Math.PI),
    jet: new ConeGeometry(0.34, 1, 12, 1, true).translate(0, -0.5, 0).rotateX(-Math.PI / 2), // tip at 0, opens along +Z
    water: new MeshBasicMaterial({ color: '#bff0ff', transparent: true, opacity: 0.4, depthWrite: false }),
    suds: new MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.6, depthWrite: false }),
    bucket: makeBucket(),
  })
}

// Tool models, in metres, origin at the grip (long ones: at the head), forward +Z.
const BUILD = {
  net(g) {
    const frame = mat('#2fd35a', { roughness: 0.35 })
    for (const [w, d, x, z] of [[0.75, 0.05, 0, -0.25], [0.75, 0.05, 0, 0.25], [0.05, 0.5, -0.37, 0], [0.05, 0.5, 0.37, 0]]) add(g, box(w, 0.05, d), frame, x, 0, z)
    add(g, box(0.64, 0.26, 0.4), mat('#3fd35a', { transparent: true, opacity: 0.4 }), 0, -0.15, 0)
  },
  magnet(g) {
    add(g, res().horseshoe, mat('#e23b3b', { metalness: 0.3 }), 0, 0, 0, 0, -Math.PI / 2)
    for (const s of [-1, 1]) add(g, box(0.14, 0.11, 0.14), mat('#d9dde3', { metalness: 0.6 }), s * 0.2, 0, 0)
  },
  poleBrush(g) {
    add(g, box(0.62, 0.08, 0.17), mat('#2a86d8', { roughness: 0.45 }), 0, 0.06, 0)
    add(g, box(0.56, 0.1, 0.12), mat('#f4f4f4', { roughness: 0.9 }), 0, -0.03, 0)
  },
  sponge(g) {
    add(g, box(0.42, 0.14, 0.27), mat('#ffd23f', { roughness: 0.95 }), 0, 0.02, 0)
    add(g, box(0.42, 0.06, 0.27), mat('#1f9f7a', { roughness: 0.9 }), 0, -0.08, 0)
  },
  scraper(g) {
    add(g, cyl(0.04, 0.045, 0.34, 10), mat('#ff8a2b', { roughness: 0.45 }), 0, 0, -0.05, 0, Math.PI / 2)
    add(g, box(0.34, 0.02, 0.16), mat('#dfe6ee', { metalness: 0.9, roughness: 0.2 }), 0, 0, 0.2)
  },
  powerScrubber(g) {
    add(g, cyl(0.14, 0.18, 0.12, 18), mat('#e0384f', { roughness: 0.4 }), 0, -0.04, 0.1)
    const disc = new Group()
    disc.position.set(0, -0.12, 0.1)
    add(disc, cyl(0.21, 0.21, 0.05, 18), mat('#3fd0a0', { roughness: 0.9 }))
    add(disc, box(0.4, 0.06, 0.04), mat('#1d2230', { roughness: 0.8 }))
    g.add(disc)
    g.userData.disc = disc
  },
  gun(g) {
    add(g, box(0.14, 0.16, 0.55), mat('#2b6fd6'), 0, 0, 0.1)
    add(g, cyl(0.09, 0.09, 0.26, 12), mat('#7dd8ff', { transparent: true, opacity: 0.75 }), 0, 0.17, 0.05)
    add(g, cyl(0.03, 0.04, 0.34, 10), mat('#c8d0da', { metalness: 0.6 }), 0, 0.02, 0.52, 0, Math.PI / 2)
    jet(g, res().water, 0.7)
  },
  foamCannon(g) {
    add(g, box(0.13, 0.15, 0.46), mat('#8f5fe0', { roughness: 0.35 }), 0, 0, 0.1)
    add(g, cyl(0.1, 0.1, 0.22, 14), mat('#f2f5fa', { transparent: true, opacity: 0.85 }), 0, 0.17, 0.06)
    add(g, cyl(0.09, 0.04, 0.14, 12), mat('#ffd23f'), 0, 0.02, 0.42, 0, Math.PI / 2)
    jet(g, res().suds, 0.48)
  },
  roboCleaner(g) {
    add(g, box(0.18, 0.06, 0.24), mat('#2fc4a0', { roughness: 0.4 }))
    add(g, cyl(0.008, 0.008, 0.18, 6), mat('#1d2230'), 0.06, 0.1, 0.08)
    add(g, res().foam, mat('#ff5a4e', { emissive: '#ff2a1e', emissiveIntensity: 1 }), 0.06, 0.2, 0.08).scale.setScalar(0.4)
  },
}
// The spray out of the blaster / foam cannon, shown while it is in use.
function jet(g, material, z) {
  const m = add(g, res().jet, material, 0, 0.02, z)
  m.scale.set(1, 1, 2)
  m.visible = false
  g.userData.jet = m
}

export function createHeld(root) {
  const holder = new Group()
  root.add(holder)
  const tools = new Map() // id -> Group
  const pole = new Group()
  add(pole, cyl(0.03, 0.035, 1, 8), mat('#a9c4dc', { metalness: 0.3, roughness: 0.4 }), 0, 0.5, 0)
  holder.add(pole)
  let bucket = null

  let act = null
  let tool = ''
  let gesture = ''
  let pitch = 0
  let carry = false
  let t = Math.random() * 10
  // Arms in character space: a = raised forward from hanging (rad), z = sideways, w = how much of
  // the pose replaces the walk cycle.
  const L = { a: 0, z: 0, w: 0, ta: 0, tz: 0, tw: 0 }
  const R = { a: 0, z: 0, w: 0, ta: 0, tz: 0, tw: 0 }
  let lean = 0
  let leanTo = 0
  let twist = 0

  const hand = new Vector3()
  const handL = new Vector3()
  const grip = new Vector3()
  const head = new Vector3()
  const dir = new Vector3()

  const arm = (s, a, z) => {
    s.ta = a
    s.tz = z
    s.tw = 1
  }
  // Two hands together in front: each arm angles in towards the middle.
  const both = (a, inward = 0.3) => {
    arm(L, a, -inward)
    arm(R, a, inward)
  }

  // Where this frame's arms and torso should be.
  function aim() {
    L.tw = R.tw = 0
    leanTo = 0
    twist = 0
    const p = clamp(pitch, -30, 80) * RAD
    const down = Math.max(0, p)
    const use = gesture === 'use'
    if (gesture === 'empty') {
      both(2.3 + Math.sin(t * 22) * 0.18, 0.25)
      leanTo = -0.08
    } else if (gesture === 'rinse') {
      both(0.75 + Math.sin(t * 14) * 0.08, 0.42)
      leanTo = 0.55
      twist = Math.sin(t * 14) * 0.12
    } else if (gesture === 'refill') {
      both(0.6, 0.3)
      leanTo = 0.45
    } else if (gesture === 'pick') {
      both(0.45, 0.2)
      leanTo = 0.7
    } else if (gesture === 'valve') {
      arm(L, 1.35 + Math.sin(t * 10) * 0.3, -0.35 + Math.cos(t * 10) * 0.2)
      arm(R, 1.35 - Math.sin(t * 10) * 0.3, 0.35 + Math.cos(t * 10) * 0.2)
      leanTo = 0.15
    } else if (REACH[tool]) {
      // Sweeping / pushing on the pole.
      const sweep = use ? Math.sin(t * (tool === 'poleBrush' ? 8 : 5)) : 0
      arm(R, use ? 0.85 + sweep * 0.22 : 0.55, 0.3)
      arm(L, use ? 1.15 + sweep * 0.22 : 0.75, -0.5)
      leanTo = use ? 0.12 + down * 0.25 : 0
      if (tool === 'poleBrush') leanTo += sweep * 0.06
      else twist = sweep * 0.22
    } else if (tool === 'sponge' || tool === 'scraper' || tool === 'powerScrubber') {
      if (!use) arm(R, 0.75, 0.1)
      else {
        const fast = tool === 'powerScrubber' ? 0.04 : tool === 'scraper' ? 0.22 : 0.18
        const rate = tool === 'powerScrubber' ? 30 : tool === 'scraper' ? 9 : 12
        leanTo = 0.15 + down * 0.6
        const a = clamp(Math.PI / 2 - down * 0.5, 0.6, 1.7)
        arm(R, a + Math.cos(t * rate) * fast, 0.28 + Math.sin(t * rate) * fast)
        arm(L, a * 0.9, -0.45)
      }
    } else if (tool === 'gun' || tool === 'foamCannon') {
      const a = clamp(Math.PI / 2 - p, 0.5, 2) + (use ? Math.sin(t * 45) * 0.02 : 0)
      arm(R, use ? a : 0.9, 0.22)
      arm(L, use ? a : 1.05, -0.55)
      leanTo = use ? down * 0.2 : 0
    } else if (tool === 'roboCleaner') {
      both(use ? 1.25 : 0.95, 0.35)
    }
    // The carried bucket takes the left hand.
    if (carry && !['empty', 'rinse', 'refill', 'pick', 'valve'].includes(gesture)) arm(L, 0.15, 0.22)
  }

  function mix(pose, bone, x, z, w) {
    const at = BONE_INDEX[bone] * 3
    const v = pose.rotations
    v[at] += (x - v[at]) * w
    v[at + 1] *= 1 - w
    v[at + 2] += (z - v[at + 2]) * w
  }

  // Character space +X swings a limb back, so a raised arm is negative; the torso's lean is taken
  // out so the arm ends up at `a` whatever the back does. Elbows are straightened.
  function overlay(pose) {
    pose.add('Spine1', lean, twist)
    if (L.w > 0.001) {
      mix(pose, 'ArmL1', -L.a - lean, L.z, L.w)
      mix(pose, 'ArmL2', 0, 0, L.w)
    }
    if (R.w > 0.001) {
      mix(pose, 'ArmR1', -R.a - lean, R.z, R.w)
      mix(pose, 'ArmR2', 0, 0, R.w)
    }
  }

  // Where a hand ends up, in `root` space, from the shoulder bone and the arm angles.
  function handAt(out, model, name, side, s) {
    const bone = model.nodes?.[name]
    if (bone) {
      bone.getWorldPosition(out)
      root.worldToLocal(out)
      out.z = Math.max(-0.1, out.z - 0.4 * model.scale.z) // the arm hangs behind its pivot
    } else out.set(side * 0.3 * H, 0.7 * H, 0)
    const len = ARM_RIG * (model.userData.custom ? H / RIG_HEIGHT : model.scale.y)
    const a = s.a * s.w
    const z = s.z * s.w
    out.x += Math.sin(z) * len
    out.y -= Math.cos(a) * Math.cos(z) * len
    out.z += Math.sin(a) * Math.cos(z) * len
    return out
  }

  function show(id) {
    let g = id ? tools.get(id) : null
    if (id && !g && BUILD[id]) {
      g = new Group()
      BUILD[id](g)
      tools.set(id, g)
      holder.add(g)
    }
    for (const other of tools.values()) other.visible = other === g
    return g
  }

  function place(model) {
    model.updateMatrixWorld(true)
    handAt(hand, model, 'ArmR1', -1, R)
    handAt(handL, model, 'ArmL1', 1, L)
    const id = gesture === 'empty' ? 'net' : gesture === 'rinse' ? 'sponge' : gesture === 'refill' || gesture === 'pick' || gesture === 'valve' ? '' : tool
    const g = show(id)
    pole.visible = !!g && !!REACH[id]
    const use = gesture === 'use'
    if (g) {
      // Held in the right hand, or between both when both are on it.
      if (L.tw && !carry) grip.addVectors(hand, handL).multiplyScalar(0.5)
      else grip.copy(hand)
      if (REACH[id]) {
        if (gesture === 'empty') {
          // Net held up and tipped over, shaking the litter out.
          head.set(grip.x, grip.y + 0.75, grip.z + 0.55)
          g.rotation.set(2.6 + Math.sin(t * 22) * 0.2, 0, 0)
        } else {
          const p = use ? clamp(pitch, 12, 70) * RAD : 0.26
          const reach = REACH[id]
          const sweep = use ? Math.sin(t * (id === 'poleBrush' ? 8 : 5)) : 0
          const out = Math.cos(p) * reach * (id === 'poleBrush' ? 1 + sweep * 0.14 : 1)
          head.set(id === 'poleBrush' ? 0 : sweep * 0.55, Math.max(-0.5, H * 0.85 - Math.sin(p) * reach), grip.z + out)
          g.rotation.set(use ? 0.2 : 0.05, sweep * 0.2, 0)
        }
        g.position.copy(head)
        dir.subVectors(head, grip)
        const len = dir.length()
        pole.position.copy(grip)
        pole.scale.set(1, len, 1)
        pole.quaternion.setFromUnitVectors(UP, dir.divideScalar(len || 1))
      } else {
        g.position.copy(grip)
        const p = clamp(pitch, -30, 80) * RAD
        if (id === 'gun' || id === 'foamCannon') g.rotation.set(use ? p : 0.1, 0, 0)
        else if (id === 'sponge' && gesture === 'rinse') g.rotation.set(0.2, 0, Math.sin(t * 14) * 0.8)
        else g.rotation.set(use ? p * 0.5 : 0, use && id === 'sponge' ? Math.sin(t * 12) * 0.4 : 0, 0)
        g.position.z += 0.08
        if (g.userData.jet) {
          g.userData.jet.visible = use
          g.userData.jet.scale.x = g.userData.jet.scale.y = 1 + Math.sin(t * 37) * 0.14
        }
        if (g.userData.disc && use) g.userData.disc.rotation.y = t * 30
      }
    }
    if (carry && !bucket) {
      bucket = res().bucket.clone()
      bucket.scale.setScalar(BUCKET_SCALE)
      holder.add(bucket)
    }
    if (bucket) {
      bucket.visible = carry
      if (carry) bucket.position.set(handL.x + 0.12, handL.y - 1.17 * BUCKET_SCALE, handL.z) // hand on the handle grip
    }
  }

  return {
    overlay,
    // `next`: the player's `act` string. Call before the animator (which takes `overlay`).
    update(dt, next) {
      t += dt
      if (next !== act) {
        act = next
        const [id = '', what = '', down = '0', held = ''] = (next || '').split('|')
        tool = BUILD[id] ? id : ''
        gesture = what
        pitch = Number(down) || 0
        carry = held === '1'
      }
      aim()
      const k = Math.min(1, dt * 14)
      for (const s of [L, R]) {
        if (s.tw) {
          s.a += (s.ta - s.a) * k
          s.z += (s.tz - s.z) * k
        }
        s.w += (s.tw - s.w) * Math.min(1, dt * 9)
      }
      lean += (leanTo - lean) * Math.min(1, dt * 8)
    },
    // Call after the animator, so the hands are where the arms now are.
    place,
  }
}
